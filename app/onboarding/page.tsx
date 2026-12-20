'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { Button, Card, Field, inputCls } from '@/components/ui';

export default function Onboarding() {
  const [f, setF] = useState({ business_name: '', owner_name: '', whatsapp_phone: '+92', payment_details: 'JazzCash / EasyPaisa: 0300-XXXXXXX' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/api/v1/vendor').then((d: any) => { if (d.vendor) window.location.href = '/today'; }).catch(() => {}); }, []);

  async function create(demo: boolean) {
    setBusy(true); setErr('');
    try {
      await api('/api/v1/vendor', { json: f });
      if (demo) await api('/api/v1/demo/seed', { method: 'POST', json: {} });
      window.location.href = '/today';
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 py-8">
      <div className="mb-4 flex gap-1" aria-label="Step 1 of 3">{[0, 1, 2].map((i) => <div key={i} className={`h-1.5 flex-1 rounded-full ${i === 0 ? 'bg-brand' : 'bg-line'}`} />)}</div>
      <h1 className="text-xl font-bold">Set up your dairy</h1>
      <p className="mb-5 text-sm text-muted">Takes under 2 minutes. You can change everything later.</p>
      <Card className="p-5">
        <Field label="Business name"><input className={inputCls} value={f.business_name} onChange={set('business_name')} placeholder="Tariq Dairy & Water" /></Field>
        <Field label="Your name"><input className={inputCls} value={f.owner_name} onChange={set('owner_name')} /></Field>
        <Field label="WhatsApp number" hint="Used on bills. Include country code."><input className={inputCls} inputMode="tel" value={f.whatsapp_phone} onChange={set('whatsapp_phone')} /></Field>
        <Field label="Payment details (shown on bills)"><input className={inputCls} value={f.payment_details} onChange={set('payment_details')} /></Field>
        {err && <p role="alert" className="mb-3 text-sm text-no">{err}</p>}
        <Button className="w-full" disabled={busy} onClick={() => create(true)}>Save &amp; Load Demo Vendor</Button>
        <Button variant="outline" className="mt-2 w-full" disabled={busy} onClick={() => create(false)}>Save &amp; start empty</Button>
      </Card>
      <p className="mt-3 text-center text-xs text-muted">Demo loads 12 sample households, a Dec 15 price hike, vacations, one dispute and a partial payment.</p>
    </main>
  );
}
