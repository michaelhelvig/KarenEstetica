import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAllowedEmail, serverAuthClient } from '@/lib/adminAuth';
import { noticeLogin } from '@/lib/devices';

export const dynamic = 'force-dynamic';
const bad = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * POST { email, password } -> crea la cuenta y deja la sesión iniciada.
 * Sólo para emails de ADMIN_EMAILS que todavía no tengan cuenta. Se crea ya confirmada, sin mail de verificación:
 * el correo incluido en Supabase no le escribe a direcciones de afuera del equipo del proyecto.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const email = String(b?.email ?? '').trim().toLowerCase();
  const password = String(b?.password ?? '');
  if (!isAllowedEmail(email)) return bad('Ese email no tiene permiso para usar el panel.', 403);
  if (password.length < 8 || password.length > 72) return bad('La clave tiene que tener entre 8 y 72 caracteres.', 400);
  try {
    const { error } = await db().auth.admin.createUser({ email, password, email_confirm: true });
    if (error?.code === 'email_exists') return bad('Ese email ya tiene una cuenta. Ingresá con tu clave.', 409);
    if (error?.code === 'weak_password') return bad('Esa clave es muy fácil de adivinar. Probá con otra.', 400);
    if (error) throw error;
    const signIn = await (await serverAuthClient()).auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
    await noticeLogin(email, req.headers.get('user-agent') ?? '');
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[signup]', e);
    return bad('No se pudo crear la cuenta. Probá de nuevo en un rato.', 500);
  }
}
