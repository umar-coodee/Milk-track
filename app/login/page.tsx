'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button, Card, Field, inputCls } from '@/components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = createClient();
    const { error, data } = mode === 'in' ? await sb.auth.signInWithPassword({ email, password }) : await sb.auth.signUp({ email, password });
    setBusy(false);
    if (error) return setMsg({ t: error.message, err: true });
    if (mode === 'up' && !data.session) return setMsg({ t: 'Account created. Check your email to confirm, then sign in.' });
    window.location.href = '/today';
  }
  async function magic() {
    if (!email) return setMsg({ t: 'Enter your email first.', err: true });
    setBusy(true); setMsg(null);
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
    setBusy(false);
    setMsg(error ? { t: error.message, err: true } : { t: 'Magic link sent. Open it on this device.' });
  }
  async function demo() {
    setBusy(true); setMsg(null);
    const { error } = await createClient().auth.signInAnonymously();
    setBusy(false);
    if (error) return setMsg({ t: 'Guest demo is not enabled in Supabase (Authentication → Sign In / Providers → Anonymous). Sign up with email instead.', err: true });
    window.location.href = '/today';
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-4 py-10">
      <div className="text-center">
        <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3c3.5 4 6 6.8 6 10a6 6 0 0 1-12 0c0-3.2 2.5-6 6-10z" /><path d="m9 13 2 2 4-4" /></svg>
        </div>
        <h1 className="text-xl font-bold">MilkTrack</h1>
        <p className="text-sm text-muted">Daily Milk, Water &amp; Newspaper Ledger</p>
      </div>
      <Card className="p-5">
        <form onSubmit={submit}>
          <Field label="Email"><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><input className={inputCls} type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {msg && <p role="alert" className={`mb-3 text-sm ${msg.err ? 'text-no' : 'text-ok'}`}>{msg.t}</p>}
          <Button className="w-full" disabled={busy}>{mode === 'in' ? 'Sign In' : 'Create Account'}</Button>
        </form>
        <div className="mt-3 flex items-center justify-between text-sm">
          <button className="min-h-[44px] font-medium text-brand" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'New vendor? Create account' : 'Have an account? Sign in'}</button>
          <button className="min-h-[44px] font-medium text-brand" onClick={magic}>Send magic link</button>
        </div>
      </Card>
      <Card className="border-brand/30 bg-brand-soft p-4">
        <p className="mb-2 text-sm font-semibold text-brand">Judges &amp; evaluators</p>
        <Button variant="primary" className="w-full" onClick={demo} disabled={busy}>Try Demo — 12 Sample Houses</Button>
        <p className="mt-2 text-xs text-muted">Opens a guest vendor with sample data. No signup needed.</p>
      </Card>
    </main>
  );
}
