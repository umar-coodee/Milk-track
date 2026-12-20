'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Button({ variant = 'primary', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'ghost' | 'wa' | 'danger' }) {
  const v = {
    primary: 'bg-brand text-white hover:bg-brand-hover',
    outline: 'border border-line bg-white text-ink hover:bg-wait-bg',
    ghost: 'text-brand hover:bg-brand-soft',
    wa: 'bg-wa text-white hover:opacity-90',
    danger: 'bg-no text-white hover:opacity-90',
  }[variant];
  return <button {...p} className={`min-h-[44px] rounded-xl px-4 text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition ${v} ${className}`} />;
}

export function Card({ className = '', ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={`rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`} />;
}

const PILL: Record<string, string> = {
  delivered: 'bg-ok-bg text-ok', adjusted_extra: 'bg-extra-bg text-extra', skipped_customer: 'bg-no-bg text-no', skipped_vendor: 'bg-no-bg text-no',
  paused_vacation: 'bg-hold-bg text-hold', pending: 'bg-wait-bg text-wait', preview: 'bg-wait-bg text-wait', issued: 'bg-extra-bg text-extra',
  partially_paid: 'bg-hold-bg text-hold', paid: 'bg-ok-bg text-ok', open: 'bg-no-bg text-no', brand: 'bg-brand-soft text-brand',
};
const LABEL: Record<string, string> = {
  delivered: 'Delivered', adjusted_extra: 'Extra', skipped_customer: 'Cust. skip', skipped_vendor: 'Skipped', paused_vacation: 'Vacation', pending: 'Pending',
  preview: 'Draft', issued: 'Issued', partially_paid: 'Partial', paid: 'Paid', open: 'Open',
};
export function Pill({ kind, children }: { kind: string; children?: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${PILL[kind] ?? PILL.pending}`}>{children ?? LABEL[kind] ?? kind}</span>;
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet-up flex max-h-[92vh] w-full max-w-md flex-col rounded-t-3xl bg-white sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line sm:hidden" />
        <div className="flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-wait-bg"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line p-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-[13px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
export const inputCls = 'h-11 w-full rounded-xl border border-line bg-white px-3 text-[15px] outline-none focus:border-brand';

export function Stepper({ value, step, onChange, min = 0, unit }: { value: number; step: number; onChange: (v: number) => void; min?: number; unit?: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.round(v * 100) / 100));
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Decrease" onClick={() => set(value - step)} className="grid h-11 w-11 place-items-center rounded-xl border border-line text-xl font-semibold">−</button>
      <div className="num min-w-[64px] text-center text-lg font-bold">{Number(value.toFixed(2))}{unit ? <span className="ml-1 text-xs font-medium text-muted">{unit}</span> : null}</div>
      <button type="button" aria-label="Increase" onClick={() => set(value + step)} className="grid h-11 w-11 place-items-center rounded-xl border border-line text-xl font-semibold">+</button>
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden><rect x="10" y="12" width="36" height="34" rx="8" stroke="#0f766e" strokeWidth="2" /><path d="M18 24h20M18 32h12" stroke="#0f766e" strokeWidth="2" strokeLinecap="round" /></svg>
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-xs text-sm text-muted">{hint}</p>}
      {action}
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3500); return () => clearTimeout(t); }, [msg]);
  const node = msg ? (
    <div role="status" className={`fixed bottom-24 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg ${msg.kind === 'err' ? 'bg-no' : 'bg-ink'}`}>{msg.text}</div>
  ) : null;
  return { toast: (text: string, kind: 'ok' | 'err' = 'ok') => setMsg({ text, kind }), node };
}

export function Spinner() { return <div className="grid place-items-center py-16 text-sm text-muted">Loading…</div>; }
