'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, money, todayKarachi } from '@/lib/client';
import { prettyMonth, shiftMonth } from '@/lib/dates';
import { Button, Card, Empty, Pill, Spinner, useToast } from '@/components/ui';
import { PaySheet } from '@/components/PaySheet';

type Row = { household: { id: string; display_name: string; address_label: string }; bill: { rounded_total: number }; issued: { id: string; bill_code: string } | null; pending_dates: string[]; status: string; amount_paid: number; balance: number };
type Data = { month: string; bills: Row[]; kpi: { expected: number; collected: number; outstanding: number; pending_days: number } };

export default function Bills() {
  const [month, setMonth] = useState(todayKarachi().slice(0, 7));
  const [d, setD] = useState<Data | null>(null);
  const [pay, setPay] = useState<Row | null>(null);
  const [showPending, setShowPending] = useState(false);
  const { toast, node } = useToast();
  const load = useCallback(() => { setD(null); api<Data>(`/api/v1/bills?month=${month}`).then(setD).catch((e) => toast(e.message, 'err')); /* eslint-disable-next-line */ }, [month]);
  useEffect(() => { load(); }, [load]);

  async function issue(r: Row) {
    try { const x: any = await api('/api/v1/bills/issue', { json: { household_id: r.household.id, month } }); toast(`Issued ${x.bill.bill_code}`); load(); }
    catch (e: any) { toast(e.code === 'BILL_HAS_PENDING_DAYS' ? `${e.message} (${e.details?.pending_dates?.join(', ')})` : e.message, 'err'); }
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <button aria-label="Previous month" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft /></button>
        <h1 className="text-lg font-bold">{prettyMonth(month)} Bills</h1>
        <button aria-label="Next month" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight /></button>
      </div>
      {!d && <Spinner />}
      {d && (
        <>
          {d.kpi.pending_days > 0 && (
            <button onClick={() => setShowPending(!showPending)} className="mb-3 flex min-h-[44px] w-full items-center gap-2 rounded-2xl bg-hold-bg p-3 text-left text-sm font-medium text-hold">
              <AlertTriangle size={18} /> {d.kpi.pending_days} unresolved day(s) before finalizing bills <span className="ml-auto font-semibold underline">Review</span>
            </button>
          )}
          {showPending && <Card className="mb-3 p-3 text-sm">{d.bills.filter((b) => b.pending_dates.length).map((b) => <div key={b.household.id} className="mb-1"><b>{b.household.display_name}:</b> <span className="num text-muted">{b.pending_dates.join(', ')}</span></div>)}<p className="mt-2 text-muted">Open Today, pick each date and mark Delivered or Skipped.</p></Card>}
          <div className="mb-3 grid grid-cols-3 gap-2">
            {[['Expected', d.kpi.expected], ['Collected', d.kpi.collected], ['Pending', d.kpi.outstanding]].map(([l, v]) => (
              <Card key={l as string} className="p-2.5"><div className="text-[11px] font-semibold uppercase text-muted">{l}</div><div className="num text-[15px] font-bold">{money(v as number)}</div></Card>
            ))}
          </div>
          {!d.bills.length && <Empty title="No bills yet" hint="Add customers and log deliveries; bills build themselves." />}
          <ul className="space-y-2">
            {d.bills.map((r) => (
              <li key={r.household.id}>
                <Card className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">House {r.household.address_label} • {r.household.display_name}</div>
                      <div className="num text-xs text-muted">{r.issued?.bill_code ?? 'Not issued yet'}{r.pending_dates.length ? ` · ${r.pending_dates.length} pending day(s)` : ''}</div>
                    </div>
                    <Pill kind={r.status} />
                  </div>
                  <div className="num mt-1 text-2xl font-bold">{money(r.bill.rounded_total)}</div>
                  {r.issued && r.balance !== 0 && <div className="num text-xs text-muted">Paid {money(r.amount_paid)} · {r.balance > 0 ? `Due ${money(r.balance)}` : `Advance ${money(-r.balance)}`}</div>}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Link href={`/bills/${r.household.id}?month=${month}`} className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line px-2 text-[13px] font-semibold">View Bill</Link>
                    {r.issued
                      ? <Button variant="outline" className="px-2 text-[13px]" onClick={() => setPay(r)} disabled={r.balance <= 0}>Record Payment</Button>
                      : <Button className="px-2 text-[13px]" onClick={() => issue(r)} disabled={r.pending_dates.length > 0}>Issue Bill</Button>}
                    <Link href={`/bills/${r.household.id}?month=${month}#share`} className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-wa px-2 text-[13px] font-semibold text-white">Share</Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      {pay && <PaySheet row={pay} onClose={() => setPay(null)} onSaved={() => { setPay(null); toast('Payment recorded'); load(); }} />}
      {node}
    </div>
  );
}
