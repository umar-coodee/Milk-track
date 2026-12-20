'use client';
import { useEffect, useState } from 'react';
import { CalendarOff, Link2, Plus, UserMinus } from 'lucide-react';
import { api, qty } from '@/lib/client';
import { waLink } from '@/lib/whatsapp';
import { Button, Card, Empty, Field, Pill, Sheet, Spinner, inputCls, useToast } from '@/components/ui';

type H = { id: string; name: string; address: string; phone: string; route_name: string | null; has_link: boolean; subs: { product_id: string; qty: number; name: string; unit: string }[]; pauses: { start_date: string; end_date: string; status: string }[] };
type P = { id: string; name: string; unit_label: string; qty_step: number };

export default function Customers() {
  const [list, setList] = useState<H[] | null>(null);
  const [products, setProducts] = useState<P[]>([]);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [pauseFor, setPauseFor] = useState<H | null>(null);
  const [link, setLink] = useState<{ h: H; url: string } | null>(null);
  const { toast, node } = useToast();

  const load = () => Promise.all([api<{ households: H[] }>('/api/v1/households'), api<{ products: P[] }>('/api/v1/products')]).then(([a, b]) => { setList(a.households); setProducts(b.products); }).catch((e) => toast(e.message, 'err'));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  async function rotate(h: H) {
    if (h.has_link && !confirm('This creates a NEW link and the old one stops working. Continue?')) return;
    try { const r = await api<{ url: string }>(`/api/v1/households/${h.id}/rotate-token`, { method: 'POST', json: {} }); sessionStorage.setItem('mt_link_' + h.id, r.url); setLink({ h, url: r.url }); load(); }
    catch (e: any) { toast(e.message, 'err'); }
  }
  async function archive(h: H) {
    if (!confirm(`Archive ${h.name}? History and bills are kept.`)) return;
    try { await api(`/api/v1/households/${h.id}`, { method: 'PATCH', json: { status: 'inactive' } }); toast('Customer archived'); load(); } catch (e: any) { toast(e.message, 'err'); }
  }

  const shown = (list ?? []).filter((h) => `${h.name} ${h.address}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-xl font-bold">Customers</h1>
        <Button onClick={() => setAdding(true)}><Plus size={18} /> Add</Button>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label="Search customers" className={`${inputCls} mb-3`} />
      {!list && <Spinner />}
      {list && !list.length && <Empty title="No customers yet" hint="Add a household with its daily quantity, or load the demo from More." action={<Button onClick={() => setAdding(true)}>Add first customer</Button>} />}
      <ul className="space-y-2">
        {shown.map((h) => (
          <li key={h.id}>
            <Card className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">House {h.address} • {h.name}</div>
                  <div className="text-[13px] text-muted">{h.route_name ?? 'No route'} · {h.phone}</div>
                </div>
                {h.has_link && <Pill kind="brand">Link on</Pill>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[13px]">
                {h.subs.length ? h.subs.map((s) => <span key={s.product_id} className="num rounded-full bg-wait-bg px-2.5 py-1 font-medium">{qty(s.qty)} {s.unit} {s.name}</span>) : <span className="text-muted">No subscriptions</span>}
              </div>
              {h.pauses.map((p, i) => <div key={i} className="num mt-2 text-[13px] text-hold">Vacation {p.start_date} → {p.end_date} {p.status === 'pending_approval' && '(waiting for approval)'}</div>)}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Button variant="outline" className="px-2 text-[13px]" onClick={() => rotate(h)}><Link2 size={16} /> {h.has_link ? 'New link' : 'Get link'}</Button>
                <Button variant="outline" className="px-2 text-[13px]" onClick={() => setPauseFor(h)}><CalendarOff size={16} /> Pause</Button>
                <Button variant="outline" className="px-2 text-[13px]" onClick={() => archive(h)}><UserMinus size={16} /> Archive</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {adding && <AddSheet products={products} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); toast('Customer added'); load(); }} />}
      {pauseFor && <PauseSheet h={pauseFor} onClose={() => setPauseFor(null)} onSaved={() => { setPauseFor(null); toast('Vacation scheduled'); load(); }} />}
      <Sheet open={!!link} onClose={() => setLink(null)} title="Customer link (shown once)">
        {link && <>
          <p className="mb-2 text-sm text-muted">Send this private link to {link.h.name}. It shows only their own calendar and bill. Copy it now — for safety it cannot be shown again.</p>
          <input readOnly value={link.url} onFocus={(e) => e.target.select()} className={`${inputCls} mb-3 text-xs`} aria-label="Link" />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(link.url); toast('Link copied'); }}>Copy</Button>
            <a href={waLink(link.h.phone, `Assalam o Alaikum ${link.h.name}, yahan apna daily milk/water calendar dekhein:\n${link.url}`)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-wa px-4 font-semibold text-white">WhatsApp</a>
          </div>
        </>}
      </Sheet>
      {node}
    </div>
  );
}

function AddSheet({ products, onClose, onSaved }: { products: P[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ display_name: '', address_label: '', whatsapp_phone: '+92', route_name: '', opening_balance: '0' });
  const [sel, setSel] = useState<Record<string, number>>({});
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setErr('');
    try {
      await api('/api/v1/households', { json: {
        display_name: f.display_name, address_label: f.address_label, whatsapp_phone: f.whatsapp_phone, ...(f.route_name ? { route_name: f.route_name } : {}),
        opening_balance: Number(f.opening_balance) || 0, subscriptions: Object.entries(sel).filter(([, v]) => v > 0).map(([product_id, default_qty]) => ({ product_id, default_qty })),
      } });
      onSaved();
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <Sheet open onClose={onClose} title="Add customer" footer={<Button className="w-full" disabled={busy} onClick={save}>Save customer</Button>}>
      <Field label="Name"><input className={inputCls} value={f.display_name} onChange={set('display_name')} /></Field>
      <Field label="House / address"><input className={inputCls} value={f.address_label} onChange={set('address_label')} placeholder="14-B" /></Field>
      <Field label="WhatsApp number"><input className={inputCls} inputMode="tel" value={f.whatsapp_phone} onChange={set('whatsapp_phone')} /></Field>
      <Field label="Route (optional)"><input className={inputCls} value={f.route_name} onChange={set('route_name')} placeholder="Block A" /></Field>
      <Field label="Old balance (Rs, optional)"><input className={inputCls} inputMode="decimal" value={f.opening_balance} onChange={set('opening_balance')} /></Field>
      <p className="mb-1 text-[13px] font-medium text-muted">Daily quantity</p>
      {products.map((p) => (
        <div key={p.id} className="mb-2 flex items-center justify-between rounded-xl border border-line p-2.5">
          <span className="text-sm font-medium">{p.name}</span>
          <input aria-label={`${p.name} quantity`} className="num h-11 w-20 rounded-xl border border-line px-2 text-center" inputMode="decimal" placeholder="0" value={sel[p.id] ?? ''} onChange={(e) => setSel({ ...sel, [p.id]: Number(e.target.value) || 0 })} />
        </div>
      ))}
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}

function PauseSheet({ h, onClose, onSaved }: { h: H; onClose: () => void; onSaved: () => void }) {
  const [start, setStart] = useState(''); const [end, setEnd] = useState(''); const [product, setProduct] = useState(''); const [err, setErr] = useState('');
  async function save() {
    try { await api(`/api/v1/households/${h.id}/pauses`, { json: { start_date: start, end_date: end, ...(product ? { product_id: product } : {}) } }); onSaved(); } catch (e: any) { setErr(e.message); }
  }
  return (
    <Sheet open onClose={onClose} title={`Vacation — ${h.name}`} footer={<Button className="w-full" onClick={save} disabled={!start || !end}>Schedule vacation</Button>}>
      <p className="mb-3 text-sm text-muted">Deliveries and charges pause automatically on these dates.</p>
      <Field label="From"><input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      <Field label="To"><input type="date" className={inputCls} value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></Field>
      <Field label="Which item?"><select className={inputCls} value={product} onChange={(e) => setProduct(e.target.value)}><option value="">All items</option>{h.subs.map((s) => <option key={s.product_id} value={s.product_id}>{s.name} only</option>)}</select></Field>
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}
