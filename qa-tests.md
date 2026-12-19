# MilkTrack — QA, Edge-Case & Capstone Demo Test Plan

## 1. Golden Unit Tests (`vitest` — `lib/billing.test.ts`)
| ID | Scenario | Input | Expected Output |
|---|---|---|---|
| **U-01** | Mid-month milk hike + water + arrears + credit | `House 14-B`, Dec 2026: 19.5L @ 220 + 24.5L @ 240 + 4×150 + 500 arrears − 100 credit | `consumption = 10,770.00`, `exact_total = 11,170.00`, `rounded_total = 11170`, `rounding_delta = 0.00`, 2 milk rate-split lines |
| **U-02** | Fractional milk half-up rounding | `0.75 L × 225.50 PKR` (`169.125`) | `line_total = 169.13`, `rounded_total = 169`, `rounding_delta = -0.13` |
| **U-03** | Zero deliveries (full-month vacation) | 31 days `paused_vacation`, `previous_balance = 500` | `consumption = 0.00`, `rounded_total = 500` (does NOT crash or hide arrears) |
| **U-04** | Advance payment overpayment | Bill `4,000`, customer paid `5,000` | Status `paid`; next month `previous_balance = -1000.00` |
| **U-05** | Custom household override vs catalog hike | Household override `200 PKR/L` from `2026-12-01`; catalog jumps `220 → 240` on Dec 15 | Override household stays at `200 PKR/L` unless `custom_unit_price` updated |
| **U-06** | Empty 19L bottle derived math | Opening `2` due + `4` delivered − `3` returned | `bottles_due = 3` (skips ignored in delivered count) |
| **U-07** | Skipped day billing exclusion | 1 `skipped_customer` + 1 `skipped_vendor` + 1 `paused_vacation` | All contribute `0.00 PKR` to bill total |
| **U-08** | One-off extra item without subscription | Household has Milk only; adds `1 pack Yogurt @ 180` (`is_one_off = true`) | Appears as separate bill line item `180.00 PKR` |

## 2. Database & Security Integration Tests
| ID | Check | Verification Step | Pass Criteria |
|---|---|---|---|
| **S-01** | Cross-tenant RLS | Authenticate as Vendor B; query `delivery_logs` using Vendor A `household_id` | Returns `0` rows / HTTP `403` |
| **S-02** | Double-tap idempotency | Fire 2 parallel `PUT /api/v1/delivery-logs/upsert` with same `(household_id, product_id, date, shift)` | Exactly **1** row exists; billing never doubles |
| **S-03** | Customer token privacy | Fetch `GET /api/v1/public/[token]` | `private_note`, other houses, vendor email strictly absent from JSON |
| **S-04** | Token revocation | Click `Rotate Share Link`; call old token URL | Old URL returns `404`; new URL returns `200` |
| **S-05** | Cutoff enforcement | Submit pause request for tomorrow morning at `23:15 PKT` (past `22:00` cutoff) | Created as `pending_approval`, NOT `approved` |
| **S-06** | Locked billed month | Issue Dec 2026 bill; try `PUT /api/v1/delivery-logs/upsert` for Dec 10 | Blocked with `409 MONTH_LOCKED` |
| **S-07** | Rate-limit spam guard | POST 12 dispute calls in 10 sec on `/api/v1/public/[token]/dispute` | Requests 11–12 return `429` |
| **S-08** | Webhook HMAC mismatch | POST spoofed payload to n8n callback with wrong signature | Rejected `401 Unauthorized` |

## 3. UI & Manual E2E Smoke Checklist (Mobile `390×844` + Desktop)
- [ ] Cold login → click **Load Demo Vendor** → lands on Today Run Sheet in < 3 sec with 12 households.
- [ ] Tap green check on a pending row → flips to `Delivered` instantly (`< 50ms`), progress counter increments.
- [ ] Toggle browser DevTools **Offline** → tap 2 rows → amber `Offline — 2 queued` pill appears → go Online → syncs cleanly with zero duplicates.
- [ ] Open `+ Extra` sheet → bump milk `1.5 → 2.0 L` + record `1` empty water bottle returned → bottle due count updates.
- [ ] Add mid-month price hike effective Dec 15 → confirm Dec 14 stays at old rate and Dec 15+ uses new rate.
- [ ] Attempt to issue bill while 1 day is `pending` → warning banner blocks blind auto-billing; resolve pending → bill issues `MT-202612-XXXX`.
- [ ] Switch bill preview across **English / Roman Urdu / Urdu** → verify Nastaliq RTL rendering has no clipped numbers.
- [ ] Click **Send on WhatsApp** → opens `wa.me` with properly encoded multi-line bill & `/c/[token]` link.
- [ ] Download PNG receipt → opens crisp shareable image with rate split + QR code.
- [ ] Open `/c/[token]` in incognito window → zero login prompt → submit dispute → appears immediately on Vendor's Disputed filter & creates `audit_logs` entry on resolution.
- [ ] Check `/today` on `360px` wide viewport → zero horizontal scroll overflow; all action buttons `>= 44×44px`.

## 4. 3-Minute Live Capstone Demo Script
1. **0:00–0:30 (Problem + Login):** Show paper-calendar pain → click **Load Demo Vendor**.
2. **0:30–1:15 (1-Tap Speed):** Check off 2 stops, add `+0.5 L` extra milk + `1` returned water bottle, show offline pill toggle.
3. **1:15–2:00 (Mid-Month Price Hike + Bill):** Open `House 14-B` bill (`MT-202612-0042`) highlighting `Dec 1–14 @ Rs 220` vs `Dec 15–31 @ Rs 240`, `Rs 11,170` total, flip **English → Roman Urdu → اردو**, trigger WhatsApp share.
4. **2:00–2:40 (Zero-Friction Customer Portal):** Open `/c/[token]` on phone/incognito tab, file a `wrong_qty` dispute, flip back to Vendor, approve dispute, show `audit_logs` trail.
5. **2:40–3:00 (Scale & Business):** Flash `/reports` KPIs + n8n `WF-01/02/03` outbox status + Freemium `PKR 499/mo` model.
