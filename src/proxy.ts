import { NextResponse, type NextRequest } from 'next/server';
import { authClient, hasAccess } from '@/lib/adminAuth';

const LOGIN = '/login';

/** Corre antes de cada pantalla del panel: renueva la sesión y manda al login a quien no la tenga. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  let ok = false;
  try {
    ok = await hasAccess(authClient({
      getAll: () => req.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => res.headers.set(k, v));
      },
    }));
  } catch (e) {
    console.error('[auth]', e); // sin configuración o sin conexión con Supabase: se trata como sin sesión
  }

  const onLogin = req.nextUrl.pathname === LOGIN;
  if (ok !== onLogin) return res;
  const redirect = NextResponse.redirect(new URL(ok ? '/' : LOGIN, req.url));
  res.cookies.getAll().forEach((c) => redirect.cookies.set(c)); // no perder la sesión recién renovada
  return redirect;
}

// Las rutas /api/admin se protegen solas con isAdmin(). El manifest queda afuera porque el navegador lo pide sin cookies.
// /pago es la única pantalla pública. Todo lo que no esté en esta lista pide sesión.
export const config = { matcher: ['/((?!api/|_next/|icons/|pago$|sw\\.js$|manifest\\.webmanifest$|favicon\\.ico$).*)'] };
