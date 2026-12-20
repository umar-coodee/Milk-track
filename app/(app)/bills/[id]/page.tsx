'use client';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { ChevronLeft } from 'lucide-react';
import { api, money, qty, todayKarachi } from '@/lib/client';
import { buildBillMessage, waLink, type Lang } from '@/lib/whatsapp';
import { prettyMonth } from '@/lib/dates';
import { Button, Card, Field, Sheet, Spinner, inputCls, useToast } from '@/components/ui';
import { PaySheet } from '@/components/PaySheet';

const LANGS: [Lang, string][] = [['en', 'English'], ['ur_latn', 'Roman Urdu'], ['ur', 'اردو']];

export default function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const month = useSearchParams().get('month') ?? todayKarachi().slice(0, 7);
  const [row, setRow] = useState<any>(null);
  const [vendor, setVendor] = useState<any>(null);
  const [lang, setLang] = useState<Lang>('en');
  const [link, setLink] = useState<string | null>(null);
  const [adj, setAdj] = useState(false);
  const [pay, setPay] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { toast, node } = useToast();

  const load = useCallback(() => api<any>(`/api/v1/bills?month=${month}&household_id=${id}`).then((d) => { setRow(d.bills[0] ?? null); setVendor(d.vendor); if (d.vendor?.default_bill_lang) setLang(d.vendor.default_bill_lang); }).catch((e) => toast(e.message, 'err')), [id, month]); // eslint-disable-line
  useEffect(() => { load(); setLink(sessionStorage.getItem('mt_link_' + id)); }, [load, id]);

  if (!row || !vendor) return <div className="p-4"><Spinner /></div>;
  const b = row.bill;
  const msg = buildBillMessage({
    vendorName: vendor.business_name, month, billCode: row.issued?.bill_code ?? 'DRAFT', houseLabel: row.household.address_label, customerName: row.household.display_name,
    lines: b.lines, adjustments: b.adjustments, previousBalance: b.previous_balance, roundedTotal: b.rounded_total, emptyBottlesDue: Math.max(0, row.bottles_due),
    paymentDetails: vendor.payment_details, liveLink: link,
  }, lang);

  async function newLink() {
    if (!confirm('Create a new live link? The previous link stops working.')) return;
    try { const r: any = await api(`/api/v1/households/${id}/rotate-token`, { json: {} }); sessionStorage.setItem('mt_link_' + id, r.url); setLink(r.url); toast('Live link added to the bill'); } catch (e: any) { toast(e.message, 'err'); }
  }
  async function png() {
    if (!ref.current) return;
    const { toPng } = await import('html-to-image');
    const url = await toPng(ref.current, { pixelRatio: 2, backgroundColor: '#ffffff' });
    const a = document.createElement('a'); a.href = url; a.download = `${row.issued?.bill_code ?? 'bill'}.png`; a.click();
  }
  async function issue() {
    try { const x: any = await api('/api/v1/bills/issue', { json: { household_id: id, month } }); toast(`Issued ${x.bill.bill_code}`); load(); }
    catch (e: any) { toast(e.code === 'BILL_HAS_PENDING_DAYS' ? `${e.message} ${e.details?.pending_dates?.join(', ')}` : e.message, 'err'); }
  }
  async function reopen() {
    const reason = prompt('Reason for reopening this bill (kept in the audit log):'); if (!reason) return;
    try { await api('/api/v1/bills/reopen', { json: { household_id: id, month, reason } }); toast('Bill reopened. Fix the days, then issue v2.'); load(); } catch (e: any) { toast(e.message, 'err'); }
  }
  const rtl = lang === 'ur';

  return (
    <div className="bg-wait-bg p-4">
      <div className="no-print mb-3 flex items-center gap-2"><Link href="/bills" aria-label="Back" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white"><ChevronLeft /></Link><h1 className="text-lg font-bold">Bill preview</h1></div>
      <div className="no-print mb-3 grid grid-cols-3 rounded-xl bg-white p-1" role="tablist">
        {LANGS.map(([l, n]) => <button key={l} role="tab" aria-selected={lang === l} onClick={() => setLang(l)} className={`min-h-[40px] rounded-lg text-sm font-semibold ${lang === l ? 'bg-brand text-white' : 'text-muted'}`}>{n}</button>)}
      </div>

      <div id="receipt" ref={ref} dir={rtl ? 'rtl' : 'ltr'} className={`mx-auto w-full max-w-[360px] rounded-2xl bg-white p-5 shadow-sm ${rtl ? 'urdu' : ''}`}>
        <div className="text-center"><div className="font-bold">{vendor.business_name}</div><div className="text-sm text-muted">{prettyMonth(month)}</div></div>
        <div className="num mt-2 text-center text-xs text-muted">{row.issued ? row.issued.bill_code : 'DRAFT — not issued'} · House {row.household.address_label} • {row.household.display_name}</div>
        <div className="my-3 border-t border-dashed border-line" />
        <table className="num w-full text-sm"><tbody>
          {b.lines.map((l: any) => {
            const multi = b.lines.filter((x: any) => x.product_id === l.product_id).length > 1;
            return <tr key={l.key}><td className="py-1 pr-2">{l.product_name}{multi && !l.is_one_off ? ` (${l.from_date.slice(8)}–${l.to_date.slice(8)})` : ''}<div className="text-xs text-muted">{qty(l.qty)} {l.unit_label} × {money(l.unit_price)}</div></td><td className="py-1 text-end font-semibold">{money(l.line_total)}</td></tr>;
          })}
          {b.previous_balance !== 0 && <tr><td className="py-1">Prev. balance</td><td className="py-1 text-end">{b.previous_balance > 0 ? '+' : '-'}{money(Math.abs(b.previous_balance))}</td></tr>}
          {b.adjustments.map((a: any, i: number) => <tr key={i}><td className="py-1">{a.type} <span className="text-xs text-muted">({a.reason})</span></td><td className="py-1 text-end">{a.amount > 0 ? '+' : '-'}{money(Math.abs(a.amount))}</td></tr>)}
        </tbody></table>
        <div className="my-3 border-t border-dashed border-line" />
        <div className="flex items-baseline justify-between"><span className="font-semibold">Total due</span><span className="num text-2xl font-bold">{money(b.rounded_total)}</span></div>
        {b.rounding_delta !== 0 && <div className="num text-xs text-muted">Rounded from {b.exact_total.toFixed(2)}</div>}
        {row.bottles_due > 0 && <div className="mt-2 text-sm">Empty water bottles due: <b className="num">{row.bottles_due}</b></div>}
        {vendor.payment_details && <div className="mt-3 text-xs text-muted">{vendor.payment_details}</div>}
        {link && <div className="mt-3 flex items-center gap-3"><QRCodeSVG value={link} size={64} /><span className="text-xs text-muted">Scan to check the live calendar</span></div>}
      </div>

      <div id="share" className="no-print mx-auto mt-4 max-w-[360px] space-y-2">
        <a href={waLink(row.household.whatsapp_phone, msg)} target="_blank" rel="noopener noreferrer" className="flex min-h-[48px] items-center justify-center rounded-xl bg-wa font-semibold text-white">Send on WhatsApp</a>
        <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={png}>Download PNG</Button><Button variant="outline" onClick={() => window.print()}>Print</Button></div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(msg); toast('Message copied'); }}>Copy text</Button>
          <Button variant="outline" onClick={newLink}>{link ? 'New live link' : 'Add live link'}</Button>
        </div>
        {!row.issued && <Button className="w-full" onClick={issue} disabled={row.pending_dates.length > 0}>{row.pending_dates.length ? `Resolve ${row.pending_dates.length} pending day(s) first` : 'Issue bill'}</Button>}
        {row.issued && <div className="grid grid-cols-2 gap-2"><Button onClick={() => setPay(true)} disabled={row.balance <= 0}>Record payment</Button><Button variant="outline" onClick={reopen}>Reopen &amp; re-issue</Button></div>}
        {!row.issued && <Button variant="ghost" className="w-full" onClick={() => setAdj(true)}>+ Add credit / charge</Button>}
        <Card className="p-3"><p className="mb-1 text-xs font-semibold text-muted">Message preview</p><pre dir={rtl ? 'rtl' : 'ltr'} className={`whitespace-pre-wrap break-words text-[13px] ${rtl ? 'urdu' : ''}`}>{msg}</pre></Card>
      </div>
      {adj && <AdjustSheet id={id} month={month} onClose={() => setAdj(false)} onSaved={() => { setAdj(false); load(); }} />}
      {pay && <PaySheet row={row} onClose={() => setPay(false)} onSaved={() => { setPay(false); toast('Payment recorded'); load(); }} />}
      {node}
    </div>
  );
}

function AdjustSheet({ id, month, onClose, onSaved }: { id: string; month: string; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState('credit'); const [amount, setAmount] = useState(''); const [reason, setReason] = useState(''); const [err, setErr] = useState('');
  async function save() { try { await api('/api/v1/bills/adjustments', { json: { household_id: id, billing_month: month, type, amount: Number(amount), reason } }); onSaved(); } catch (e: any) { setErr(e.message); } }
  return (
    <Sheet open onClose={onClose} title="Credit / charge" footer={<Button className="w-full" onClick={save} disabled={!amount || !reason}>Save</Button>}>
      <Field label="Type"><select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}><option value="credit">Credit (reduces bill)</option><option value="discount">Discount</option><option value="surcharge">Extra charge</option><option value="bottle_deposit">Bottle deposit</option></select></Field>
      <Field label="Amount (Rs)"><input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Reason (required)"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Dec 18 spilled milk" /></Field>
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}
