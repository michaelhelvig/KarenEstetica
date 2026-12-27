'use client';
import { useState } from 'react';
import { btnPrimary, input, label } from '@/lib/adminUi';

export default function Login() {
  const [signup, setSignup] = useState(false); // false: ingresar | true: crear cuenta
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (signup && password !== repeat) return setError('Las dos claves no son iguales.');
    setBusy(true);
    try {
      const r = await fetch(signup ? '/api/admin/signup' : '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (r.ok) return window.location.replace('/admin'); // recarga completa: el servidor ya ve la sesión
      setError((await r.json().catch(() => null))?.error ?? 'Algo salió mal. Probá de nuevo.');
    } catch { setError('Sin conexión. Probá de nuevo.'); }
    setBusy(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-rose-soft p-5">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-3xl bg-white p-6 shadow-xl shadow-ink/10 sm:p-8">
        <div>
          <h1 className="font-display text-3xl font-extrabold leading-tight">Karen<br />Estética Canina</h1>
          <p className="mt-1 text-ink/70">{signup ? 'Creá tu cuenta con el email que te autorizaron.' : 'Ingresá para ver el panel.'}</p>
        </div>
        <div>
          <label className={label} htmlFor="email">Email</label>
          <input id="email" type="email" required autoFocus autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} w-full`} />
        </div>
        <div>
          <label className={label} htmlFor="password">{signup ? 'Elegí una clave' : 'Clave'}{signup && <span className="font-normal text-ink/60"> (8 caracteres o más)</span>}</label>
          <input id="password" type="password" required minLength={signup ? 8 : undefined} maxLength={72} autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} w-full`} />
        </div>
        {signup && (
          <div>
            <label className={label} htmlFor="repeat">Repetí la clave</label>
            <input id="repeat" type="password" required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className={`${input} w-full`} />
          </div>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? 'Un momento…' : signup ? 'Crear cuenta' : 'Ingresar'}</button>
        <p className="text-center text-sm">
          {signup ? '¿Ya tenés cuenta?' : '¿Primera vez?'}{' '}
          <button type="button" onClick={() => { setSignup((s) => !s); setError(''); setPassword(''); setRepeat(''); }} className="py-1 font-semibold underline">{signup ? 'Ingresar' : 'Registrate'}</button>
        </p>
      </form>
    </main>
  );
}
