# Karen Estética Canina — Panel de turnos

Next.js 16 (App Router) + Tailwind + Supabase (base, fotos y login). Deploy en Vercel: https://karenesteticacanina.vercel.app

Es un sistema privado: no hay página pública. `/` lleva a `/admin` y, sin sesión, a `/admin/login`.

## Puesta en marcha
1. **Base**: en Supabase > SQL Editor ejecutar `sql/schema.sql` y después `sql/fichas.sql`.
2. **Usuario**: Supabase > Authentication > Users > *Add user* > *Create new user* (con *Auto Confirm User* marcado).
3. **Variables**: `cp .env.example .env.local` y completarlas. En Vercel, las mismas en Settings > Environment Variables.
4. `npm install` y `npm run dev` → http://localhost:3000

## Login
- Entra quien tenga usuario en Supabase Auth **y** su email en `ADMIN_EMAILS`. Sin esa variable no entra nadie.
- `src/proxy.ts` protege las pantallas y renueva la sesión. Cada ruta de `/api/admin` comprueba `isAdmin()` por su cuenta.
- No hay registro ni recuperación por email. Si se olvidan la clave: borrar el usuario en Supabase y crearlo de nuevo
  con el mismo email. No se pierde nada: los turnos y las fichas no dependen del usuario.

## Secciones
- **Calendario** (`/admin`): calendario con historial, turnos, seña, días cerrados e imagen para estados.
  La seña cobrada se guarda en `deposit_amount` y `paid_at`; sin `paid_at` = sin seña.
- **Fichas** (`/admin/fichas`): datos, foto, comportamiento (+++ a ---) y visitas de cada perrito.
- Para sumar otra: agregarla en `SECTIONS` (`src/components/admin/AdminShell.tsx`) y crear su carpeta en `src/app/admin`.

## Configuración desde Supabase (Table Editor)
- `settings`: duración del turno (`slot_minutes`), y hasta cuántos días adelante y con qué anticipación aparecen horarios
  en la imagen para estados.
- `schedule`: horarios por día (0 = domingo … 6 = sábado). Varios rangos por día permitidos. Sin filas = cerrado.
- `services`: servicios del desplegable.

## Restos de la etapa con reservas online
Los turnos que entraron por la página se conservan. Por eso siguen existiendo `mp_payment_id` y los estados
`pending`, `expired` y `refund_pending` ("Devolver seña").
