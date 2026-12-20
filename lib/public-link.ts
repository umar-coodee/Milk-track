import { ApiError } from './api';
import { createAdminClient } from './supabase/admin';
import { hashToken, rateLimit, clientIp } from './security';

/** Resolves a customer link to its household + vendor using the server-only key. Returns generic 404 for anything wrong. */
export async function resolveToken(req: Request, token: string, limitPerMin: number) {
  if (!rateLimit(`${clientIp(req)}|${token.slice(0, 12)}|${req.method}`, limitPerMin)) throw new ApiError('RATE_LIMITED', 'Too many requests. Please wait a minute.', 429);
  if (token.length < 20 || token.length > 100) throw new ApiError('NOT_FOUND', 'This link is not valid.', 404);
  const admin = createAdminClient();
  const { data: h, error: hErr } = await admin.from('households').select('id, vendor_id, display_name, address_label, share_token_expires_at, share_token_revoked, status').eq('share_token_hash', hashToken(token)).maybeSingle();
  if (hErr) console.error('PUBLIC LINK DB ERROR:', hErr.message);
  if (!h || h.share_token_revoked || h.status !== 'active' || (h.share_token_expires_at && new Date(h.share_token_expires_at) < new Date())) {
    throw new ApiError('NOT_FOUND', 'This link is not valid.', 404);
  }
  const { data: vendor } = await admin.from('vendors').select('id, business_name, payment_details, timezone, morning_cutoff, evening_cutoff').eq('id', h.vendor_id).single();
  if (!vendor) throw new ApiError('NOT_FOUND', 'This link is not valid.', 404);
  return { admin, household: h, vendor };
}
