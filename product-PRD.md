# MilkTrack — Product Requirements Document (PRD)

**Version:** 1.0 (Capstone Lock)  
**Product:** MilkTrack — Daily Milk, Water & Newspaper Delivery Ledger  
**Target Market:** Local residential delivery vendors (milkmen, 19L filtered-water suppliers, newspaper hawkers) and the households they serve across urban neighborhoods (PKR / WhatsApp-first default).  
**Delivery Window:** 4-day capstone sprint (Team of 5).

---

## 1. Problem Statement
Local vendors and households track recurring daily deliveries (milk liters, water cans, newspapers) using paper wall calendars or unindexed notebooks. At month-end, disagreements arise over skipped mornings, vacation dates, extra bottles ordered for guests, unreturned empty 19L cans, and mid-month price hikes—costing vendors delayed collections and damaging household trust.

## 2. Product Vision & Value Proposition
Replace paper calendars with a **1-tap mobile daily register** that calculates dispute-proof monthly bills—handling mid-month rate changes, vacation pauses, extras, empty bottles, and carry-forward balances automatically—and shares a localized **WhatsApp bill + private no-login live calendar link**.

## 3. Target Personas
| Persona | Goal | Pain Point | Access Mode |
|---|---|---|---|
| **Local Vendor ("Tariq Dairy / Water")** | Log 25–120 morning stops in under 5 minutes and collect bills on time | Forgetting skips, recomputing mid-month rate splits manually, chasing arrears | Authenticated mobile web app |
| **Household Customer ("House 14-B")** | Verify exact delivered dates before paying and pause deliveries during travel | Surprise month-end totals, texting skips that get forgotten | No-login private link (`/c/[token]`) |
| **Capstone Evaluator / Judge** | Validate architecture, billing accuracy, UX speed, and security in under 3 minutes | Blank dashboards requiring manual setup | 1-click `Load Demo Vendor` |

## 4. Core Features & Functional Requirements (MVP)

### FR-1: Onboarding & 1-Click Demo Seed
- 3-step setup: Vendor business name, WhatsApp number, currency (`PKR` default), timezone (`Asia/Karachi`) → select/customize seeded product presets → add households (or click **Load Demo Vendor**).
- Demo Vendor seeds **12 households across 2 routes**, 3 products (`Fresh Buffalo Milk / L`, `19L Filtered Water`, `Daily Newspaper`), a **Dec 15 price hike** (`220 → 240 PKR/L`), 2 vacation pauses, 1 open dispute, returnable empty-bottle counts, and 1 partial payment.

### FR-2: Flexible Product Catalog & Effective-Dated Pricing
- Preset & custom products supporting units (`L`, `bottle`, `copy`, `kg`, `pack`), `qty_step` (`0.25`, `0.5`, `1`), `cadence` (`daily`, `twice_daily`, `alternate_days`, `on_demand`), and `is_returnable` flag (tracks empty cans).
- Mid-month price changes INSERT a new `product_prices` record with `effective_from` date. Historical logs stay locked to their original `unit_price_snapshot`.

### FR-3: Routes, Households & Subscriptions
- Named routes (`Block A`, `Phase 5 Street 3`) ordered by `stop_order`.
- Household stores display name, address label, WhatsApp phone (`+92...`), notes (vendor-private), and revocable tokenized Customer View Link.
- Subscriptions attach products to a household with default shift qty and optional `custom_unit_price` override.

### FR-4: 1-Tap Daily Run Sheet (`/today`)
- Date picker + Morning / Evening shift tabs + progress meter (`18 / 25 logged`) + status filter chips (`All`, `Pending`, `Skipped`, `Disputed`).
- **Row actions:** 1-tap Green Check (`delivered` at subscribed qty), Red Cross (`skipped_vendor` / `skipped_customer`), Qty chip drawer (adjust qty, record `empties_returned`, or add one-off `+ Extra` item).
- Sticky **Mark Remaining Delivered** FAB confirms how many `pending` rows will update before committing.
- **Offline queue:** Failed taps save optimistically in `localStorage` and auto-sync when connectivity returns.

### FR-5: Vacation Pauses & Cutoff Rules
- Date-range pauses apply per household OR per product (e.g., pause Milk & Newspaper Dec 10–14, keep Water active).
- Vendor-configurable cutoffs (default `22:00` PKT for Morning, `14:00` PKT for Evening). Customer requests submitted via `/c/[token]` before cutoff auto-apply; after cutoff enter `pending_approval`.

### FR-6: Dispute-Proof Monthly Billing Engine
- **Pending Day Guard:** Warns vendor before generating a bill if any date in the period remains `pending`; offers 1-tap bulk resolution.
- **Worked Golden Reference Case (`House 14-B`, December 2026):**
  - Fresh Buffalo Milk (`1.5 L` Morning, daily):
    - Dec 1–14 @ `220.00 PKR/L`: 13 delivered (`19.5 L`) + 1 vacation skip (Dec 7) = **4,290.00 PKR**
    - Dec 15–31 @ `240.00 PKR/L`: 16 delivered + `0.5 L` extra Dec 20 (`24.5 L`) + 1 customer skip (Dec 25) = **5,880.00 PKR**
    - Total Milk: `44.0 L` = **10,170.00 PKR**
  - 19L Filtered Water (`on_demand`): 4 bottles @ `150.00 PKR` = **600.00 PKR** (3 empties returned → `1` bottle due)
  - Previous Balance (Nov arrears): **+500.00 PKR**
  - Credit Adjustment (Dec 18 spilled milk): **-100.00 PKR**
  - **Total Payable:** **11,170 PKR** (rounded half-up to nearest whole PKR).
- **Bill Lifecycle:** `draft` → `issued` (`MT-202612-0042`, immutable snapshot) → `partially_paid` → `paid` (or `void_superseded` when re-issued as `v2`).
- **Adjustments & Payments:** Supports partial/full/advance payments tagged `cash`, `jazzcash`, `easypaisa`, or `bank_raast`.

### FR-7: WhatsApp Share & Localized Receipt Card
- Generates instant `https://wa.me/{phone}?text={encoded}` message in **English**, **Roman Urdu**, or **Urdu**.
- Mobile receipt view supports `@media print` and client-side PNG download (`html-to-image`) with rate-split breakdown, JazzCash/EasyPaisa/IBAN instructions, and `/c/[token]` verification link + QR.

### FR-8: No-Login Customer View Link (`/c/[token]`)
- Shows monthly color-coded calendar grid, rate-split summary, payment ledger, empty bottle balance, vacation pause request form, and per-day `Report Issue` button (`wrong_qty`, `not_delivered`, `wrong_price`, `missing_return`).

### FR-9: Reports & Monetization Tiers
- `/reports`: Expected Revenue, Collected, Outstanding, Total Units Delivered per Product, Top Skipped Day, Open Disputes.
- **Planned Pricing:**
  - **Free:** Up to 25 active households, unlimited daily logs, `wa.me` share, Customer View Links.
  - **Pro (`PKR 499/mo`):** Unlimited households, custom logo/payment footer, bulk overdue reminder queue, n8n scheduled digests.
  - **Dairy / Team (`PKR 1,499/mo`, Phase 2):** Multi-rider PIN sub-accounts & daily route reconciliation.

## 5. Non-Functional Requirements
- **Performance:** Today Run Sheet loads < 150ms server-side (p95) for 100 households; tap optimistic feedback < 50ms.
- **Security:** Strict Supabase RLS tenant isolation, hashed CSPRNG share tokens, HMAC-signed n8n webhooks, server-side billing calculations.
- **Accessibility:** Minimum `44×44px` tap targets for one-handed outdoor morning use; WCAG AA contrast (`>= 4.5:1`).
- **Browser Support:** Chrome Android, Safari iOS, desktop Chromium/Edge/Firefox.

## 6. Explicit Non-Goals (Out of Scope for 4-Day Sprint)
1. Live payment gateway charging (JazzCash/EasyPaisa merchant APIs or Stripe checkout).
2. Meta WhatsApp Business Cloud API template approvals (using `wa.me` + optional n8n notifications).
3. Native Android/iOS app store binaries.
4. Live GPS rider tracking & push notification infrastructure.
5. Multi-rider sub-account RBAC (documented as Phase 2).

## 7. Success Metrics (Capstone & Post-Launch)
- Demo evaluator completes *Load Demo → Toggle Log → Change Price → Issue WhatsApp Bill → Open Customer Link & Submit Dispute* in **under 3 minutes**.
- **0** rounding or mid-month price-split mismatches across unit test suite.
- **100%** RLS isolation verification (Vendor B cannot read/write Vendor A rows).
- Target real-world metric: cut daily logging time from ~15 min paper writing to **< 3 min** for 30 households.
