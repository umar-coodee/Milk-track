# MilkTrack — Persistent AI Coding Agent Memory & Handoff Context

> **Instruction to AI Agents (Antigravity / Cursor / OpenCode / Claude Code):** Read this file FIRST before writing or refactoring any code in this repository. Never contradict the locked invariants below without explicit user override.

---

## 1. Project Identity
- **App Name:** MilkTrack — Daily Milk, Water & Newspaper Delivery Ledger
- **Problem:** Replaces paper wall calendars used by local milk, 19L filtered-water, and newspaper vendors with a 1-tap daily register, mid-month price-change billing, and WhatsApp bill sharing.
- **Stack:** Next.js (App Router, TypeScript strict) + Tailwind CSS + Supabase (Postgres + Auth + RLS) + Zod + Vitest + Vercel + optional n8n.
- **UI Blueprint:** Google Stitch prompts defined in `docs/product-design.md` (`#0F766E` Fresh Teal, `#F8FAFC` Slate-50 canvas, `Inter` with `tabular-nums`, `Noto Nastaliq Urdu` only inside Urdu receipt view).

## 2. Locked Architectural Invariants (DO NOT BREAK)
1. **No Customer Login:** Households never create accounts. Public portal `/c/[token]` uses 256-bit CSPRNG tokens stored solely as `SHA-256` hashes (`households.share_token_hash`). Routes query via server-only admin client (`SUPABASE_SECRET_KEY` / legacy `SUPABASE_SERVICE_ROLE_KEY`) with strict column whitelisting—never expose `private_note` or give `anon` table grants.
2. **Idempotent Daily Upserts:** `delivery_logs` enforces `UNIQUE(household_id, product_id, delivery_date, shift)`. Taps must always upsert, never insert blind duplicates.
3. **Price History Is Append-Only:** Mid-month price changes insert a new row in `product_prices (effective_from)`. `delivery_logs.unit_price_snapshot` locks the unit rate at log time. Never average prices across a month.
4. **Server-Side Billing Only:** `lib/billing.ts` computes totals strictly server-side from database rows. Never trust client-submitted money totals.
5. **Derived Water Bottle Balance:** Never maintain a mutable `bottles_due` column on `households`. Always derive from `v_household_bottle_balance` (`opening + delivered - empties_returned`).
6. **Exact Dates & Timezones:** Audit timestamps are `TIMESTAMPTZ` (UTC). Delivery days and `effective_from` are `DATE` strings (`YYYY-MM-DD`) evaluated in `vendors.timezone` (`Asia/Karachi` default).
7. **Zero Pending Auto-Billing:** Never silently treat unlogged `pending` days as `delivered` when issuing a bill. Trigger the pending-day resolution guard.
8. **Locked Issued Bills:** Once `monthly_bills.status` is `issued`, `partially_paid`, or `paid`, block edits to that month's `delivery_logs`. Require `bill_adjustments` or `Reopen & Re-issue v2`.
9. **Graceful n8n Degradation:** Missing `N8N_BASE_URL` must never throw errors or block daily taps/billing. Log to `webhook_outbox` safely.
10. **Soft Deletes Only:** Archive households (`status = 'inactive'`) and products (`is_active = false`); never hard-delete records tied to financial history.

## 3. Golden Reference Fixture (Must Always Pass)
- Fixture: `House 14-B (Tariq Mahmood)` — December 2026
  - Fresh Buffalo Milk (`1.5 L` Morning daily):
    - Dec 1–14 @ `220.00 PKR/L` (13 delivered, 1 pause Dec 7) = `19.5 L` → `4,290.00 PKR`
    - Dec 15–31 @ `240.00 PKR/L` (16 delivered + `0.5 L` extra Dec 20, 1 skip Dec 25) = `24.5 L` → `5,880.00 PKR`
  - 19L Filtered Water: `4 bottles @ 150.00` = `600.00 PKR` (`3` empties returned → `1` bottle due)
  - Previous Balance: `+500.00 PKR` | Credit Adjustment (Dec 18): `-100.00 PKR`
  - **Exact & Rounded Total Due:** **`11,170 PKR`**

## 4. Coding Conventions
- All API Route Handlers return `{ ok: true, data } | { ok: false, error: { code, message, details? } }`.
- Validate every request body and query parameter with shared schemas in `lib/schemas.ts`.
- Use `tabular-nums` on every numeric table cell, KPI card, and quantity badge.
- Touch targets on `/today` must stay `>= 44×44px` with zero horizontal overflow at `360px`.
- Do NOT write placeholders or `// TODO` stubs for core billing, RLS, or token hashing.

## 5. Out-of-Scope Reminders (Resist Feature Creep)
Do NOT build live payment gateway APIs, official Meta WhatsApp Business Cloud API senders, native mobile APK wrappers, GPS tracking, or multi-rider sub-accounts inside this 4-day sprint.

## 6. Copy-Paste Starter Prompt for Antigravity / Cursor / OpenCode
> "Read all files inside `/docs/` starting with `memory.md`, `database.md`, and `api-and-n8n.md`. First scaffold the Next.js App Router structure, `supabase/migrations/001_init.sql`, `lib/schemas.ts`, `lib/billing.ts`, and `tests/billing.test.ts` verifying the House 14-B golden fixture equals PKR 11,170. Show test output before building UI routes."

## 7. Current Status Tracker
- [x] Discovery & 50 locked decisions (`conversation.md`)
- [x] Complete 10 specification files authored
- [ ] Google Stitch screen exports
- [ ] Supabase schema migration & RLS check
- [ ] `lib/billing.ts` + Vitest golden suite green
- [ ] `/today`, `/customers`, `/bills`, `/reports`, `/c/[token]` wired
- [ ] Live Vercel deployment & 3-min demo rehearsal
