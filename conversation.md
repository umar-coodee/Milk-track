# MilkTrack — Product Discovery Decision Log (Q1–Q50)

**Project:** MilkTrack — Daily Milk, Water & Newspaper Delivery Ledger  
**Format:** 4-day AI Fluency Capstone (Team of 5 Students)  
**Target Stack:** Google Stitch → Google AI Studio → Antigravity / Cursor / OpenCode → Next.js (App Router) + Tailwind CSS + Supabase + GitHub + Vercel (+ optional n8n webhooks)  
**Default Locale:** Lahore / Pakistan market defaults (`PKR`, `Asia/Karachi` UTC+5, `wa.me` WhatsApp billing)  
**Decision Mode:** Batch 1 recommendations + AI-selected best-practice defaults across Batches 2–10 (2026-12-20)

---

## Batch 1 — Core Users, Stack & MVP Scope (Q1–Q5)
- **Q1. Primary user logging deliveries (source of truth)?** → **D. Vendor-first + no-login Customer View Link.** Vendor taps to log; households check a tokenized `/c/[token]` link with zero signup friction to verify calendars, request skips, or flag mistakes.
- **Q2. Backend & hosting stack?** → **B. Next.js (App Router) + Tailwind CSS + Supabase (Postgres/Auth/RLS) on Vercel + n8n webhooks.** Includes instant `wa.me` link sharing so demos work even without external automation live.
- **Q3. How Milk, Water & Newspaper sit in one ledger?** → **C. Flexible custom product catalog with presets.** Seeded presets (`Fresh Milk / L`, `19L Filtered Water Bottle`, `Daily Newspaper`) plus custom products (yogurt, eggs, Sunday edition).
- **Q4. Delivery shifts & schedules?** → **D. Per-product cadence rules.** Each product uses `daily`, `twice_daily` (Morning + Evening), `alternate_days`, or `on_demand` (e.g., water refills).
- **Q5. Language, currency & form factor?** → **D. English-only dashboard UI + English / Roman Urdu / Urdu WhatsApp bill selector.** Mobile-first web app, default `PKR` (configurable).

## Batch 2 — Quantities, Extra Deliveries & Daily Log States (Q6–Q10)
- **Q6. Quantity input ergonomics?** → **C. Product-specific steppers + quick chips.** Milk steps by `0.25` / `0.5` L (chips: `0.5, 1, 1.5, 2`); bottles & newspapers step by `1` (chips: `1, 2, 3`).
- **Q7. Daily delivery statuses?** → **D. Six explicit states:** `pending`, `delivered`, `skipped_customer`, `skipped_vendor`, `paused_vacation`, `adjusted_extra`. Never represent skips as blank/missing rows.
- **Q8. Ad-hoc extras & one-off items?** → **C. Inline `+ Extra` sheet on any household row.** Allows bumping today's subscribed qty OR adding a non-subscribed catalog item (`is_one_off = true`) billed to that exact date.
- **Q9. Unlogged past days at month-end?** → **B. Block blind auto-billing.** Surface a `Resolve Pending Days` banner listing unresolved dates with 1-tap bulk-mark `Delivered` or `Skipped` per day/route before issuing bills.
- **Q10. Retroactive edits?** → **C. Open edits while month is open (audit-logged); locked once bill is `issued`/`paid`.** Post-issue corrections require an explicit `bill_adjustments` credit/surcharge or `Reopen & Re-issue v2`.

## Batch 3 — Pricing, Mid-Month Rate Changes & Billing Math (Q11–Q15)
- **Q11. Mid-month price changes?** → **C. Effective-dated `product_prices` + `unit_price_snapshot` per log row.** Old dates remain at old rates; new dates adopt the new rate automatically; bill splits subtotals by rate tier.
- **Q12. Per-household custom pricing?** → **C. Optional override (`custom_unit_price` + `custom_price_from`) on `subscriptions`.** Falls back to `product_prices` catalog rate when null.
- **Q13. Precision & rounding?** → **B. Exact `NUMERIC(12,2)` line items + final bill rounded half-up to nearest whole PKR.** Display exact rounding delta when non-zero so totals match cash/transfer handoffs.
- **Q14. Returnable 19L bottle tracking?** → **C. Derived balance from delivery logs + `opening_bottle_balance`.** Track `empties_returned` per water delivery and optional refundable deposit adjustment; never rely on manually drifted counters.
- **Q15. Fees, discounts & credits?** → **C. Signed `bill_adjustments` table.** Supports `credit`, `surcharge`, `discount`, `opening_balance`, and `bottle_deposit` with mandatory reason text.

## Batch 4 — Payments, Arrears, Vacation Skips & Disputes (Q16–Q20)
- **Q16. Unpaid balances & partial payments?** → **C. Full running ledger.** `payments` table supports Cash, JazzCash, EasyPaisa, and Bank/RAAST partial, full, or advance payments; carry-forward computes automatically.
- **Q17. Vacation skip workflow?** → **C. Date-range `pause_rules` scoped per household or per product.** Lets families pause Milk + Newspaper for 5 days while keeping Water active; pre-fills rows as `paused_vacation`.
- **Q18. Customer skip cutoff?** → **B. Configurable vendor cutoff (default `22:00` PKT for Morning, `14:00` PKT for Evening).** Before cutoff → auto-applied; after cutoff → queued as `pending_approval`.
- **Q19. Dispute resolution?** → **C. Per-date `"Report Issue"` creates a `disputes` row** (`wrong_qty`, `not_delivered`, `wrong_price`, `missing_return`). Vendor approves/edits/rejects; `audit_logs` stores before/after snapshots.
- **Q20. Bill lifecycle & numbering?** → **C. Immutable versioned snapshots.** States: `draft → issued → partially_paid → paid | void_superseded`. Sequential bill codes (`MT-YYYYMM-XXXX`) + `version` integer (`v1`, `v2`).

## Batch 5 — UX Flows, Daily Speed & Mobile Ergonomics (Q21–Q25)
- **Q21. Default landing screen after login?** → **B. `Today's Run Sheet`.** Grouped by route/stop order, date switcher, Morning/Evening pill toggle, progress counter (`18 / 25 logged`).
- **Q22. True 1-tap logging pattern?** → **C. Big green check = 1-tap `Delivered` (subscribed qty), red `×` = `Skip`, qty chip = edit/extra, sticky FAB = `Mark Remaining Delivered`.**
- **Q23. Route ordering & filtering?** → **C. Named `routes` with integer `stop_order`, search bar, status chips (`All | Pending | Skipped | Disputed`), collapsible route headers.**
- **Q24. Cold-start onboarding?** → **C. 3-step setup (< 2 min) + 1-click `"Load Demo Vendor"`.** Lets evaluators jump into rich populated data immediately without manual typing.
- **Q25. Flaky street connectivity?** → **B. Optimistic UI + `localStorage` retry queue for pending taps.** Shows `Offline — 3 queued` pill and replays idempotent upserts on reconnect.

## Batch 6 — WhatsApp Bill Format, Share UX & Customer Portal (Q26–Q30)
- **Q26. WhatsApp share transport?** → **C. Zero-approval `wa.me/{phone}?text={encoded}` + Copy Text + PNG/Print bill card.** Works reliably on free student accounts with zero Meta API wait.
- **Q27. Customer View Link (`/c/[token]`) contents?** → **C. Color-coded monthly calendar, itemized totals with rate splits, arrears/payments, empty bottle count, vacation pause form, per-day dispute button.** Strictly zero access to vendor notes or other households.
- **Q28. Multi-language WhatsApp bills?** → **B. Deterministic localized templates** (`en`, `ur-Latn` Roman Urdu, `ur` Urdu script) with clean formatting and explicit mid-month rate-change subtotals.
- **Q29. Printable / visual receipt?** → **B. Narrow mobile-card receipt (`@media print` + `html-to-image` PNG)** containing vendor header, bill code, date summary, JazzCash/EasyPaisa/IBAN details, and link/QR back to `/c/[token]`.
- **Q30. Unpaid bill nudges?** → **B. Manual 1-tap `Send Reminder` via `wa.me` inside `Bills` tab + optional n8n vendor summary digest.**

## Batch 7 — Database Rules, Multi-Tenancy & Data Integrity (Q31–Q35)
- **Q31. Multi-tenant isolation?** → **A. Shared Postgres + `vendor_id` FK + strict RLS on every table.** Uses `public.current_vendor_id()` (`STABLE SECURITY DEFINER`).
- **Q32. Household removal?** → **B. Soft delete (`status = 'inactive'`, `archived_at`).** Preserves historical billing and audit integrity.
- **Q33. Product/price removal?** → **B. Soft archive products (`is_active = false`); append-only `product_prices`.** Never mutate historical price rows referenced by logs.
- **Q34. Double-tap duplicate protection?** → **C. Composite unique constraint `UNIQUE (household_id, product_id, delivery_date, shift)`** (plus partial index nuance for one-offs handled cleanly via upsert/merge).
- **Q35. Timezone strategy?** → **A. `TIMESTAMPTZ` UTC for audit events; `DATE` for business delivery days** resolved in `vendors.timezone` (default `Asia/Karachi`).

## Batch 8 — Security, Privacy & Token Hygiene (Q36–Q40)
- **Q36. Vendor auth?** → **B. Supabase Auth (Email/Password + Magic Link OTP + optional Google OAuth).** Zero SMS gateway cost during capstone.
- **Q37. Customer View Link token security?** → **C. 256-bit CSPRNG random token; store `SHA-256` hash (`share_token_hash`) in DB.** Supports expiry + 1-tap `Rotate/Revoke Link`. Public routes fetch via server-only service-role helper, never via raw anon table SELECT.
- **Q38. Public `/c/[token]` mutation abuse prevention?** → **B. Zod validation + honeypot + per-token/IP rate limit (10 req/min) + server-side cutoff check + max 5 open disputes/household.**
- **Q39. Webhook security?** → **C. `X-MilkTrack-Signature` HMAC-SHA256 + `X-MilkTrack-Timestamp` replay guard (< 5 min).** Secret keys strictly server-side (never `NEXT_PUBLIC_`).
- **Q40. PII minimization?** → **B. Display name, street/house label, and WhatsApp phone only.** Zero CNIC, GPS home coordinates, or bank card numbers. Synthetic demo data only in public showcase.

## Batch 9 — API Contracts, n8n Automation & Observability (Q41–Q45)
- **Q41. Mutation/API style?** → **B. Unified Next.js Route Handlers `/api/v1/*` with shared Zod schemas and `{ ok, data, error }` response envelope.**
- **Q42. Billing computation source of truth?** → **A. Pure shared TypeScript engine (`lib/billing.ts`) executed exclusively server-side on save/issue.** Client previews never dictate persisted totals.
- **Q43. Core n8n workflows?** → **C. Three focused workflows** (`WF-01` Morning Skip & Pending Digest, `WF-02` Month-End Draft Bills Alert, `WF-03` Instant Dispute Alert), logged via `webhook_outbox`.
- **Q44. Outbound failure recovery?** → **B. Non-blocking outbox with `idempotency_key` UUID.** n8n downtime never breaks daily logging; failed pushes surface a retry button in Settings.
- **Q45. Audit & error logs?** → **B. Append-only `audit_logs` table** recording `before_json`, `after_json`, `actor_type`, and `reason` for price changes, bills, payments, and disputes.

## Batch 10 — Monetization, Scale, Analytics & 4-Day Cut-Line (Q46–Q50)
- **Q46. Monetization model?** → **C. Freemium SaaS.** Free (up to 25 households), Pro (`PKR 499/mo`: unlimited households, bulk reminders, custom branding, multi-route), Dairy/Team (`PKR 1,499/mo`: Phase 2 multi-rider RBAC).
- **Q47. Capstone demo wow factor?** → **C. 1-click `"Load Demo Vendor"`** seeding 12 realistic households, a Dec 15 milk price hike (`220 → 240 PKR/L`), 2 active vacations, 1 open dispute, 3 returnable water balances, and 1 partial payment.
- **Q48. Reports scope?** → **B. Single `/reports` KPI card deck + bar breakdown** (Expected Revenue, Collected, Outstanding, Volume by Product, Top Skipped Day, Open Disputes) via SQL aggregation.
- **Q49. Scale target?** → **B. MVP tuned for 100 vendors × 100 households (~300k logs/month)** on Supabase Free Tier; composite indexes keep Today Run Sheet reads < 150ms.
- **Q50. Explicit MVP non-goals (Phase 2 cut-line)?** → **D. Excluded from 4-day sprint:** Live payment gateway checkout, native APK/iOS apps, Meta WhatsApp Business Cloud API, live GPS rider tracking, and multi-rider sub-accounts.
