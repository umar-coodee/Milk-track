# MilkTrack — Deployment, Environment & Runbook Guide

## 1. End-to-End Tool Pipeline
```text
Google Stitch (UI Mockups & Tokens)
        ↓
Google AI Studio (Quick Interactive Prototypes)
        ↓
Antigravity / Cursor / OpenCode (Full Next.js + Supabase Build)
        ↓
GitHub (main branch + PR checks)
        ↓
Vercel (Production Hosting + Env Vars + HTTPS)  ↔  Supabase (Postgres + Auth + RLS)
                                                ↘  n8n (Optional Self-Hosted / Cloud Webhooks)
```

## 2. Repository Structure
```text
milktrack/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (app)/onboarding/page.tsx
│   ├── (app)/today/page.tsx
│   ├── (app)/customers/page.tsx
│   ├── (app)/bills/page.tsx
│   ├── (app)/bills/[id]/page.tsx
│   ├── (app)/reports/page.tsx
│   ├── (app)/settings/page.tsx
│   ├── c/[token]/page.tsx              # Public no-login Customer View Link
│   └── api/v1/                         # Route Handlers (auth + public token + webhooks)
├── components/                         # RunSheetRow, ExtraBottomSheet, ReceiptCard, CalendarGrid
├── lib/
│   ├── supabase/{client,server,admin}.ts
│   ├── billing.ts                      # Pure deterministic rate-split engine
│   ├── whatsapp.ts                     # en / ur_latn / ur wa.me builder
│   ├── schemas.ts                      # Shared Zod validation
│   ├── security.ts                     # CSPRNG token hash + HMAC signer + rate limit
│   └── offline-queue.ts                # localStorage retry queue
├── docs/                               # These 10 specification files
├── supabase/migrations/001_init.sql
├── tests/billing.test.ts
└── .env.example
```

## 3. Environment Variables Matrix (`.env.example`)
> **Supabase API Key Update (2026):** Newly created Supabase projects default to **publishable** (`sb_publishable_...`) and **secret** (`sb_secret_...`) keys (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY`). Legacy projects still list `anon` / `service_role`. Match the key names displayed under **Settings → API Keys** in your Supabase project.

| Variable | Scope | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Client + Server | Yes | e.g., `https://milktrack.vercel.app` (used in WhatsApp `/c/[token]` URLs) |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`)* | Client + Server | Yes | Public client key (protected by RLS) |
| `SUPABASE_SECRET_KEY` *(or legacy `SUPABASE_SERVICE_ROLE_KEY`)* | **Server Only** | Yes | Used strictly inside `/api/v1/public/[token]*` & `/demo/seed` |
| `TOKEN_PEPPER` | **Server Only** | Yes | Random 32-byte string mixed when hashing `share_token_hash` |
| `N8N_BASE_URL` | **Server Only** | Optional | Base webhook URL; blank skips live HTTP push gracefully |
| `N8N_WEBHOOK_SECRET` | **Server Only** | Optional | HMAC-SHA256 signing secret (`X-MilkTrack-Signature`) |

> Never commit `.env.local` and never add `NEXT_PUBLIC_` to `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TOKEN_PEPPER`, or `N8N_WEBHOOK_SECRET`.

## 4. Step-by-Step Deployment Checklist

### Step A — Supabase Setup
1. Create project `milktrack-prod` in region nearest Pakistan (e.g., `ap-south-1` Mumbai or `me-central-1` UAE).
2. Open SQL Editor → paste and execute `supabase/migrations/001_init.sql` from `database.md`.
3. Under **Authentication → Providers**: enable Email/Password + Magic Link (+ Google OAuth if callback URL configured).
4. Under **Authentication → URL Configuration**: set Site URL to `https://milktrack.vercel.app` and add `http://localhost:3000/**` + `https://*.vercel.app/**` to Redirect URLs.

### Step B — Vercel Setup
1. Import GitHub repo `milktrack` into Vercel (Framework Preset: **Next.js**).
2. Add all required env vars from Section 3 for **Production** and **Preview**.
3. Verify build settings:
   - Install Command: `npm ci`
   - Build Command: `npm run build`
   - Test check before push: `npm run test && npm run typecheck && npm run lint`
4. Click **Deploy** and note live URL (e.g., `https://milktrack.vercel.app`).

### Step C — Optional n8n Webhook Setup
1. Import `WF-01`, `WF-02`, `WF-03` JSON workflows into n8n Cloud or Docker instance.
2. Add header-verification Function node checking `X-MilkTrack-Signature` + 5-min timestamp drift.
3. Copy webhook URLs into Vercel `N8N_BASE_URL` and redeploy.

## 5. Post-Deploy Smoke Test (2 Minutes)
1. Open live URL on incognito mobile viewport → click **Load Demo Vendor**.
2. Toggle 1 delivery tap → refresh page → confirm persisted in Supabase.
3. Issue bill for `House 14-B` → confirm `MT-202612-0042` = `PKR 11,170`.
4. Open `/c/[token]` link from WhatsApp preview → submit test dispute → verify Vendor receives it.
5. Check Vercel Runtime Logs for zero `500` errors.

## 6. Rollback & Contingency Plan
- **Bad Vercel Deploy:** Vercel Dashboard → **Deployments** → click previous green build → **Instant Rollback**.
- **Broken DB Migration:** Never run destructive `DROP TABLE` on prod; keep additive migrations (`002_*.sql`, `003_*.sql`).
- **Hall Wi-Fi Failure During Demo:** Keep local `localhost:3000` dev backup + recorded 3-min MP4 demo video ready offline.
