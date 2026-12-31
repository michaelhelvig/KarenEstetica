'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon, { type IconName } from '@/components/Icon';
import InstallButton from '@/components/InstallButton';
import PushToggle from '@/components/PushToggle';
import { SubscriptionBlocked, SubscriptionNotice, useSubscription } from '@/components/admin/Subscription';
import { api, btnPrimary, PETS_URL, preload, summaryUrl, todayAR, UNAUTHORIZED } from '@/lib/adminUi';
import { useBackClose } from '@/lib/useBackClose';

// Para sumar una sección nueva al panel: agregarla acá y crear su carpeta en src/app/(panel).
const SECTIONS: { href: string; icon: IconName; label: string }[] = [
  { href: '/', icon: 'calendar', label: 'Calendario' },
  { href: '/fichas', icon: 'dog', label: 'Fichas' },
  { href: '/resumen', icon: 'wallet', label: 'Resumen' },
];

const toLogin = () => window.location.replace('/login');
const logout = async () => { await api('/api/admin/login', 'DELETE'); toLogin(); };

/** Marco del panel: side-bar (menú desplegable en el celular) y la sección elegida. */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const isActive = (href: string) => (href === '/' ? path === href : path.startsWith(href));

  useEffect(() => {
    window.addEventListener(UNAUTHORIZED, toLogin); // la sesión venció o se cerró
    return () => window.removeEventListener(UNAUTHORIZED, toLogin);
  }, []);
  useEffect(() => { setOpen(false); }, [path]);
  useBackClose(open, () => setOpen(false));
  // Con la pantalla ya abierta, se traen las otras secciones para que entrar en ellas sea inmediato.
  const onLogin = path === '/login';
  const { sub, refresh } = useSubscription(!onLogin);
  useEffect(() => {
    if (onLogin) return;
    const t = setTimeout(() => ['/api/admin', PETS_URL, summaryUrl(todayAR().slice(0, 7))].forEach(preload), 1000);
    return () => clearTimeout(t);
  }, [onLogin]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  if (onLogin) return children;
  if (sub?.status === 'blocked') return <SubscriptionBlocked sub={sub} refresh={refresh} onLogout={logout} />;

  return (
    <div className="lg:pl-72">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-rose-soft px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-expanded={open} className="grid h-11 w-11 place-items-center rounded-xl"><Icon name="menu" className="h-7 w-7" /></button>
        <span className="font-display text-xl font-semibold">Karen Estética Canina</span>
      </header>

      {open && <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />}

      <aside className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col gap-6 overflow-y-auto bg-rose-soft p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] transition-[transform,visibility] duration-200 motion-reduce:transition-none lg:visible lg:translate-x-0 ${open ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'}`}>
        <div className="flex items-start justify-between">
          <p className="font-display text-2xl font-extrabold leading-tight">Karen<br />Estética Canina</p>
          <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar menú" className="grid h-11 w-11 place-items-center rounded-xl lg:hidden"><Icon name="close" className="h-6 w-6" /></button>
        </div>
        <nav aria-label="Secciones" className="space-y-1.5">
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} onClick={() => setOpen(false)} aria-current={isActive(s.href) ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-lg font-semibold transition ${isActive(s.href) ? 'bg-white shadow-sm' : 'hover:bg-white/50'}`}>
              <Icon name={s.icon} className="h-6 w-6 text-rose-dark" />{s.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-4">
          <PushToggle />
          <InstallButton label="Instalar app de turnos" className={btnPrimary} />
          <button type="button" onClick={logout} className="px-1 py-2 text-sm underline">Salir</button>
        </div>
      </aside>

      <main className="mx-auto max-w-4xl p-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:p-8">
        {(sub?.status === 'soon' || sub?.status === 'grace') && <SubscriptionNotice sub={sub} refresh={refresh} />}
        {children}
      </main>
    </div>
  );
}
