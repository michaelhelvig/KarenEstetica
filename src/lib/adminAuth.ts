import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';
import { cookies } from 'next/headers';

/**
 * Cliente de Supabase Auth atado a las cookies de quien hace el pedido. Sólo se usa para la sesión:
 * los datos se leen con db() (service_role), siempre después de comprobar isAdmin().
 */
export function authClient(cookieMethods: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_PUBLISHABLE_KEY');
  return createServerClient(url, key, {
    cookies: cookieMethods,
    // httpOnly: el navegador nunca lee la sesión. secure sólo en Vercel, para poder probar en http://localhost.
    cookieOptions: { httpOnly: true, sameSite: 'lax', path: '/', secure: !!process.env.VERCEL },
  });
}

/** Cliente para rutas API y componentes de servidor. */
export async function serverAuthClient() {
  const store = await cookies();
  return authClient({
    getAll: () => store.getAll(),
    setAll: (list) => {
      try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* en un Server Component no se pueden escribir: lo hace proxy.ts */ }
    },
  });
}

/**
 * Emails que pueden entrar (ADMIN_EMAILS, separados por coma). Tener una cuenta en Supabase no alcanza:
 * si el proyecto permite registrarse, cualquiera podría crearse una. Sin la variable, no entra nadie.
 */
export function isAllowedEmail(email: unknown) {
  const allowed = (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return typeof email === 'string' && allowed.includes(email.toLowerCase());
}

/** Comprueba la firma de la sesión (y la renueva si venció) y que el email esté autorizado. */
export async function hasAccess(client: ReturnType<typeof authClient>) {
  const { data } = await client.auth.getClaims();
  return isAllowedEmail(data?.claims?.email);
}

/** Email de quien tiene la sesión, o null. */
export async function sessionEmail() {
  const { data } = await (await serverAuthClient()).auth.getClaims();
  const email = data?.claims?.email;
  return isAllowedEmail(email) ? String(email).toLowerCase() : null;
}

/** ¿Hay sesión válida? Las rutas de /api/admin usan denied() (lib/guard.ts), que comprueba esto y el abono. */
export async function isAdmin() {
  try {
    return await hasAccess(await serverAuthClient());
  } catch (e) {
    console.error('[auth]', e);
    return false;
  }
}
