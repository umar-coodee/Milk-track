# MilkTrack — Supabase PostgreSQL Schema & RLS Rules

**Engine:** PostgreSQL 15+ (Supabase)  
**Isolation Strategy:** Multi-tenant shared database; every tenant row carries `vendor_id` enforced via Row Level Security (`public.current_vendor_id()`).  
**Timezone Rule:** Audit fields use `TIMESTAMPTZ` (UTC). Delivery days and effective price dates use `DATE` resolved in `vendors.timezone` (`Asia/Karachi` default).

---

## 1. Extensions & Custom Enums

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE delivery_cadence AS ENUM ('daily', 'twice_daily', 'alternate_days', 'on_demand');
CREATE TYPE shift_type AS ENUM ('morning', 'evening', 'any');
CREATE TYPE delivery_status AS ENUM (
  'pending',
  'delivered',
  'skipped_customer',
  'skipped_vendor',
  'paused_vacation',
  'adjusted_extra'
);
CREATE TYPE bill_status AS ENUM ('draft', 'issued', 'partially_paid', 'paid', 'void_superseded');
CREATE TYPE adjustment_type AS ENUM ('credit', 'surcharge', 'discount', 'opening_balance', 'bottle_deposit');
CREATE TYPE payment_method AS ENUM ('cash', 'jazzcash', 'easypaisa', 'bank_raast', 'other');
CREATE TYPE dispute_reason AS ENUM ('wrong_qty', 'not_delivered', 'wrong_price', 'missing_return');
CREATE TYPE dispute_status AS ENUM ('open', 'approved_adjusted', 'rejected');
CREATE TYPE pause_status AS ENUM ('approved', 'pending_approval', 'rejected', 'cancelled');
CREATE TYPE bill_language AS ENUM ('en', 'ur_latn', 'ur');
CREATE TYPE outbox_status AS ENUM ('pending', 'sent', 'failed');
```

## 2. Core Tables DDL

```sql
-- 1. Vendors (Tenants)
CREATE TABLE vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL CHECK (char_length(business_name) BETWEEN 2 AND 100),
  owner_name TEXT NOT NULL,
  whatsapp_phone TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'PKR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  morning_cutoff TIME NOT NULL DEFAULT '22:00:00', -- prior night
  evening_cutoff TIME NOT NULL DEFAULT '14:00:00',
  payment_details TEXT, -- JazzCash / EasyPaisa / IBAN footer text
  default_bill_lang bill_language NOT NULL DEFAULT 'en',
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'pro', 'team')),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Routes (Stop sequence grouping)
CREATE TABLE routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, name)
);

-- 3. Households (Customers)
CREATE TABLE households (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  address_label TEXT NOT NULL,
  whatsapp_phone TEXT NOT NULL,
  stop_order INT NOT NULL DEFAULT 100,
  private_note TEXT, -- NEVER returned to Customer View Link
  preferred_bill_lang bill_language NOT NULL DEFAULT 'en',
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0.00, -- + arrears, - advance credit
  share_token_hash TEXT UNIQUE, -- SHA-256 hex of 256-bit CSPRNG token
  share_token_expires_at TIMESTAMPTZ,
  share_token_revoked BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Products (Flexible Milk/Water/Newspaper + Custom)
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('milk', 'water', 'newspaper', 'other')),
  unit_label TEXT NOT NULL, -- 'L', 'bottle', 'copy', 'kg'
  qty_step NUMERIC(6,2) NOT NULL DEFAULT 1.00 CHECK (qty_step > 0),
  cadence delivery_cadence NOT NULL DEFAULT 'daily',
  is_returnable BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Effective-Dated Product Price History (Append-Only)
CREATE TABLE product_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  effective_from DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, effective_from)
);

-- 6. Household Subscriptions
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  shift shift_type NOT NULL DEFAULT 'morning',
  default_qty NUMERIC(8,2) NOT NULL CHECK (default_qty >= 0),
  custom_unit_price NUMERIC(12,2) CHECK (custom_unit_price >= 0),
  custom_price_from DATE,
  opening_bottle_balance INT NOT NULL DEFAULT 0,
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (household_id, product_id, shift)
);

-- 7. Vacation / Pause Rules
CREATE TABLE pause_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE, -- NULL = pause all products
  start_date DATE NOT NULL,
  end_date DATE NOT NULL CHECK (end_date >= start_date),
  requested_by TEXT NOT NULL CHECK (requested_by IN ('vendor', 'customer')),
  status pause_status NOT NULL DEFAULT 'approved',
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Daily Delivery Logs (Core Register)
CREATE TABLE delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  delivery_date DATE NOT NULL,
  shift shift_type NOT NULL DEFAULT 'morning',
  status delivery_status NOT NULL DEFAULT 'pending',
  qty_ordered NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  qty_delivered NUMERIC(8,2) NOT NULL DEFAULT 0.00 CHECK (qty_delivered >= 0),
  unit_price_snapshot NUMERIC(12,2) NOT NULL CHECK (unit_price_snapshot >= 0),
  empties_returned INT NOT NULL DEFAULT 0 CHECK (empties_returned >= 0),
  is_one_off BOOLEAN NOT NULL DEFAULT false,
  note TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (household_id, product_id, delivery_date, shift)
);

-- 9. Monthly Bills (Immutable Versioned Snapshots)
CREATE TABLE monthly_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  bill_code TEXT NOT NULL, -- e.g. MT-202612-0042
  billing_month DATE NOT NULL, -- always 1st of month (e.g. 2026-12-01)
  version INT NOT NULL DEFAULT 1,
  status bill_status NOT NULL DEFAULT 'draft',
  consumption_total NUMERIC(12,2) NOT NULL,
  adjustments_total NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  previous_balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  exact_total NUMERIC(12,2) NOT NULL,
  rounded_total NUMERIC(12,0) NOT NULL,
  rounding_delta NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  empty_bottles_due INT NOT NULL DEFAULT 0,
  snapshot_json JSONB NOT NULL, -- rate-split breakdown frozen at issue time
  issued_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, bill_code, version)
);

-- 10. Bill Adjustments (Signed Ledger Lines)
CREATE TABLE bill_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  billing_month DATE NOT NULL,
  type adjustment_type NOT NULL,
  amount NUMERIC(12,2) NOT NULL, -- negative for credits/discounts, positive for surcharges
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Payments (Partial, Full, Advance)
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE RESTRICT,
  bill_id UUID REFERENCES monthly_bills(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method payment_method NOT NULL DEFAULT 'cash',
  reference_no TEXT,
  paid_at DATE NOT NULL DEFAULT CURRENT_DATE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Customer Disputes
CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  delivery_log_id UUID NOT NULL REFERENCES delivery_logs(id) ON DELETE CASCADE,
  reason dispute_reason NOT NULL,
  customer_note TEXT,
  status dispute_status NOT NULL DEFAULT 'open',
  resolution_note TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Append-Only Audit Logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('vendor', 'customer', 'system')),
  actor_ref TEXT,
  entity TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  before_json JSONB,
  after_json JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. n8n Webhook Outbox
CREATE TABLE webhook_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  idempotency_key UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL, -- 'morning_digest', 'bills_ready', 'dispute_created'
  payload JSONB NOT NULL,
  status outbox_status NOT NULL DEFAULT 'pending',
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);
```

## 3. Performance Indexes
```sql
CREATE INDEX idx_delivery_logs_run_sheet ON delivery_logs (vendor_id, delivery_date, shift, status);
CREATE INDEX idx_delivery_logs_household_month ON delivery_logs (household_id, delivery_date);
CREATE INDEX idx_product_prices_lookup ON product_prices (product_id, effective_from DESC);
CREATE INDEX idx_households_route_order ON households (vendor_id, status, route_id, stop_order);
CREATE INDEX idx_monthly_bills_period ON monthly_bills (vendor_id, billing_month, status);
CREATE INDEX idx_disputes_open ON disputes (vendor_id, status) WHERE status = 'open';
CREATE INDEX idx_webhook_outbox_pending ON webhook_outbox (status, created_at) WHERE status = 'pending';
```

## 4. Helper View: Derived Empty Bottle Balance (Single Source of Truth)
```sql
CREATE OR REPLACE VIEW v_household_bottle_balance AS
SELECT
  s.vendor_id,
  s.household_id,
  s.product_id,
  s.opening_bottle_balance
    + COALESCE(SUM(CASE WHEN d.status IN ('delivered', 'adjusted_extra') THEN d.qty_delivered::INT ELSE 0 END), 0)
    - COALESCE(SUM(d.empties_returned), 0) AS bottles_due
FROM subscriptions s
JOIN products p ON p.id = s.product_id AND p.is_returnable = true
LEFT JOIN delivery_logs d ON d.household_id = s.household_id AND d.product_id = s.product_id
GROUP BY s.vendor_id, s.household_id, s.product_id, s.opening_bottle_balance;
```

## 5. Effective Price Lookup Function
```sql
CREATE OR REPLACE FUNCTION public.resolve_unit_price(
  p_household_id UUID,
  p_product_id UUID,
  p_date DATE
) RETURNS NUMERIC(12,2)
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    (SELECT s.custom_unit_price
     FROM subscriptions s
     WHERE s.household_id = p_household_id
       AND s.product_id = p_product_id
       AND s.custom_unit_price IS NOT NULL
       AND (s.custom_price_from IS NULL OR s.custom_price_from <= p_date)
     LIMIT 1),
    (SELECT pp.unit_price
     FROM product_prices pp
     WHERE pp.product_id = p_product_id
       AND pp.effective_from <= p_date
     ORDER BY pp.effective_from DESC
     LIMIT 1),
    0.00
  );
$$;
```

## 6. Row Level Security (RLS)
```sql
CREATE OR REPLACE FUNCTION public.current_vendor_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM vendors WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Enable RLS across ALL 14 tables
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE households ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pause_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_outbox ENABLE ROW LEVEL SECURITY;

-- Vendor owns self
CREATE POLICY vendors_self_access ON vendors
  FOR ALL USING (auth_user_id = auth.uid()) WITH CHECK (auth_user_id = auth.uid());

-- Standard tenant policy
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'routes','households','products','product_prices','subscriptions',
    'pause_rules','delivery_logs','monthly_bills','bill_adjustments',
    'payments','disputes','webhook_outbox'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY %I_vendor_iso ON %I FOR ALL USING (vendor_id = public.current_vendor_id()) WITH CHECK (vendor_id = public.current_vendor_id());',
      t, t
    );
  END LOOP;
END $$;

-- Audit logs: append-only (SELECT + INSERT only; zero UPDATE/DELETE)
CREATE POLICY audit_read ON audit_logs FOR SELECT USING (vendor_id = public.current_vendor_id());
CREATE POLICY audit_insert ON audit_logs FOR INSERT WITH CHECK (vendor_id = public.current_vendor_id());
```
> **Customer View Link Security Note:** `anon` has **zero** direct table grants. All `/c/[token]` reads and dispute/pause writes flow through Next.js server routes using the server-only secret key (`SUPABASE_SECRET_KEY` / legacy `SUPABASE_SERVICE_ROLE_KEY`) after verifying `SHA-256(token)`.
>
> **Historical Price Immutability:** Prevent `DELETE` or `UPDATE` on `product_prices` via `BEFORE UPDATE OR DELETE` trigger raising an exception if referenced by any `delivery_logs` row with `delivery_date >= effective_from`.
