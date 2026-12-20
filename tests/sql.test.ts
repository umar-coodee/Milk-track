import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Runs the real migration on an in-memory Postgres, with a tiny stand-in for Supabase's auth schema.
let db: PGlite;
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';

async function as(user: string, sql: string) {
  await db.exec(`SET ROLE app_user; SELECT set_config('app.uid','${user}',false);`);
  try { return await db.query(sql); } finally { await db.exec('RESET ROLE;'); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE app_user;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid primary key);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.uid', true),'')::uuid $$;
    INSERT INTO auth.users VALUES ('${A}'), ('${B}');
  `);
  let sql = readFileSync(join(__dirname, '../supabase/migrations/001_init.sql'), 'utf8');
  sql = sql.replace('CREATE EXTENSION IF NOT EXISTS pgcrypto;', '');
  await db.exec(sql);
  await db.exec(`GRANT USAGE ON SCHEMA public, auth TO app_user; GRANT ALL ON ALL TABLES IN SCHEMA public TO app_user; GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user; GRANT EXECUTE ON FUNCTION auth.uid() TO app_user;`);
  // two vendors, each with a household, product, and one delivery
  for (const [u, n] of [[A, 'A'], [B, 'B']]) {
    await db.exec(`
      INSERT INTO vendors (id, auth_user_id, business_name, owner_name, whatsapp_phone) VALUES (gen_random_uuid(), '${u}', 'Vendor ${n}', 'Owner', '+923000000000');
    `);
  }
  await db.exec(`
    INSERT INTO households (vendor_id, display_name, address_label, whatsapp_phone)
      SELECT id, 'H of ' || business_name, '1', '+92300' FROM vendors;
    INSERT INTO products (vendor_id, name, category, unit_label) SELECT id, 'Milk', 'milk', 'L' FROM vendors;
    INSERT INTO product_prices (vendor_id, product_id, unit_price, effective_from) SELECT vendor_id, id, 220, '2026-12-01' FROM products;
    INSERT INTO delivery_logs (vendor_id, household_id, product_id, delivery_date, unit_price_snapshot, qty_delivered, status)
      SELECT h.vendor_id, h.id, p.id, '2026-12-10', 220, 1.5, 'delivered' FROM households h JOIN products p ON p.vendor_id = h.vendor_id;
  `);
});

describe('schema + RLS (real Postgres)', () => {
  it('S-01 vendor B cannot see vendor A rows', async () => {
    const r = await as(B, `SELECT h.display_name FROM households h`);
    expect(r.rows).toEqual([{ display_name: 'H of Vendor B' }]);
    const logs = await as(B, `SELECT count(*)::int AS n FROM delivery_logs`);
    expect(logs.rows[0]).toEqual({ n: 1 });
  });

  it('vendor B cannot write into vendor A tenant', async () => {
    const a = await db.query<{ id: string }>(`SELECT id FROM vendors WHERE business_name='Vendor A'`);
    await expect(as(B, `INSERT INTO routes (vendor_id, name) VALUES ('${a.rows[0].id}', 'hack')`)).rejects.toThrow(/row-level security/);
  });

  it('S-02 duplicate delivery row is rejected by UNIQUE constraint', async () => {
    await expect(db.exec(`
      INSERT INTO delivery_logs (vendor_id, household_id, product_id, delivery_date, unit_price_snapshot, qty_delivered, status)
      SELECT vendor_id, household_id, product_id, delivery_date, unit_price_snapshot, 1, 'delivered' FROM delivery_logs LIMIT 1`)).rejects.toThrow(/unique|duplicate/i);
  });

  it('audit_logs are append-only for vendors', async () => {
    await db.exec(`INSERT INTO audit_logs (vendor_id, actor_type, entity, entity_id, action) SELECT id, 'vendor', 'x', gen_random_uuid(), 'test' FROM vendors WHERE business_name='Vendor A'`);
    const upd = await as(A, `UPDATE audit_logs SET action='hacked' RETURNING id`);
    expect(upd.rows).toHaveLength(0);
    const del = await as(A, `DELETE FROM audit_logs RETURNING id`);
    expect(del.rows).toHaveLength(0);
  });

  it('resolve_unit_price picks the rate effective on that date', async () => {
    await db.exec(`INSERT INTO product_prices (vendor_id, product_id, unit_price, effective_from) SELECT vendor_id, id, 240, '2026-12-15' FROM products WHERE vendor_id = (SELECT id FROM vendors WHERE business_name='Vendor A') AND name='Milk'`);
    const r = await db.query(`SELECT public.resolve_unit_price(h.id, p.id, d::date) AS price, d FROM households h JOIN products p ON p.vendor_id=h.vendor_id, (VALUES ('2026-12-14'),('2026-12-15')) AS t(d) WHERE h.vendor_id = (SELECT id FROM vendors WHERE business_name='Vendor A') ORDER BY d`);
    expect(r.rows.map((x: any) => Number(x.price))).toEqual([220, 240]);
  });

  it('only one live bill per household per month', async () => {
    const ins = `INSERT INTO monthly_bills (vendor_id, household_id, bill_code, billing_month, status, consumption_total, exact_total, rounded_total, snapshot_json)
      SELECT vendor_id, id, 'MT-202612-0001', '2026-12-01', 'issued', 1, 1, 1, '{}' FROM households WHERE vendor_id=(SELECT id FROM vendors WHERE business_name='Vendor A')`;
    await db.exec(ins);
    await expect(db.exec(ins.replace('0001', '0002'))).rejects.toThrow(/unique|duplicate/i);
  });
  it('price history is protected once logs reference it', async () => {
    // Note: PGlite (WASM Postgres) reports a RAISE EXCEPTION as a low-level error, so we only assert that it is rejected.
    await expect(db.exec(`UPDATE product_prices SET unit_price = 1`)).rejects.toThrow();
  });

});
