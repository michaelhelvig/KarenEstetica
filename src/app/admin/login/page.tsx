'use client';
import { useState } from 'react';
import { btnPrimary, input, label } from '@/lib/adminUi';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (r.ok) return window.location.replace('/admin'); // recarga completa: el servidor ya ve la sesión
      setError((await r.json().catch(() => null))?.error ?? 'No se pudo iniciar sesión. Probá de nuevo.');
    } catch { setError('Sin conexión. Probá de nuevo.'); }
    setBusy(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-rose-soft p-5">
      <form onSubmit={login} className="w-full max-w-sm space-y-5 rounded-3xl bg-white p-6 shadow-xl shadow-ink/10 sm:p-8">
        <div>
          <h1 className="font-display text-3xl font-extrabold leading-tight">Karen<br />Estética Canina</h1>
          <p className="mt-1 text-ink/70">Ingresá para ver el panel.</p>
        </div>
        <div>
          <label className={label} htmlFor="email">Email</label>
          <input id="email" type="email" required autoFocus autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} w-full`} />
        </div>
        <div>
          <label className={label} htmlFor="password">Clave</label>
          <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} w-full`} />
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </main>
  );
}
