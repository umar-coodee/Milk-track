# MilkTrack — API Contracts, WhatsApp Formatter & n8n Workflows

## 1. Standard Response Envelope
All `/api/v1/*` Route Handlers return:
```json
// Success
{ "ok": true, "data": { ... }, "meta": { "timestamp": "2026-12-20T03:30:00Z" } }

// Error
{ "ok": false, "error": { "code": "BILL_HAS_PENDING_DAYS", "message": "Resolve 3 pending dates before issuing bill.", "details": { "pending_dates": ["2026-12-18"] } } }
```

## 2. Core REST Endpoints (`/api/v1/*`)

| Method & Path | Auth | Purpose |
|---|---|---|
| `POST /api/v1/demo/seed` | Vendor | Idempotently seeds Demo Vendor (12 houses, Dec 15 hike, 2 pauses, 1 dispute, water empties, partial payment). |
| `GET /api/v1/run-sheet?date=YYYY-MM-DD&shift=morning` | Vendor | Generates missing scheduled `pending` rows for that date/shift (respecting `pause_rules` & `cadence`), returns route-ordered stops + KPI counts. |
| `PUT /api/v1/delivery-logs/upsert` | Vendor | Idempotent 1-tap save (`UNIQUE(household_id, product_id, delivery_date, shift)`). Resolves & locks `unit_price_snapshot` server-side. Blocks edits on locked billed months. |
| `POST /api/v1/delivery-logs/bulk-mark` | Vendor | Marks all `pending` rows for `{ date, shift, route_id? }` as `delivered` or `skipped_vendor`. |
| `POST /api/v1/products/[id]/prices` | Vendor | Appends new `product_prices` row `{ unit_price, effective_from }`; writes `audit_logs`. |
| `POST /api/v1/households/[id]/rotate-token` | Vendor | Generates new 256-bit share token, stores `SHA-256` hash, returns raw URL once. |
| `GET /api/v1/bills/preview?month=2026-12&household_id=...` | Vendor | Runs `lib/billing.ts` dry-run showing exact rate-split lines & pending-day warnings. |
| `POST /api/v1/bills/issue` | Vendor | Freezes immutable `monthly_bills` snapshot (`MT-YYYYMM-XXXX`), updates status to `issued`, logs audit row. Pass `reissue_reason` to supersede prior version (`v2`). |
| `POST /api/v1/bills/[id]/adjustments` | Vendor | Inserts signed `bill_adjustments` (`credit`, `surcharge`, `discount`, `bottle_deposit`). |
| `POST /api/v1/payments` | Vendor | Records partial/full/advance payment; recalculates `amount_paid` & bill status (`partially_paid` / `paid`). |
| `PATCH /api/v1/disputes/[id]/resolve` | Vendor | Resolves open dispute (`approved_adjusted` edits `delivery_logs` + writes `audit_logs`; or `rejected`). |
| `GET /api/v1/reports?month=2026-12` | Vendor | SQL aggregation for Expected, Collected, Outstanding, Volume by product, Top skipped day. |
| `GET /api/v1/public/[token]?month=2026-12` | Token | Returns sanitized household calendar, rate-split estimate, bottle balance, and payment history. |
| `POST /api/v1/public/[token]/pause` | Token | Checks vendor cutoff server-side → inserts `pause_rules` as `approved` or `pending_approval`. |
| `POST /api/v1/public/[token]/dispute` | Token | Inserts `disputes` row (max 5 open), pushes `dispute_created` to `webhook_outbox`. |
| `POST /api/v1/outbox/retry` | Vendor | Retries failed `webhook_outbox` items. |

### Key Payload Example — `PUT /api/v1/delivery-logs/upsert`
```json
{
  "household_id": "a1b2c3d4-...",
  "product_id": "e5f6g7h8-...",
  "delivery_date": "2026-12-20",
  "shift": "morning",
  "status": "adjusted_extra",
  "qty_delivered": 2.0,
  "empties_returned": 0,
  "is_one_off": false,
  "note": "Extra 0.5 L for guests"
}
```

## 3. Pure Billing Engine Contract (`lib/billing.ts`)
- Groups delivered logs (`status IN ('delivered', 'adjusted_extra')`) by `(product_id, unit_price_snapshot)`.
- Computes `line_total = roundHalfUp2(sum_qty * unit_price_snapshot)`.
- Sums `consumption_total = sum(line_total)`.
- Adds `previous_balance` (`households.opening_balance` + prior unpaid bill carry-forward − prior advance payments).
- Adds `adjustments_total` (signed sum of `bill_adjustments` in `billing_month`).
- `exact_total = consumption_total + previous_balance + adjustments_total`.
- `rounded_total = Math.round(exact_total)` (half-up for PKR), `rounding_delta = rounded_total - exact_total`.

## 4. WhatsApp Bill Templates (`wa.me` Instant Share)
Format: `https://wa.me/${phoneDigitsOnly}?text=${encodeURIComponent(message)}`

### English (`en`)
```text
*Tariq Dairy & Water — Dec 2026 Bill*
Bill #: MT-202612-0042 | House 14-B (Tariq Mahmood)

• Milk (Dec 1–14): 19.5 L × Rs 220 = Rs 4,290
• Milk (Dec 15–31): 24.5 L × Rs 240 = Rs 5,880
• 19L Water: 4 bottles × Rs 150 = Rs 600
• Prev. Balance: +Rs 500
• Credit (Dec 18 spilled milk): -Rs 100
──────────────────
*Total Due: Rs 11,170*
Empty Water Bottles Due: 1

JazzCash / EasyPaisa: 0300-XXXXXXX
Check live calendar & report issues:
https://milktrack.vercel.app/c/<token>
```

### Roman Urdu (`ur_latn`)
```text
*Tariq Dairy & Water — Dec 2026 Ka Bill*
Bill #: MT-202612-0042 | House 14-B (Tariq Mahmood)

• Doodh (1–14 Dec): 19.5 L × Rs 220 = Rs 4,290
• Doodh (15–31 Dec): 24.5 L × Rs 240 = Rs 5,880
• 19L Paani: 4 bottles × Rs 150 = Rs 600
• Pichla Baqaya: +Rs 500
• Credit (18 Dec): -Rs 100
──────────────────
*Kul Raqam: Rs 11,170*
Khali Paani Bottles Baqi: 1

JazzCash / EasyPaisa: 0300-XXXXXXX
Apna live calendar dekhein:
https://milktrack.vercel.app/c/<token>
```

### Urdu (`ur`)
```text
*طارق ڈیری اینڈ واٹر — دسمبر 2026 بل*
بل نمبر: MT-202612-0042 | ہاؤس 14-B (طارق محمود)

• دودھ (1–14 دسمبر): 19.5 لیٹر × 220 = 4,290 روپے
• دودھ (15–31 دسمبر): 24.5 لیٹر × 240 = 5,880 روپے
• 19 لیٹر پانی: 4 بوتلیں × 150 = 600 روپے
• سابقہ بقایا: +500 روپے
• کریڈٹ (18 دسمبر): -100 روپے
──────────────────
*کل واجب الادا رقم: 11,170 روپے*
خالی پانی کی بوتلیں باقی: 1

لائیو کیلنڈر دیکھیں:
https://milktrack.vercel.app/c/<token>
```

## 5. n8n Automation Workflows (Optional Layer — Graceful Fallback)
All outbound webhooks flow via `webhook_outbox` with HMAC-SHA256 signature (`X-MilkTrack-Signature`). If `N8N_BASE_URL` is unset, outbox logs remain cleanly as `skipped_no_n8n` and **never block UI flows**.

| Workflow ID | Trigger | Nodes Pipeline | Output |
|---|---|---|---|
| **WF-01: Morning Skip & Pending Digest** | Cron `05:30 PKT` daily | Cron → HTTP GET `/api/v1/webhooks/morning-digest` (HMAC auth) → Split active pauses/pending approvals → Format Roman Urdu/English summary → Telegram/Email/Slack Vendor Alert | Vendor sees today's vacation skips before leaving on route. |
| **WF-02: Month-End Draft Bills Ready** | Cron `1st of month, 09:00 PKT` | Cron → HTTP POST `/api/v1/webhooks/generate-drafts` → IF `pending_days > 0` alert Vendor to clear pending; ELSE summarize bill count & total PKR → Vendor Email/Telegram | Zero forgotten end-of-month billing runs. |
| **WF-03: Instant Dispute Alert** | Webhook (`dispute_created`) | Webhook Trigger → Verify HMAC & Timestamp → IF `reason == 'not_delivered'` flag Urgent → Notify Vendor (Email/Telegram) with deep link `/today?dispute=<id>` | Disputes resolved same day before month-end tension. |
