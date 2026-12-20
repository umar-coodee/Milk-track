# MilkTrack — Security, Privacy & Threat Model

## 1. Threat Model Summary (STRIDE Applied)
| Threat | Surface | Mitigation |
|---|---|---|
| Cross-vendor data leak | Authenticated API / Supabase client | Mandatory `vendor_id = public.current_vendor_id()` RLS on all 14 tables; never trust `vendor_id` from client body. |
| Customer Link enumeration (`/c/12`) | Public Customer View Link | 256-bit CSPRNG token (`crypto.randomBytes(32).toString('base64url')`); DB stores `SHA-256` hash (`share_token_hash`). Sequential IDs forbidden. |
| Tampered billing totals | Client `POST /api/v1/bills/issue` | Server fetches raw `delivery_logs`, computes exact rate-split totals using `lib/billing.ts`, ignores any client-submitted total. |
| Dispute / Pause spam | Public `/c/[token]` endpoints | Server-side Zod validation, honeypot field, 10 req/min rate limit per token + IP, max 5 open disputes/household, cutoff timestamp verification. |
| Forged n8n webhook calls | `/api/v1/webhooks/*` | HMAC-SHA256 `X-MilkTrack-Signature` header verified with `crypto.timingSafeEqual` + `X-MilkTrack-Timestamp` replay guard (< 5 min). |
| Leaked admin secrets | Browser bundle / GitHub | `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`), `N8N_WEBHOOK_SECRET`, and `N8N_WEBHOOK_URL` strictly server-only; never prefixed with `NEXT_PUBLIC_`. |
| Unintended PII exposure | Public `/c/[token]` | Projection whitelist returns strictly household display name, calendar logs, balance, and vendor payment footer—never `private_note`, other houses, or vendor email. |

## 2. Authentication & Session Hygiene
- **Vendor Auth:** Supabase Auth (`Email + Password`, `Magic Link OTP`, optional `Google OAuth`) using `@supabase/ssr` `HttpOnly`, `Secure`, `SameSite=Lax` cookies.
- **Session Checks:** Every authenticated API route calls `supabase.auth.getUser()` (server-verified JWT, never raw `getSession()` alone for authorization).
- **Customer Portal Token Lifecycle:**
  - Generation: raw token displayed once / placed in `wa.me` share link; only `SHA-256(token)` persists in Postgres.
  - Expiry: default 180 days (`share_token_expires_at`).
  - Revocation: 1-tap `Rotate Share Link` in Household Settings flips old hash immediately (`share_token_revoked = true`) and generates a fresh token.

## 3. Input Validation & OWASP Controls
- **Strict Zod Schemas:** Every route handler validates types, finite numeric bounds (`0 <= qty_delivered <= 100`, `0 <= unit_price <= 100000`), ISO date format (`YYYY-MM-DD`), and phone E.164 normalization (`+923XXXXXXXXX`).
- **SQL Injection:** Parameterized Supabase queries / Postgres RPC only; zero raw string concatenation.
- **XSS Prevention:** React auto-escaping; reject raw HTML inside `note`, `reason`, `display_name`; WhatsApp message built with `encodeURIComponent()`; security headers in `next.config.ts` (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, restrictive `Content-Security-Policy`).
- **CSRF Protection:** Server checks `Origin` header matches app domain on state-changing vendor endpoints; SameSite=Lax cookies.

## 4. Webhook HMAC Signing Contract
```ts
// Outbound (Next.js -> n8n)
const timestamp = Math.floor(Date.now() / 1000).toString();
const payload = JSON.stringify(body);
const sig = crypto
  .createHmac('sha256', process.env.N8N_WEBHOOK_SECRET!)
  .update(`${timestamp}.${payload}`)
  .digest('hex');

// Headers sent:
// X-MilkTrack-Timestamp: <unix_seconds>
// X-MilkTrack-Signature: sha256=<sig>
// X-MilkTrack-Idempotency-Key: <uuid>
```
Verify timestamp drift `Math.abs(now - Number(ts)) <= 300` before comparing signatures via `crypto.timingSafeEqual`.

## 5. Data Privacy & Capstone Demo Safety
- **Minimal PII:** Only `display_name`, `address_label`, and `whatsapp_phone`. Zero CNIC, GPS home coordinates, or bank card numbers.
- **Demo Mode Guard:** `Load Demo Vendor` seeds synthetic placeholder data labeled `is_demo = true`. A nightly optional cleanup or manual `"Reset Demo"` clears expired demo records.
- **Pre-Commit Secrets Hygiene:** `.env.local` in `.gitignore`; commit `.env.example` with empty keys; verify zero keys via GitHub Secret Scanning before capstone submission.

## 6. Security Verification Checklist
- [ ] Run two-vendor RLS curl test (Vendor B gets `403`/`[]` on Vendor A `household_id`).
- [ ] Call `/c/invalid-token-123` → returns `404` generic message without disclosing existence.
- [ ] Attempt `UPDATE` / `DELETE` on `audit_logs` as authenticated vendor → denied by RLS.
- [ ] Inspect built browser JS bundle for `SERVICE_ROLE`, `SECRET_KEY`, or `N8N_WEBHOOK_SECRET` → 0 matches.
- [ ] Test WhatsApp URL with Arabic/Urdu characters + `&`, `#`, `?` → safely encoded.
- [ ] Submit 12 rapid disputes on `/c/[token]` → 11th returns `429 Too Many Requests`.
