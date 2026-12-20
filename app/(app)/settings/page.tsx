'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, money, qty, todayKarachi } from '@/lib/client';
import { createClient } from '@/lib/supabase/client';
import { Button, Card, Field, Pill, Sheet, Spinner, inputCls, useToast } from '@/components/ui';

export default function Settings() {
  const [products, setProducts] = useState<any[] | null>(null);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [pauses, setPauses] = useState<any[]>([]);
  const [vendor, setVendor] = useState<any>(null);
  const [priceFor, setPriceFor] = useState<any>(null);
  const [resolve, setResolve] = useState<any>(null);
  const [newProd, setNewProd] = useState(false);
  const [pd, setPd] = useState('');
  const { toast, node } = useToast();

  const load = useCallback(() => {
    api<any>('/api/v1/products').then((d) => setProducts(d.products)).catch((e) => toast(e.message, 'err'));
    api<any>('/api/v1/disputes').then((d) => setDisputes(d.disputes)).catch(() => {});
    api<any>('/api/v1/pauses').then((d) => setPauses(d.pauses)).catch(() => {});
    api<any>('/api/v1/vendor').then((d) => { setVendor(d.vendor); setPd(d.vendor?.payment_details ?? ''); }).catch(() => {});
  }, []); // eslint-disable-line
  useEffect(() => { load(); }, [load]);

  async function pauseAct(id: string, status: string) { try { await api(`/api/v1/pauses/${id}`, { method: 'PATCH', json: { status } }); toast('Updated'); load(); } catch (e: any) { toast(e.message, 'err'); } }
  async function savePd() { try { await api('/api/v1/vendor', { method: 'PATCH', json: { payment_details: pd } }); toast('Saved'); } catch (e: any) { toast(e.message, 'err'); } }
  async function demo() { try { const r: any = await api('/api/v1/demo/seed', { method: 'POST', json: {} }); toast(r.already_seeded ? 'Demo data already loaded' : 'Demo vendor loaded'); load(); } catch (e: any) { toast(e.message, 'err'); } }
  async function signOut() { await createClient().auth.signOut(); window.location.href = '/login'; }

  const openD = disputes.filter((d) => d.status === 'open');
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-xl font-bold">More</h1>

      <section>
        <h2 className="mb-2 font-semibold">Requests from customers</h2>
        {!pauses.length && !openD.length && <Card className="p-4 text-sm text-muted">Nothing waiting. Customer vacation requests and reported issues appear here.</Card>}
        <div className="space-y-2">
          {pauses.map((p) => (
            <Card key={p.id} className="p-3">
              <div className="font-semibold">Vacation — House {p.households?.address_label} • {p.households?.display_name}</div>
              <div className="num text-sm text-muted">{p.start_date} → {p.end_date} · {p.products?.name ?? 'All items'} · after cutoff</div>
              <div className="mt-2 grid grid-cols-2 gap-2"><Button onClick={() => pauseAct(p.id, 'approved')}>Approve</Button><Button variant="outline" onClick={() => pauseAct(p.id, 'rejected')}>Reject</Button></div>
            </Card>
          ))}
          {openD.map((d) => (
            <Card key={d.id} className="p-3">
              <div className="flex items-center justify-between"><div className="font-semibold">House {d.households?.address_label} • {d.households?.display_name}</div><Pill kind="open" /></div>
              <div className="text-sm text-muted">{d.reason.replace('_', ' ')} · <span className="num">{d.delivery_logs?.delivery_date}</span> · {d.delivery_logs?.products?.name} {qty(d.delivery_logs?.qty_delivered ?? 0)} {d.delivery_logs?.products?.unit_label}</div>
              {d.customer_note && <div className="mt-1 text-sm">“{d.customer_note}”</div>}
              <Button variant="outline" className="mt-2 w-full" onClick={() => setResolve(d)}>Resolve</Button>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Products &amp; rates</h2><Button variant="ghost" onClick={() => setNewProd(true)}>+ Product</Button></div>
        {!products && <Spinner />}
        <div className="space-y-2">
          {products?.map((p) => (
            <Card key={p.id} className="p-3">
              <div className="flex items-center justify-between"><div className="font-semibold">{p.name}</div>{p.is_returnable && <Pill kind="brand">Returnable</Pill>}</div>
              <div className="num text-lg font-bold">{money(p.current_price)} <span className="text-sm font-medium text-muted">/ {p.unit_label}{p.current_from ? ` since ${p.current_from}` : ''}</span></div>
              {p.history.filter((h: any) => h.effective_from !== p.current_from).slice(0, 3).map((h: any) => (
                <div key={h.id} className="num text-xs text-muted">{h.effective_from > todayKarachi() ? 'Upcoming' : 'Earlier'}: {money(h.unit_price)} from {h.effective_from}</div>
              ))}
              <Button className="mt-2 w-full" onClick={() => setPriceFor(p)}>Schedule Price Change</Button>
            </Card>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Old days always keep the old rate. A new price only applies from its start date.</p>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Bill footer</h2>
        <Card className="p-4">
          <Field label="Payment details shown on every bill"><input className={inputCls} value={pd} onChange={(e) => setPd(e.target.value)} /></Field>
          <Button variant="outline" onClick={savePd}>Save</Button>
        </Card>
      </section>

      <section className="space-y-2">
        <Button variant="outline" className="w-full" onClick={demo}>Load Demo Vendor</Button>
        <Button variant="outline" className="w-full" onClick={signOut}>Sign out {vendor?.business_name ? `(${vendor.business_name})` : ''}</Button>
      </section>

      {priceFor && <PriceSheet p={priceFor} onClose={() => setPriceFor(null)} onSaved={() => { setPriceFor(null); toast('Price scheduled'); load(); }} />}
      {newProd && <ProductSheet onClose={() => setNewProd(false)} onSaved={() => { setNewProd(false); toast('Product added'); load(); }} />}
      {resolve && <ResolveSheet d={resolve} onClose={() => setResolve(null)} onSaved={() => { setResolve(null); toast('Dispute resolved'); load(); }} />}
      {node}
    </div>
  );
}

function PriceSheet({ p, onClose, onSaved }: { p: any; onClose: () => void; onSaved: () => void }) {
  const [price, setPrice] = useState(''); const [from, setFrom] = useState(todayKarachi()); const [err, setErr] = useState('');
  async function save() { try { await api(`/api/v1/products/${p.id}/prices`, { json: { unit_price: Number(price), effective_from: from } }); onSaved(); } catch (e: any) { setErr(e.message); } }
  return (
    <Sheet open onClose={onClose} title={`New rate — ${p.name}`} footer={<Button className="w-full" onClick={save} disabled={!price}>Save price</Button>}>
      <Field label="New rate (Rs)"><input className={inputCls} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
      <Field label="Effective from"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
      <div className="rounded-xl bg-extra-bg p-3 text-sm text-extra">Days before {from} stay at {money(p.current_price)} automatically.</div>
      {err && <p role="alert" className="mt-2 text-sm text-no">{err}</p>}
    </Sheet>
  );
}

function ProductSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: '', unit_label: 'pack', qty_step: '1', price: '', category: 'other', cadence: 'on_demand', returnable: false });
  const [err, setErr] = useState('');
  async function save() {
    try { await api('/api/v1/products', { json: { name: f.name, category: f.category, unit_label: f.unit_label, qty_step: Number(f.qty_step), cadence: f.cadence, is_returnable: f.returnable, unit_price: Number(f.price), effective_from: '2026-01-01' } }); onSaved(); }
    catch (e: any) { setErr(e.message); }
  }
  return (
    <Sheet open onClose={onClose} title="Add custom product" footer={<Button className="w-full" onClick={save} disabled={!f.name || !f.price}>Save product</Button>}>
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Yogurt" /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Unit"><input className={inputCls} value={f.unit_label} onChange={(e) => setF({ ...f, unit_label: e.target.value })} /></Field>
        <Field label="Step"><input className={inputCls} inputMode="decimal" value={f.qty_step} onChange={(e) => setF({ ...f, qty_step: e.target.value })} /></Field>
      </div>
      <Field label="Price per unit (Rs)"><input className={inputCls} inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
      <Field label="Schedule"><select className={inputCls} value={f.cadence} onChange={(e) => setF({ ...f, cadence: e.target.value })}><option value="on_demand">On demand</option><option value="daily">Daily</option><option value="twice_daily">Twice daily</option><option value="alternate_days">Alternate days</option></select></Field>
      <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={f.returnable} onChange={(e) => setF({ ...f, returnable: e.target.checked })} className="h-5 w-5" /> Returnable (track empties)</label>
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}

function ResolveSheet({ d, onClose, onSaved }: { d: any; onClose: () => void; onSaved: () => void }) {
  const [qtyV, setQtyV] = useState(String(d.delivery_logs?.qty_delivered ?? 0)); const [note, setNote] = useState(''); const [err, setErr] = useState('');
  async function go(status: 'approved_adjusted' | 'rejected') {
    try { await api(`/api/v1/disputes/${d.id}/resolve`, { method: 'PATCH', json: { status, resolution_note: note || undefined, ...(status === 'approved_adjusted' ? { new_qty: Number(qtyV) } : {}) } }); onSaved(); }
    catch (e: any) { setErr(e.message); }
  }
  return (
    <Sheet open onClose={onClose} title="Resolve issue" footer={<div className="grid grid-cols-2 gap-2"><Button onClick={() => go('approved_adjusted')}>Approve &amp; adjust</Button><Button variant="outline" onClick={() => go('rejected')}>Reject</Button></div>}>
      <p className="mb-3 text-sm text-muted">{d.households?.display_name} says: {d.reason.replace('_', ' ')}. {d.customer_note}</p>
      <Field label="Correct quantity (if approving)"><input className={inputCls} inputMode="decimal" value={qtyV} onChange={(e) => setQtyV(e.target.value)} /></Field>
      <Field label="Note to keep in the audit log"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}
