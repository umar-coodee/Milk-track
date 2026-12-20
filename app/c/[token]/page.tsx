'use client';
import { use, useEffect, useMemo, useState } from 'react';
import { api, money, qty } from '@/lib/client';
import { addDays, monthEnd, monthStart, prettyDate, prettyMonth, shiftMonth } from '@/lib/dates';
import { Button, Card, Field, Pill, Sheet, Spinner, inputCls } from '@/components/ui';

const CELL: Record<string, string> = { delivered: 'bg-ok-bg text-ok', adjusted_extra: 'bg-extra-bg text-extra', skipped_customer: 'bg-no-bg text-no', skipped_vendor: 'bg-no-bg text-no', paused_vacation: 'bg-hold-bg text-hold', pending: 'bg-wait-bg text-wait' };
const prio = ['adjusted_extra', 'delivered', 'paused_vacation', 'skipped_customer', 'skipped_vendor', 'pending'];

export default function Portal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [month, setMonth] = useState<string | null>(null);
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const [report, setReport] = useState<any>(null);
  const [pause, setPause] = useState(false);
  const [note, setNote] = useState('');

  const load = (m?: string) => api<any>(`/api/v1/public/${token}${m ? `?month=${m}` : ''}`).then((x) => { setD(x); setMonth(x.month); }).catch((e) => setErr(e.code === 'NOT_FOUND' ? 'This link is not valid or has expired. Please ask your vendor for a new one.' : e.message));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [token]);

  const byDay = useMemo(() => {
    const m = new Map<string, any[]>();
    (d?.logs ?? []).forEach((l: any) => m.set(l.date, [...(m.get(l.date) ?? []), l]));
    return m;
  }, [d]);

  if (err) return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6 text-center"><div><h1 className="mb-2 text-lg font-bold">Link not available</h1><p className="text-sm text-muted">{err}</p></div></main>;
  if (!d || !month) return <main className="mx-auto max-w-md p-4"><Spinner /></main>;

  const start = monthStart(month);
  const lead = (new Date(start + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday first
  const days: (string | null)[] = [...Array(lead).fill(null)];
  for (let x = start; x <= monthEnd(month); x = addDays(x, 1)) days.push(x);
  const b = d.bill;
  const dayLogs = day ? byDay.get(day) ?? [] : [];

  return (
    <main className="mx-auto min-h-screen max-w-md space-y-3 p-4 pb-10">
      <header><div className="text-lg font-bold">{d.vendor.business_name}</div><div className="text-sm text-muted">{d.household.name} • House {d.household.address}</div></header>
      {note && <div role="status" className="rounded-xl bg-ok-bg p-3 text-sm font-medium text-ok">{note}</div>}

      {b && (
        <Card className="bg-brand p-4 text-white">
          <div className="text-xs font-semibold uppercase opacity-80">{prettyMonth(month)} {b.code ? `· ${b.code}` : '· running estimate'}</div>
          <div className="num text-3xl font-bold">{money(b.balance > 0 ? b.rounded_total : b.rounded_total)}</div>
          <div className="mt-1 flex flex-wrap gap-2 text-xs">
            {b.paid > 0 && <span className="num rounded-full bg-white/20 px-2.5 py-1">Paid {money(b.paid)}</span>}
            {b.bottles_due > 0 && <span className="rounded-full bg-white/20 px-2.5 py-1">{b.bottles_due} water bottle(s) due</span>}
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between">
        <button aria-label="Previous month" className="h-11 w-11 rounded-xl text-xl hover:bg-wait-bg" onClick={() => load(shiftMonth(month, -1))}>‹</button>
        <h2 className="font-semibold">{prettyMonth(month)}</h2>
        <button aria-label="Next month" className="h-11 w-11 rounded-xl text-xl hover:bg-wait-bg" onClick={() => load(shiftMonth(month, 1))}>›</button>
      </div>
      <Card className="p-3">
        <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-muted">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <div key={i}>{x}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((x, i) => {
            if (!x) return <div key={i} />;
            const logs = byDay.get(x);
            const st = logs ? prio.find((p) => logs.some((l: any) => l.status === p)) ?? 'pending' : null;
            const first = logs?.find((l: any) => l.qty > 0);
            return (
              <button key={x} onClick={() => setDay(x)} aria-label={`${prettyDate(x)} ${st ?? 'no entry'}`} className={`num flex min-h-[48px] flex-col items-center justify-center rounded-lg text-[12px] font-semibold ${st ? CELL[st] : 'text-muted'}`}>
                {Number(x.slice(8))}
                {first && <span className="text-[9px] font-medium">{qty(first.qty)}{first.unit === 'L' ? 'L' : ''}</span>}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]"><Pill kind="delivered" /><Pill kind="adjusted_extra" /><Pill kind="skipped_vendor" /><Pill kind="paused_vacation" /></div>
      </Card>

      {b && (
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Bill details</h2>
          <table className="num w-full text-sm"><tbody>
            {b.lines.map((l: any) => <tr key={l.key}><td className="py-1">{l.product_name}{b.lines.filter((x: any) => x.product_id === l.product_id).length > 1 && !l.is_one_off ? ` (${l.from_date.slice(8)}–${l.to_date.slice(8)})` : ''}<div className="text-xs text-muted">{qty(l.qty)} {l.unit_label} × {money(l.unit_price)}</div></td><td className="text-right font-semibold">{money(l.line_total)}</td></tr>)}
            {b.previous_balance !== 0 && <tr><td className="py-1">Previous balance</td><td className="text-right">{money(b.previous_balance)}</td></tr>}
            {b.adjustments.map((a: any, i: number) => <tr key={i}><td className="py-1">{a.reason}</td><td className="text-right">{a.amount > 0 ? '+' : '-'}{money(Math.abs(a.amount))}</td></tr>)}
            <tr className="border-t border-line"><td className="pt-2 font-bold">Total</td><td className="pt-2 text-right font-bold">{money(b.rounded_total)}</td></tr>
          </tbody></table>
          {d.vendor.payment_details && <p className="mt-2 text-xs text-muted">{d.vendor.payment_details}</p>}
        </Card>
      )}

      <Button variant="outline" className="w-full border-hold text-hold" onClick={() => setPause(true)}>Pause Delivery (Vacation)</Button>
      {d.payments.length > 0 && (
        <details className="rounded-2xl border border-line bg-white p-3"><summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold">Payment history</summary>
          <ul className="num text-sm">{d.payments.map((p: any, i: number) => <li key={i} className="flex justify-between py-1"><span>{p.date} · {p.method}</span><span className="font-semibold">{money(p.amount)}</span></li>)}</ul>
        </details>
      )}

      <Sheet open={!!day} onClose={() => setDay(null)} title={day ? prettyDate(day, { weekday: 'long', month: 'short', day: 'numeric' }) : ''}>
        {!dayLogs.length && <p className="text-sm text-muted">No entry for this day.</p>}
        {dayLogs.map((l: any) => (
          <div key={l.id} className="mb-2 flex items-center justify-between rounded-xl border border-line p-3">
            <div><div className="font-semibold">{l.product}</div><div className="num text-xs text-muted">{l.shift} · {qty(l.qty)} {l.unit} × {money(l.price)}</div></div>
            <div className="text-right"><Pill kind={l.status} />{d.open_dispute_log_ids.includes(l.id) ? <div className="mt-1 text-xs font-semibold text-no">Reported</div> : <button className="mt-1 block min-h-[36px] text-xs font-semibold text-brand underline" onClick={() => { setReport(l); setDay(null); }}>Report Wrong Entry</button>}</div>
          </div>
        ))}
      </Sheet>
      {report && <ReportSheet token={token} log={report} onClose={() => setReport(null)} onDone={() => { setReport(null); setNote('Thank you. Your vendor has been notified.'); load(month); }} />}
      {pause && <PauseSheet token={token} products={d.products} onClose={() => setPause(false)} onDone={(s) => { setPause(false); setNote(s === 'approved' ? 'Vacation scheduled. Deliveries will pause on those dates.' : 'Request sent. Your vendor needs to approve it (it was after the cutoff time).'); load(month); }} />}
    </main>
  );
}

function ReportSheet({ token, log, onClose, onDone }: { token: string; log: any; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('wrong_qty'); const [note, setNote] = useState(''); const [website, setWebsite] = useState(''); const [err, setErr] = useState('');
  async function go() { try { await api(`/api/v1/public/${token}/dispute`, { json: { delivery_log_id: log.id, reason, note: note || undefined, website } }); onDone(); } catch (e: any) { setErr(e.message); } }
  return (
    <Sheet open onClose={onClose} title="Report wrong entry" footer={<Button className="w-full" onClick={go}>Send to vendor</Button>}>
      <p className="mb-3 text-sm text-muted">{log.date} · {log.product} · {qty(log.qty)} {log.unit}</p>
      <Field label="What is wrong?"><select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}><option value="wrong_qty">Wrong quantity</option><option value="not_delivered">Not delivered</option><option value="wrong_price">Wrong price</option><option value="missing_return">Empty bottle not counted</option></select></Field>
      <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
      <input tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} />
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}

function PauseSheet({ token, products, onClose, onDone }: { token: string; products: { id: string; name: string }[]; onClose: () => void; onDone: (s: string) => void }) {
  const [s, setS] = useState(''); const [e, setE] = useState(''); const [p, setP] = useState(''); const [website, setWebsite] = useState(''); const [err, setErr] = useState('');
  async function go() { try { const r: any = await api(`/api/v1/public/${token}/pause`, { json: { start_date: s, end_date: e, ...(p ? { product_id: p } : {}), website } }); onDone(r.status); } catch (x: any) { setErr(x.message); } }
  return (
    <Sheet open onClose={onClose} title="Pause delivery" footer={<Button className="w-full" onClick={go} disabled={!s || !e}>Request pause</Button>}>
      <Field label="From"><input type="date" className={inputCls} value={s} onChange={(x) => setS(x.target.value)} /></Field>
      <Field label="To"><input type="date" className={inputCls} value={e} min={s} onChange={(x) => setE(x.target.value)} /></Field>
      <Field label="Which item?"><select className={inputCls} value={p} onChange={(x) => setP(x.target.value)}><option value="">Everything</option>{products.map((x) => <option key={x.id} value={x.id}>{x.name} only</option>)}</select></Field>
      <input tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" value={website} onChange={(x) => setWebsite(x.target.value)} />
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}
