import crypto from 'node:crypto';

/** 256-bit CSPRNG token shown to the vendor once; only its hash is stored. */
export function generateShareToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}
export function hashToken(token: string): string {
  const pepper = process.env.TOKEN_PEPPER || '';
  return crypto.createHash('sha256').update(pepper + token).digest('hex');
}

export function signWebhook(body: string, secret: string, timestamp = Math.floor(Date.now() / 1000).toString()) {
  const sig = crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return { timestamp, signature: `sha256=${sig}` };
}
export function verifyWebhook(body: string, secret: string, timestamp: string, signature: string, now = Date.now()): boolean {
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = signWebhook(body, secret, timestamp).signature;
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Small in-memory rate limiter (per server instance — good enough for a capstone; use Upstash/Redis for production). */
const hits = new Map<string, number[]>();
export function rateLimit(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return false; }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return true;
}
export function clientIp(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
}
