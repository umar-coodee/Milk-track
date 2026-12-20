'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart3, ClipboardCheck, ReceiptText, SlidersHorizontal, Users } from 'lucide-react';
import { flushQueue, queueSize } from '@/lib/client';

const TABS = [
  { href: '/today', label: 'Today', Icon: ClipboardCheck },
  { href: '/customers', label: 'Customers', Icon: Users },
  { href: '/bills', label: 'Bills', Icon: ReceiptText },
  { href: '/reports', label: 'Reports', Icon: BarChart3 },
  { href: '/settings', label: 'More', Icon: SlidersHorizontal },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [queued, setQueued] = useState(0);
  useEffect(() => {
    const upd = () => setQueued(queueSize());
    const online = () => { flushQueue().then(upd); };
    upd();
    window.addEventListener('mt-queue', upd);
    window.addEventListener('online', online);
    if (navigator.onLine) online();
    return () => { window.removeEventListener('mt-queue', upd); window.removeEventListener('online', online); };
  }, []);
  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-nav md:max-w-3xl">
      {queued > 0 && (
        <div className="sticky top-0 z-40 bg-hold-bg px-4 py-2 text-center text-xs font-semibold text-hold">Offline — {queued} queued. They will sync automatically.</div>
      )}
      {children}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom,0px)]" aria-label="Main">
        <ul className="mx-auto flex h-16 max-w-md md:max-w-3xl">
          {TABS.map(({ href, label, Icon }) => {
            const active = path === href || path.startsWith(href + '/');
            return (
              <li key={href} className="flex-1">
                <Link href={href} className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? 'text-brand' : 'text-muted'}`} aria-current={active ? 'page' : undefined}>
                  <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />{label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
