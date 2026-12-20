import { ApiError, audit, vendorRoute } from '@/lib/api';
import { generateShareToken, hashToken } from '@/lib/security';

/** Creates a new 256-bit link. The raw token is returned ONCE — only its hash is stored. The old link stops working. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return vendorRoute(req, async ({ sb, vendor }) => {
    const token = generateShareToken();
    const expires = new Date(Date.now() + 180 * 86400_000).toISOString();
    const { data, error } = await sb.from('households').update({ share_token_hash: hashToken(token), share_token_expires_at: expires, share_token_revoked: false }).eq('id', id).eq('vendor_id', vendor.id).select('id').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ApiError('NOT_FOUND', 'Household not found', 404);
    await audit(sb, vendor.id, { entity: 'households', entity_id: id, action: 'rotate_share_token' });
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    return { url: `${base.replace(/\/$/, '')}/c/${token}`, expires_at: expires };
  });
}
