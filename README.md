# Karen Estética Canina — Panel de turnos

Next.js 16 (App Router) + Tailwind + Supabase (base, fotos y login). Deploy en Vercel: https://karenesteticacanina.vercel.app

Es un sistema privado: no hay página pública. `/` lleva a `/admin` y, sin sesión, a `/admin/login`.

## Puesta en marcha
1. **Base**: en Supabase > SQL Editor ejecutar en orden `sql/schema.sql`, `sql/fichas.sql`, `sql/resumen.sql` y `sql/turnos_fichas.sql`.
2. **Variables**: `cp .env.example .env.local` y completarlas. En Vercel, las mismas en Settings > Environment Variables.
3. `npm install` y `npm run dev` → http://localhost:3000
4. **Cuenta**: con el email ya puesto en `ADMIN_EMAILS`, entrar y tocar *Crear cuenta*.

## Login
- Entra quien tenga usuario en Supabase Auth **y** su email en `ADMIN_EMAILS`. Sin esa variable no entra nadie.
- `src/proxy.ts` protege las pantallas y renueva la sesión. Cada ruta de `/api/admin` comprueba `isAdmin()` por su cuenta.
- *Crear cuenta* sólo funciona con emails de `ADMIN_EMAILS` que no tengan cuenta. No se manda mail de verificación, así que
  conviene autorizar el email justo antes de que la persona se registre.
- Si se olvidan la clave: borrar el usuario en Supabase > Authentication > Users y volver a crear la cuenta desde el login. No se pierde nada: los turnos y las fichas no dependen del usuario.

## Secciones
- **Calendario** (`/admin`): calendario con historial, turnos, seña, días cerrados e imagen para estados.
  La seña cobrada se guarda en `deposit_amount` y `paid_at`; sin `paid_at` = sin seña.
- **Fichas** (`/admin/fichas`): datos, foto, comportamiento (+++, -++, +--, ---) y visitas con foto. La foto de la última visita pasa a ser la de perfil.
- **Resumen** (`/admin/resumen`): lo que facturó cada una por día y el total del mes. El equipo está en la tabla `workers`.
- Para sumar otra: agregarla en `SECTIONS` (`src/components/admin/AdminShell.tsx`) y crear su carpeta en `src/app/admin`.

## Fotos y velocidad
- Las fotos se comprimen en el navegador (`src/lib/image.ts`): hasta 170 KB la completa y 60 KB la encuadrada.
- `api()` recuerda la última respuesta de cada GET: al volver a una sección se ve al instante y se actualiza por detrás.
- La región de las funciones de Vercel tiene que ser la misma que la del proyecto de Supabase (Settings > Functions).

## Configuración desde Supabase (Table Editor)
- `settings`: hasta cuántos días adelante y con qué anticipación aparecen horarios
  en la imagen para estados.
- `schedule`: horarios por día (0 = domingo … 6 = sábado). Cada fila es un turno, con inicio y fin. Sin filas = no se trabaja (sale tachado).
- `services`: servicios del desplegable.
- `workers`: quiénes aparecen en Resumen. Para sacar a alguien, `active` en false (sus montos se conservan).

## Restos de la etapa con reservas online
Los turnos que entraron por la página se conservan. Por eso siguen existiendo `mp_payment_id` y los estados
`pending`, `expired` y `refund_pending` ("Devolver seña").
