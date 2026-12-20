# MilkTrack — Daily Milk, Water & Newspaper Delivery Ledger

Next.js (App Router) + Tailwind CSS + Supabase (Postgres, Auth, RLS) → deploy on Vercel.
Built from the 10 spec files (`product-PRD.md`, `database.md`, `api-and-n8n.md`, `qa-tests.md`, …).

## 1. Run it locally
```bash
npm install
cp .env.example .env.local      # then fill in the values (see step 2)
npm run dev                     # http://localhost:3000
```

## 2. Supabase setup (10 minutes)
1. supabase.com → **New project**.
2. **SQL Editor** → paste the whole file `supabase/migrations/001_init.sql` → **Run**.
3. **Project Settings → API Keys**: copy
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - publishable (or `anon`) key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - secret (or `service_role`) key → `SUPABASE_SECRET_KEY`  (**server only, never share it**)
4. `TOKEN_PEPPER` = any long random text (e.g. 40 random characters).
5. **Authentication → Providers**: Email is on by default. For the "Try Demo" guest button, also enable **Anonymous sign-ins**.
   For quick testing you can switch off *Confirm email* under Authentication → Sign In / Providers → Email.
6. **Authentication → URL Configuration**: Site URL = your Vercel URL; add `http://localhost:3000/**` and `https://*.vercel.app/**` to Redirect URLs.

## 3. First use
Sign up → onboarding → **Save & Load Demo Vendor**. You get 12 households, a Dec 15 milk price hike (220 → 240), vacations,
one open dispute, empty bottles and a partial payment. **House 14-B → December bill = Rs 11,170** (the golden test from `memory.md`).
(In Today, use the date arrows to go to Dec 2026 if the real date is different.)

## 4. Deploy on Vercel
Push to GitHub → vercel.com → Import → add the env vars from `.env.example` (Production + Preview) → Deploy.
Set `NEXT_PUBLIC_APP_URL` to the live URL.

## 5. Tests
`npm test` runs 30 tests: billing golden cases U-01…U-08 + the QA numbers (8,400 mid-month change, 1,000 carry-forward),
WhatsApp text in 3 languages, pending-day guard, cutoff rule, HMAC / rate-limit, and the SQL schema + RLS on a real Postgres engine.

## Where things are
| What | File |
|---|---|
| Billing engine (pure, owned by the Billing role) | `lib/billing.ts`, `tests/billing.test.ts` |
| Loads data + runs billing per month | `lib/billing-data.ts` |
| WhatsApp text (en / Roman Urdu / Urdu) | `lib/whatsapp.ts` |
| Database + RLS | `supabase/migrations/001_init.sql` |
| API | `app/api/v1/**` |
| Screens | `app/(app)/today`, `customers`, `bills`, `reports`, `settings`, `app/c/[token]` |

## Honest limits (see spec "cut-line")
- n8n: events are written to `webhook_outbox` (and pushed if `N8N_BASE_URL` is set). The WF-01/02/03 workflow JSON files are not included.
- Rate-limit on the public link is in-memory per server instance (fine for the demo; use Redis/Upstash for production).
- A customer link is shown once (only its hash is stored). Bills can include the live link after you press "Add live link".
- Payments are recorded against an issued bill; paying more than the bill becomes advance credit for next month.
