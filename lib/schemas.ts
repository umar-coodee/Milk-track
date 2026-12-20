import { z } from 'zod';

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const monthStr = z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM');
const text = (max = 200) => z.string().trim().max(max).refine((s) => !/[<>]/.test(s), 'HTML is not allowed');
export const phone = z.string().trim().regex(/^\+?\d[\d\s-]{8,16}$/, 'Enter a valid WhatsApp number');
const uuid = z.string().uuid();

export const shiftSchema = z.enum(['morning', 'evening']);

export const vendorCreate = z.object({
  business_name: text(100).pipe(z.string().min(2)),
  owner_name: text(100).pipe(z.string().min(2)),
  whatsapp_phone: phone,
  payment_details: text(300).optional(),
});

export const upsertLog = z.object({
  household_id: uuid,
  product_id: uuid,
  delivery_date: dateStr,
  shift: shiftSchema,
  status: z.enum(['delivered', 'adjusted_extra', 'skipped_vendor', 'skipped_customer', 'paused_vacation', 'pending']),
  qty_delivered: z.number().min(0).max(100).optional(),
  empties_returned: z.number().int().min(0).max(100).optional(),
  is_one_off: z.boolean().optional(),
  note: text(200).optional(),
});

export const bulkMark = z.object({
  date: dateStr,
  shift: shiftSchema,
  status: z.enum(['delivered', 'skipped_vendor']).default('delivered'),
  household_ids: z.array(uuid).max(500).optional(),
});

export const productCreate = z.object({
  name: text(80).pipe(z.string().min(2)),
  category: z.enum(['milk', 'water', 'newspaper', 'other']),
  unit_label: text(20).pipe(z.string().min(1)),
  qty_step: z.number().positive().max(100),
  cadence: z.enum(['daily', 'twice_daily', 'alternate_days', 'on_demand']),
  is_returnable: z.boolean().default(false),
  unit_price: z.number().min(0).max(100000),
  effective_from: dateStr,
});

export const priceCreate = z.object({ unit_price: z.number().min(0).max(100000), effective_from: dateStr });

export const householdCreate = z.object({
  display_name: text(80).pipe(z.string().min(2)),
  address_label: text(80).pipe(z.string().min(1)),
  whatsapp_phone: phone,
  route_name: text(60).optional(),
  opening_balance: z.number().min(-1_000_000).max(1_000_000).default(0),
  subscriptions: z.array(z.object({
    product_id: uuid,
    default_qty: z.number().min(0).max(100),
    shift: z.enum(['morning', 'evening']).default('morning'),
    opening_bottle_balance: z.number().int().min(0).max(1000).default(0),
    custom_unit_price: z.number().min(0).max(100000).optional(),
  })).max(20),
});

export const pauseCreate = z.object({
  start_date: dateStr,
  end_date: dateStr,
  product_id: uuid.optional(),
  reason: text(200).optional(),
}).refine((v) => v.end_date >= v.start_date, 'End date must be after start date');

export const billIssue = z.object({ household_id: uuid, month: monthStr });
export const adjustmentCreate = z.object({
  household_id: uuid,
  billing_month: monthStr,
  type: z.enum(['credit', 'surcharge', 'discount', 'opening_balance', 'bottle_deposit']),
  amount: z.number().min(-1_000_000).max(1_000_000),
  reason: text(200).pipe(z.string().min(2)),
});
export const paymentCreate = z.object({
  bill_id: uuid,
  amount: z.number().positive().max(10_000_000),
  method: z.enum(['cash', 'jazzcash', 'easypaisa', 'bank_raast', 'other']).default('cash'),
  reference_no: text(60).optional(),
  paid_at: dateStr.optional(),
  note: text(200).optional(),
});
export const disputeCreate = z.object({
  delivery_log_id: uuid,
  reason: z.enum(['wrong_qty', 'not_delivered', 'wrong_price', 'missing_return']),
  note: text(300).optional(),
  website: z.string().max(0).optional(), // honeypot: real users leave it empty
});
export const publicPause = z.object({
  start_date: dateStr,
  end_date: dateStr,
  product_id: uuid.optional(),
  reason: text(200).optional(),
  website: z.string().max(0).optional(),
}).refine((v) => v.end_date >= v.start_date, 'End date must be after start date');
export const disputeResolve = z.object({
  status: z.enum(['approved_adjusted', 'rejected']),
  resolution_note: text(300).optional(),
  new_qty: z.number().min(0).max(100).optional(),
});
