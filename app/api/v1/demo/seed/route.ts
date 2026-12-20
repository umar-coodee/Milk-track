import { vendorRoute } from '@/lib/api';
import { seedDemo } from '@/lib/seed';

/** Idempotent: calling it twice never duplicates data. */
export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => seedDemo(sb, vendor));
}
