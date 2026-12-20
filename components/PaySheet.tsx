'use client';
import { useState } from 'react';
import { api, money } from '@/lib/client';
import { Button, Field, Sheet, inputCls } from '@/components/ui';

type Row = { household: { display_name: string }; issued: { id: string; bill_code: string } | null; balance: number };

export function PaySheet({ row, onClose, onSaved }: { row: Row; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(Math.max(0, row.balance)));
  const [method, setMethod] = useState('cash'); const [err, setErr] = useState('');
  async function save() {
    try { await api('/api/v1/payments', { json: { bill_id: row.issued!.id, amount: Number(amount), method } }); onSaved(); } catch (e: any) { setErr(e.message); }
  }
  return (
    <Sheet open onClose={onClose} title={`Payment — ${row.household.display_name}`} footer={<Button className="w-full" onClick={save} disabled={!(Number(amount) > 0)}>Record payment</Button>}>
      <p className="num mb-3 text-sm text-muted">Bill {row.issued?.bill_code} · Due {money(row.balance)}</p>
      <Field label="Amount received (Rs)" hint="Partial is fine. The rest rolls forward. Extra becomes advance credit."><input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Method"><select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Cash</option><option value="jazzcash">JazzCash</option><option value="easypaisa">EasyPaisa</option><option value="bank_raast">Bank / RAAST</option></select></Field>
      {err && <p role="alert" className="text-sm text-no">{err}</p>}
    </Sheet>
  );
}
