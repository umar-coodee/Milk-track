# MilkTrack — 4-Day Capstone Execution Plan (Team of 5 Students)

## 1. Team Role Assignments
| Role | Primary Ownership | Tools |
|---|---|---|
| **Member 1 — Tech Lead & Architect** | Repo setup, `lib/billing.ts`, Vitest unit tests, API contracts, PR reviews, final merge control | Antigravity / Cursor, GitHub, Vercel |
| **Member 2 — UI/UX & Stitch Lead** | Google Stitch screens, Tailwind design tokens, mobile components, Receipt Card (`@media print` + PNG), Urdu RTL typography | Google Stitch, Figma/CSS, Tailwind |
| **Member 3 — Frontend Flow Engineer** | `/today` 1-tap Run Sheet, `+ Extra` bottom sheet, offline `localStorage` queue, `/customers`, `/c/[token]` calendar | Google AI Studio prototype → Next.js |
| **Member 4 — Backend & Database Engineer** | Supabase project, SQL DDL + RLS + indexes, `POST /api/v1/demo/seed`, CSPRNG share token hashing, `audit_logs` | Supabase SQL Editor, Next.js API |
| **Member 5 — Automation, QA & Demo Lead** | WhatsApp templates (`en`/`ur_latn`/`ur`), optional n8n workflows (`WF-01/02/03`), QA matrix execution, pitch deck & 3-min demo video | n8n, Playwright/Manual QA, Vercel Preview |

> **Git Rule:** `main` stays deployable at all times. Feature branches: `feat/<role>-<scope>`. PR reviews take max 15 minutes; no direct pushes to `main` after Day 2.

---

## 2. Day-by-Day Schedule

### Day 1 — Foundation, Stitch Designs & Schema Lock
- **09:00–11:00 (All):** Finalize `MilkTrack` repo, initialize Next.js (App Router, TS, Tailwind), connect GitHub → Vercel staging deploy.
- **11:00–14:00:**
  - *Member 2:* Generate Screens 1–8 in **Google Stitch** from `product-design.md`; export Tailwind color/font tokens.
  - *Member 4:* Run `database.md` migrations + RLS + view + indexes in Supabase. Verify two-vendor isolation.
  - *Member 3:* Prototype `/today` interactive register layout in **Google AI Studio** for rapid UX validation.
  - *Member 1:* Implement Zod schemas (`lib/schemas.ts`), API envelope helper, auth middleware (`@supabase/ssr`), and `lib/billing.ts`.
  - *Member 5:* Write `vitest` suite covering golden tests `U-01` through `U-08` (`House 14-B = PKR 11,170`).
- **17:00 Checkpoint:** Empty Next.js shell deployed on Vercel + Supabase schema green + `lib/billing.ts` passing all 8 unit tests.

### Day 2 — Core Daily Register, Pricing & Demo Seed
- **09:00–13:00:**
  - *Member 4:* Build `/api/v1/demo/seed`, `/api/v1/run-sheet`, `/api/v1/delivery-logs/upsert`, `/api/v1/delivery-logs/bulk-mark`, `/api/v1/products/[id]/prices`.
  - *Member 3:* Wire `/login`, 3-step `/onboarding` (+ `Load Demo Vendor`), and full 1-tap `/today` screen with optimistic UI + offline queue.
  - *Member 2:* Build `+ Extra` bottom sheet, route filter chips, mobile bottom nav, and empty states.
  - *Member 5:* Build WhatsApp formatter (`lib/whatsapp.ts`) for `en`, `ur_latn`, `ur` + draft n8n `WF-03` webhook JSON.
- **14:00–18:00:** Complete `/customers` + product price history screen + `pause_rules` form.
- **19:00 Checkpoint:** Real end-to-end daily logging works on a physical mobile phone against live Supabase DB.

### Day 3 — Billing Engine, Customer Portal & WhatsApp Receipts
- **09:00–13:00:**
  - *Member 1 & 4:* Build `/api/v1/bills/preview`, `/api/v1/bills/issue`, `/api/v1/bills/[id]/adjustments`, `/api/v1/payments`, `/api/v1/households/[id]/rotate-token`, and public token endpoints (`/api/v1/public/[token]*`).
  - *Member 2 & 3:* Build `/bills` dashboard (with pending-day banner), `/bills/[id]` printable + PNG receipt (`html-to-image` + QR), and no-login `/c/[token]` calendar + dispute modal.
  - *Member 5:* Build `/reports` KPI deck + wire optional n8n workflows (`WF-01`, `WF-02`, `WF-03`) against HMAC test receiver.
- **17:00 Feature Freeze:** Zero new features after Day 3 evening.
- **19:00 Checkpoint:** Full loop works live on Vercel: *Demo Seed → Daily Tap → Mid-Month Price Hike → Issue Bill → WhatsApp Share → Customer Dispute → Vendor Resolve*.

### Day 4 — Hardening, Security QA, Polish & Pitch
- **09:00–12:00:** Run entire `qa-tests.md` checklist (`S-01`–`S-08` security tests + mobile `360px`/`390px` layout audit + Urdu Nastaliq visual check). Fix P0/P1 bugs only.
- **12:00–14:00:** Production deploy on Vercel with finalized env vars; rotate test keys; verify `audit_logs` & `outbox` logs; test on 2 real phones (Android Chrome + iOS Safari).
- **14:00–16:00:** Record 3-min backup demo video (in case hall Wi-Fi drops), polish slide deck (Problem → Architecture → Live Math → Security → Monetization), run 2 timed rehearsals.

## 3. Emergency Cut-Line Rules (If Behind Schedule)
1. **Cut First:** n8n external hosting (keep `webhook_outbox` + JSON templates exported + `wa.me` share 100% live).
2. **Cut Second:** PNG export button (keep crisp `@media print` Save-as-PDF + `wa.me` text bill).
3. **Cut Third:** Drag-to-reorder routes (keep simple numeric `stop_order` field).
4. **NEVER Cut:** 1-tap `/today` register, mid-month price-split billing math, WhatsApp share (`en`/`ur_latn`/`ur`), `/c/[token]` view + dispute, and RLS isolation.
