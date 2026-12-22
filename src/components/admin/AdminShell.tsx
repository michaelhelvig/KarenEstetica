'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import InstallButton from '@/components/InstallButton';
import PushToggle from '@/components/PushToggle';
import { api, btnPrimary, input, UNAUTHORIZED } from '@/lib/adminUi';

// Para sumar una sección nueva al panel: agregarla acá y crear su carpeta en src/app/admin.
const SECTIONS = [
  { href: '/admin', icon: '📅', label: 'Calendario' },
  { href: '/admin/fichas', icon: '🐶', label: 'Fichas' },
];

/** Marco del panel: login, side-bar (menú desplegable en el celular) y la sección elegida. */
export default function AdminShell({ initialAuth, children }: { initialAuth: boolean; children: React.ReactNode }) {
  const [auth, setAuth] = useState(initialAuth);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const isActive = (href: string) => (href === '/admin' ? path === href : path.startsWith(href));

  useEffect(() => {
    const out = () => setAuth(false);
    window.addEventListener(UNAUTHORIZED, out);
    return () => window.removeEventListener(UNAUTHORIZED, out);
  }, []);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  if (!auth) return <Login onDone={() => setAuth(true)} />;

  return (
    <div className="lg:pl-72">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-rose-soft px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-expanded={open} className="h-11 w-11 rounded-xl text-2xl">☰</button>
        <span className="font-display text-xl font-semibold">Karen Estética Canina</span>
      </header>

      {open && <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />}

      <aside className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col gap-6 overflow-y-auto bg-rose-soft p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] transition-[transform,visibility] duration-200 motion-reduce:transition-none lg:visible lg:translate-x-0 ${open ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'}`}>
        <div className="flex items-start justify-between">
          <p className="font-display text-2xl font-extrabold leading-tight">Karen<br />Estética Canina</p>
          <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar menú" className="h-11 w-11 rounded-xl text-xl lg:hidden">✕</button>
        </div>
        <nav aria-label="Secciones" className="space-y-1.5">
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} onClick={() => setOpen(false)} aria-current={isActive(s.href) ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-lg font-semibold transition ${isActive(s.href) ? 'bg-white shadow-sm' : 'hover:bg-white/50'}`}>
              <span aria-hidden>{s.icon}</span>{s.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-4">
          <InstallButton label="Instalar app de turnos" className={btnPrimary} />
          <PushToggle />
          <button type="button" onClick={async () => { await api('/api/admin/login', 'DELETE'); setAuth(false); }} className="px-1 py-2 text-sm underline">Salir</button>
        </div>
      </aside>

      <main className="mx-auto max-w-4xl p-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:p-8">{children}</main>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState('');

  async function login(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try {
      const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pwd }) });
      if (!r.ok) return setErr('Clave incorrecta');
      const { ok } = await (await fetch('/api/admin/login')).json();
      if (ok) onDone();
      else setErr('La clave es correcta pero el navegador no guardó la sesión. Si entrás por http://IP de tu red local, probá con localhost o con https.');
    } catch { setErr('Sin conexión. Probá de nuevo.'); }
  }

  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="font-display text-3xl font-extrabold">Panel de Karen</h1>
      <form onSubmit={login} className="mt-6 space-y-3">
        <input type="password" autoFocus aria-label="Clave" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Clave" className={`${input} w-full`} />
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className="w-full rounded-xl bg-rose py-3 font-display text-lg font-semibold text-white">Entrar</button>
      </form>
    </main>
  );
}
