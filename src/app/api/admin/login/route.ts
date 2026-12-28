import { NextResponse } from 'next/server';
import { isAllowedEmail, serverAuthClient } from '@/lib/adminAuth';
import { noticeLogin } from '@/lib/devices';

export const dynamic = 'force-dynamic';
const bad = (error: string, status: number) => NextResponse.json({ error }, { status });

/** POST { email, password } -> inicia sesión con Supabase Auth (la sesión queda en cookies) */
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const email = String(b?.email ?? '').trim();
  const password = String(b?.password ?? '');
  if (!email || !password) return bad('Completá tu email y tu clave.', 400);
  try {
    const auth = (await serverAuthClient()).auth;
    const { data, error } = await auth.signInWithPassword({ email, password });
    if (error?.status === 429) return bad('Demasiados intentos. Esperá unos minutos y probá de nuevo.', 429);
    if (error?.code === 'invalid_credentials') return bad('Email o clave incorrectos.', 401);
    if (error) throw error;
    if (!isAllowedEmail(data.user?.email)) {
      await auth.signOut({ scope: 'local' });
      return bad('Esta cuenta no tiene acceso al panel.', 403);
    }
    await noticeLogin(data.user.email!.toLowerCase(), req.headers.get('user-agent') ?? '');
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[login]', e);
    return bad('No se pudo iniciar sesión. Probá de nuevo en un rato.', 500);
  }
}

/** DELETE -> cierra la sesión sólo en este dispositivo */
export async function DELETE() {
  try {
    await (await serverAuthClient()).auth.signOut({ scope: 'local' });
  } catch (e) {
    console.error('[logout]', e);
  }
  return NextResponse.json({ ok: true });
}
