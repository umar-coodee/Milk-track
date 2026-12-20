import { ApiError, parse, userRoute, must } from '@/lib/api';
import { vendorCreate } from '@/lib/schemas';

export async function GET(req: Request) {
  return userRoute(req, async ({ sb }) => {
    const { data } = await sb.from('vendors').select('id, business_name, owner_name, whatsapp_phone, payment_details, timezone, is_demo').maybeSingle();
    return { vendor: data ?? null };
  });
}

export async function POST(req: Request) {
  return userRoute(req, async ({ sb, userId }) => {
    const body = await parse(req, vendorCreate);
    const { data: existing } = await sb.from('vendors').select('id').maybeSingle();
    if (existing) throw new ApiError('ALREADY_EXISTS', 'You already finished onboarding', 409);
    const vendor = must(await sb.from('vendors').insert({
      auth_user_id: userId, business_name: body.business_name, owner_name: body.owner_name,
      whatsapp_phone: body.whatsapp_phone, payment_details: body.payment_details ?? null,
    }).select('id, business_name').single());
    return { vendor };
  });
}

export async function PATCH(req: Request) {
  return userRoute(req, async ({ sb }) => {
    const b = await parse(req, vendorCreate.partial().extend({}));
    const patch: Record<string, unknown> = {};
    if (b.business_name) patch.business_name = b.business_name;
    if (b.owner_name) patch.owner_name = b.owner_name;
    if (b.whatsapp_phone) patch.whatsapp_phone = b.whatsapp_phone;
    if (b.payment_details !== undefined) patch.payment_details = b.payment_details;
    const { data: v } = await sb.from('vendors').select('id').maybeSingle();
    if (!v) throw new ApiError('NO_VENDOR', 'Finish onboarding first', 404);
    must(await sb.from('vendors').update(patch).eq('id', v.id).select('id').single());
    return { updated: true };
  });
}
