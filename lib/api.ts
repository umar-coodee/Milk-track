import { NextResponse } from 'next/server';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from './supabase/server';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status = 400, public details?: unknown) { super(message); }
}

export const ok = (data: unknown, status = 200) =>
  NextResponse.json({ ok: true, data, meta: { timestamp: new Date().toISOString() } }, { status });
export const fail = (code: string, message: string, status = 400, details?: unknown) =>
  NextResponse.json({ ok: false, error: { code, message, details } }, { status });

export type Vendor = {
  id: string; auth_user_id: string; business_name: string; owner_name: string; whatsapp_phone: string; currency: string;
  timezone: string; morning_cutoff: string; evening_cutoff: string; payment_details: string | null; default_bill_lang: string; is_demo: boolean;
};
export type Ctx = { sb: SupabaseClient; vendor: Vendor; req: Request };

function checkOrigin(req: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (origin && host && new URL(origin).host !== host) throw new ApiError('BAD_ORIGIN', 'Cross-site request blocked', 403);
}

export function toResponse(e: unknown) {
  if (e instanceof ApiError) return fail(e.code, e.message, e.status, e.details);
  if (e instanceof ZodError) return fail('VALIDATION', e.issues[0]?.message ?? 'Invalid input', 400, e.issues);
  console.error(e);
  return fail('SERVER_ERROR', 'Something went wrong', 500);
}

export async function parse<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try { body = await req.json(); } catch { throw new ApiError('VALIDATION', 'Invalid JSON body'); }
  return schema.parse(body);
}
export function parseQuery<S extends ZodTypeAny>(req: Request, schema: S): z.infer<S> {
  return schema.parse(Object.fromEntries(new URL(req.url).searchParams));
}

/** Wraps a vendor-only route: verifies login (server-checked JWT), loads the vendor row, returns the {ok,data,error} envelope. */
export async function vendorRoute(req: Request, fn: (ctx: Ctx) => Promise<unknown>) {
  try {
    checkOrigin(req);
    const sb = await createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new ApiError('UNAUTHENTICATED', 'Please sign in', 401);
    const { data: vendor, error } = await sb.from('vendors').select('*').maybeSingle();
    if (error) throw error;
    if (!vendor) throw new ApiError('NO_VENDOR', 'Finish onboarding first', 404);
    return ok(await fn({ sb, vendor: vendor as Vendor, req }));
  } catch (e) { return toResponse(e); }
}

/** For routes that only need a logged-in user (onboarding). */
export async function userRoute(req: Request, fn: (ctx: { sb: SupabaseClient; userId: string; req: Request }) => Promise<unknown>) {
  try {
    checkOrigin(req);
    const sb = await createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new ApiError('UNAUTHENTICATED', 'Please sign in', 401);
    return ok(await fn({ sb, userId: user.id, req }));
  } catch (e) { return toResponse(e); }
}

export const must = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (r.error) throw new Error(r.error.message);
  if (r.data == null) throw new Error('Not found');
  return r.data as NonNullable<T>;
};

export async function audit(sb: SupabaseClient, vendorId: string, a: {
  actor_type?: 'vendor' | 'customer' | 'system'; actor_ref?: string; entity: string; entity_id: string; action: string; before?: unknown; after?: unknown; reason?: string;
}) {
  await sb.from('audit_logs').insert({
    vendor_id: vendorId, actor_type: a.actor_type ?? 'vendor', actor_ref: a.actor_ref ?? null, entity: a.entity, entity_id: a.entity_id,
    action: a.action, before_json: a.before ?? null, after_json: a.after ?? null, reason: a.reason ?? null,
  });
}
