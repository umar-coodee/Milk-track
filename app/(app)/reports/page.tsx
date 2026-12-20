'use client';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api, money, qty, todayKarachi } from '@/lib/client';
import { prettyMonth, shiftMonth } from '@/lib/dates';
import { Card, Spinner } from '@/components/ui';

export default function Reports() {
  const [month, setMonth] = useState(todayKarachi().slice(0, 7));
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { setD(null); api(`/api/v1/reports?month=${month}`).then(setD).catch((e) => setErr(e.message)); }, [month]);
  const max = d ? Math.max(1, ...d.volume.map((v: any) => v.amount)) : 1;
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <button aria-label="Previous month" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft /></button>
        <h1 className="text-lg font-bold">{prettyMonth(month)} Reports</h1>
        <button aria-label="Next month" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight /></button>
      </div>
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
      {!d && !err && <Spinner />}
      {d && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[['Expected', d.expected, 'text-ink'], ['Collected', d.collected, 'text-ok'], ['Outstanding', d.outstanding, 'text-no']].map(([l, v, c]) => (
              <Card key={l} className="p-2.5"><div className="text-[11px] font-semibold uppercase text-muted">{l}</div><div className={`num text-[15px] font-bold ${c}`}>{money(v)}</div></Card>
            ))}
          </div>
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">Volume by product</h2>
            {!d.volume.length && <p className="text-sm text-muted">No deliveries logged this month yet.</p>}
            {d.volume.map((v: any) => (
              <div key={v.name} className="mb-3">
                <div className="mb-1 flex justify-between text-sm"><span>{v.name}</span><span className="num font-semibold">{qty(v.qty)} {v.unit} · {money(v.amount)}</span></div>
                <div className="h-2.5 rounded-full bg-wait-bg"><div className="h-full rounded-full bg-brand" style={{ width: `${(v.amount / max) * 100}%` }} /></div>
              </div>
            ))}
          </Card>
          <div className="grid grid-cols-2 gap-2">
            <Card className="p-3"><div className="text-[11px] font-semibold uppercase text-muted">Top skipped day</div><div className="font-bold">{d.top_skipped_day ? `${d.top_skipped_day.date} (${d.top_skipped_day.count})` : '—'}</div></Card>
            <Card className="p-3"><div className="text-[11px] font-semibold uppercase text-muted">Open disputes</div><div className="num text-xl font-bold">{d.open_disputes}</div></Card>
          </div>
        </div>
      )}
    </div>
  );
}
