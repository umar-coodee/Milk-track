'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { api, ApiClientError, money, qty, saveLog, todayKarachi } from '@/lib/client';
import { addDays, prettyDate } from '@/lib/dates';
import { Button, Card, Empty, Pill, Sheet, Spinner, Stepper, useToast } from '@/components/ui';

type Item = { log_id: string; product_id: string; product_name: string; unit_label: string; qty_step: number; is_returnable: boolean; status: string; qty_ordered: number; qty_delivered: number; unit_price: number; empties_returned: number; is_one_off: boolean };
type Stop = { household_id: string; name: string; address: string; route_name: string; route_id: string | null; disputed: boolean; items: Item[]; subs: { product_id: string; default_qty: number; name: string }[] };
type Sheet = { stops: Stop[]; kpi: { total: number; logged: number; pending: number; skipped: number; disputed: number } };
type Product = { id: string; name: string; unit_label: string; qty_step: number; is_returnable: boolean };

const stopState = (s: Stop) => {
  if (!s.items.length) return 'none';
  if (s.items.some((i) => i.status === 'pending')) return 'pending';
  if (s.items.every((i) => i.status.startsWith('skipped'))) return 'skipped';
  if (s.items.every((i) => i.status === 'paused_vacation')) return 'paused';
  return 'done';
};

export default function Today() {
  const [date, setDate] = useState(todayKarachi());
  const [shift, setShift] = useState<'morning' | 'evening'>('morning');
  const [data, setData] = useState<Sheet | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'skipped' | 'disputed'>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Stop | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const { toast, node } = useToast();

  const load = useCallback(async () => {
    try { setErr(''); setData(await api<Sheet>(`/api/v1/run-sheet?date=${date}&shift=${shift}`)); }
    catch (e: any) { setErr(e.message); }
  }, [date, shift]);
  useEffect(() => { setData(null); load(); }, [load]);

  // optimistic update of one stop, then persist every row (idempotent upserts)
  async function mark(stop: Stop, status: 'delivered' | 'skipped_vendor' | 'pending') {
    const before = data;
    setData((d) => d && ({ ...d, stops: d.stops.map((s) => s.household_id !== stop.household_id ? s : { ...s, items: s.items.map((i) => ({ ...i, status, qty_delivered: status === 'delivered' ? i.qty_ordered : 0 })) }) }));
    try {
      let queued = false;
      for (const i of stop.items) {
        const r = await saveLog({ household_id: stop.household_id, product_id: i.product_id, delivery_date: date, shift, status, ...(status === 'delivered' ? { qty_delivered: i.qty_ordered } : {}) });
        queued = queued || r.queued;
      }
      if (queued) toast('Saved offline — will sync when back online');
      else load();
    } catch (e: any) { setData(before); toast(e.message, 'err'); }
  }

  async function markRemaining() {
    if (!data?.kpi.pending) return;
    if (!confirm(`Mark ${data.kpi.pending} remaining stop(s) as delivered?`)) return;
    try { const r = await api<{ updated: number }>('/api/v1/delivery-logs/bulk-mark', { json: { date, shift, status: 'delivered' } }); toast(`${r.updated} rows marked delivered`); load(); }
    catch (e: any) { toast(e.message, 'err'); }
  }

  const stops = useMemo(() => (data?.stops ?? []).filter((s) => {
    if (q && !`${s.name} ${s.address}`.toLowerCase().includes(q.toLowerCase())) return false;
    const st = stopState(s);
    if (filter === 'pending') return st === 'pending';
    if (filter === 'skipped') return st === 'skipped' || s.items.some((i) => i.status.startsWith('skipped'));
    if (filter === 'disputed') return s.disputed;
    return true;
  }), [data, filter, q]);

  const groups = useMemo(() => {
    const m = new Map<string, Stop[]>();
    stops.forEach((s) => m.set(s.route_name, [...(m.get(s.route_name) ?? []), s]));
    return [...m.entries()];
  }, [stops]);

  const k = data?.kpi;
  const pct = k && k.total ? Math.round((k.logged / k.total) * 100) : 0;

  return (
    <div>
      <header className="sticky top-0 z-30 border-b border-line bg-white px-4 pb-3 pt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button aria-label="Previous day" onClick={() => setDate(addDays(date, -1))} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg"><ChevronLeft /></button>
            <div className="min-w-[150px] text-center">
              <div className="text-lg font-bold leading-tight">{prettyDate(date, { weekday: 'long' })}</div>
              <div className="text-xs text-muted">{prettyDate(date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
            </div>
            <button aria-label="Next day" onClick={() => setDate(addDays(date, 1))} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg"><ChevronRight /></button>
          </div>
          <Pill kind="paid">Synced</Pill>
        </div>
        <div className="mt-2 grid grid-cols-2 rounded-xl bg-wait-bg p-1" role="tablist" aria-label="Shift">
          {(['morning', 'evening'] as const).map((s) => (
            <button key={s} role="tab" aria-selected={shift === s} onClick={() => setShift(s)} className={`min-h-[40px] rounded-lg text-sm font-semibold capitalize ${shift === s ? 'bg-brand-soft text-brand shadow-sm' : 'text-muted'}`}>{s}</button>
          ))}
        </div>
      </header>

      <div className="space-y-3 p-4">
        {err && <Card className="border-no p-4 text-sm text-no" role="alert">{err} <button className="font-semibold underline" onClick={load}>Retry</button></Card>}
        {!data && !err && <Spinner />}
        {data && (
          <>
            <Card className="p-4">
              <div className="flex items-end justify-between"><div className="num text-2xl font-bold">{k!.logged} <span className="text-base font-medium text-muted">of {k!.total} logged</span></div><div className="num text-sm font-semibold text-brand">{pct}%</div></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-wait-bg"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
            </Card>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or house…" aria-label="Search" className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[15px] outline-none focus:border-brand" />
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {([['all', 'All', k!.total], ['pending', 'Pending', k!.pending], ['skipped', 'Skipped', k!.skipped], ['disputed', 'Disputed', k!.disputed]] as const).map(([id, label, n]) => (
                <button key={id} onClick={() => setFilter(id)} className={`num min-h-[40px] shrink-0 rounded-full border px-4 text-sm font-semibold ${filter === id ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-muted'}`}>{label} ({n})</button>
              ))}
            </div>

            {!data.stops.length && <Empty title="No customers yet" hint="Add your first household on the Customers tab, or load the demo vendor from More." />}
            {groups.map(([route, list]) => (
              <section key={route}>
                <button onClick={() => setCollapsed({ ...collapsed, [route]: !collapsed[route] })} className="mb-2 flex min-h-[44px] w-full items-center justify-between text-left" aria-expanded={!collapsed[route]}>
                  <span className="text-[15px] font-semibold">{route} <span className="font-medium text-muted">({list.length} stops)</span></span>
                  <ChevronDown size={18} className={`transition ${collapsed[route] ? '-rotate-90' : ''}`} />
                </button>
                {!collapsed[route] && (
                  <ul className="space-y-2">
                    {list.map((s, idx) => {
                      const st = stopState(s);
                      return (
                        <li key={s.household_id}>
                          <Card className={`flex items-center gap-2 p-3 ${st === 'done' ? 'border-ok/40' : ''}`}>
                            <button onClick={() => setOpen(s)} className="min-h-[44px] flex-1 text-left" aria-label={`Edit ${s.name}`}>
                              <div className="flex items-center gap-2">
                                <span className="num rounded-md bg-wait-bg px-1.5 py-0.5 text-[11px] font-bold text-muted">#{String(idx + 1).padStart(2, '0')}</span>
                                <span className="truncate text-[15px] font-semibold">House {s.address} • {s.name}</span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                                {s.items.length ? s.items.map((i) => (
                                  <span key={i.log_id} className="num">{qty(i.status === 'pending' ? i.qty_ordered : i.qty_delivered || i.qty_ordered)} {i.unit_label} {i.product_name.split(' ').slice(-1)[0]}</span>
                                )) : <span>On-demand only</span>}
                                {s.items.some((i) => i.status === 'adjusted_extra') && <Pill kind="adjusted_extra">+Extra</Pill>}
                                {st === 'paused' && <Pill kind="paused_vacation" />}
                                {st === 'skipped' && <Pill kind="skipped_vendor" />}
                                {s.disputed && <Pill kind="open">Disputed</Pill>}
                              </div>
                            </button>
                            <button disabled={!s.items.length || st === 'paused'} aria-label={st === 'done' ? 'Undo delivered' : 'Mark delivered'} onClick={() => mark(s, st === 'done' ? 'pending' : 'delivered')}
                              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${st === 'done' ? 'bg-ok text-white' : 'bg-ok-bg text-ok'}`}><Check size={22} strokeWidth={3} /></button>
                            <button disabled={!s.items.length || st === 'paused'} aria-label="Skip" onClick={() => mark(s, st === 'skipped' ? 'pending' : 'skipped_vendor')}
                              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${st === 'skipped' ? 'bg-no text-white' : 'bg-no-bg text-no'}`}><X size={22} strokeWidth={3} /></button>
                          </Card>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))}
          </>
        )}
      </div>

      {k && k.pending > 0 && (
        <div className="fixed inset-x-0 bottom-[76px] z-30 mx-auto flex max-w-md justify-end px-4 md:max-w-3xl">
          <Button onClick={markRemaining} className="rounded-full px-5 shadow-lg">Mark {k.pending} Remaining Delivered</Button>
        </div>
      )}
      {open && <EditSheet stop={open} date={date} shift={shift} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }} toast={toast} />}
      {node}
    </div>
  );
}

function EditSheet({ stop, date, shift, onClose, onSaved, toast }: { stop: Stop; date: string; shift: string; onClose: () => void; onSaved: () => void; toast: (t: string, k?: 'ok' | 'err') => void }) {
  const [rows, setRows] = useState<Item[]>(stop.items);
  const [products, setProducts] = useState<Product[]>([]);
  const [add, setAdd] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ products: Product[] }>('/api/v1/products').then((d) => setProducts(d.products)).catch(() => {}); }, []);

  const available = products.filter((p) => !rows.some((r) => r.product_id === p.id));
  function addItem() {
    const p = products.find((x) => x.id === add); if (!p) return;
    const sub = stop.subs.find((s) => s.product_id === p.id);
    setRows([...rows, { log_id: 'new-' + p.id, product_id: p.id, product_name: p.name, unit_label: p.unit_label, qty_step: p.qty_step, is_returnable: p.is_returnable, status: 'delivered', qty_ordered: sub?.default_qty ?? 0, qty_delivered: sub?.default_qty ?? p.qty_step, unit_price: 0, empties_returned: 0, is_one_off: !sub }]);
    setAdd('');
  }
  const patch = (id: string, p: Partial<Item>) => setRows(rows.map((r) => (r.log_id === id ? { ...r, ...p } : r)));

  async function save() {
    setBusy(true);
    try {
      for (const r of rows) {
        const orig = stop.items.find((o) => o.log_id === r.log_id);
        if (orig && orig.status === r.status && orig.qty_delivered === r.qty_delivered && orig.empties_returned === r.empties_returned) continue;
        const delivering = r.status === 'delivered' || r.status === 'adjusted_extra';
        await saveLog({
          household_id: stop.household_id, product_id: r.product_id, delivery_date: date, shift, status: r.status,
          ...(delivering ? { qty_delivered: r.qty_delivered } : {}), empties_returned: r.empties_returned, ...(r.is_one_off ? { is_one_off: true } : {}),
        });
      }
      onSaved();
    } catch (e: any) { toast(e instanceof ApiClientError ? e.message : 'Could not save', 'err'); setBusy(false); }
  }

  return (
    <Sheet open onClose={onClose} title={`House ${stop.address} • ${prettyDate(date)} ${shift}`} footer={<Button className="w-full" disabled={busy} onClick={save}>Save Entry</Button>}>
      <p className="mb-3 text-sm text-muted">{stop.name}</p>
      {rows.map((r) => {
        const delivering = r.status === 'delivered' || r.status === 'adjusted_extra';
        return (
          <div key={r.log_id} className="mb-3 rounded-2xl border border-line p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">{r.product_name}</span>
              {r.unit_price > 0 && <span className="num text-xs text-muted">{money(r.unit_price)}/{r.unit_label}</span>}
            </div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {([['delivered', 'Delivered'], ['skipped_customer', 'Cust. Skip'], ['skipped_vendor', 'Vendor Skip']] as const).map(([v, l]) => {
                const on = v === 'delivered' ? delivering : r.status === v;
                return <button key={v} onClick={() => patch(r.log_id, { status: v, qty_delivered: v === 'delivered' ? (r.qty_delivered || r.qty_ordered || r.qty_step) : 0 })} className={`min-h-[40px] rounded-full border px-3 text-[13px] font-semibold ${on ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted'}`}>{l}</button>;
              })}
            </div>
            {delivering && (
              <>
                <Stepper value={r.qty_delivered} step={r.qty_step} unit={r.unit_label} onChange={(v) => patch(r.log_id, { qty_delivered: v, status: v === 0 ? 'skipped_vendor' : 'delivered' })} />
                <div className="mt-2 flex flex-wrap gap-1.5">{[0.5, 1, 1.5, 2, 2.5].filter((c) => c % r.qty_step === 0).map((c) => <button key={c} onClick={() => patch(r.log_id, { qty_delivered: c })} className="num min-h-[36px] rounded-full bg-wait-bg px-3 text-[13px] font-semibold">{c}</button>)}</div>
              </>
            )}
            {r.is_returnable && delivering && (
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                <span className="text-sm text-muted">Empties returned</span>
                <Stepper value={r.empties_returned} step={1} onChange={(v) => patch(r.log_id, { empties_returned: v })} />
              </div>
            )}
          </div>
        );
      })}
      {available.length > 0 && (
        <div className="flex gap-2">
          <select value={add} onChange={(e) => setAdd(e.target.value)} className="h-11 flex-1 rounded-xl border border-line bg-white px-3 text-[15px]" aria-label="Add item">
            <option value="">+ Add item (water, extra, one-off)…</option>
            {available.map((p) => <option key={p.id} value={p.id}>{p.name}{stop.subs.some((s) => s.product_id === p.id) ? '' : ' (one-off)'}</option>)}
          </select>
          <Button variant="outline" onClick={addItem} disabled={!add}>Add</Button>
        </div>
      )}
    </Sheet>
  );
}
