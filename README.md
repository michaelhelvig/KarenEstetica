# Karen Estética Canina — Panel de turnos

Next.js 16 (App Router) + Tailwind + Supabase (base, fotos y login). Deploy en Vercel: https://karenesteticacanina.vercel.app

Es un sistema privado: lo único público es `/pago`, adonde vuelve Galiopay, y no muestra datos. El panel está en la raíz del dominio y, sin sesión, lleva a `/login`. `/admin`, la dirección anterior, redirige.

## Puesta en marcha
1. **Base**: en Supabase > SQL Editor ejecutar en orden `sql/schema.sql`, `sql/fichas.sql`, `sql/resumen.sql`, `sql/turnos_fichas.sql`, `sql/abono.sql`, `sql/notificaciones.sql`, `sql/horarios_sabado.sql`, `sql/raza_dos_turnos_abono15.sql`, `sql/telefonos_extra.sql`, `sql/comportamiento_cinco.sql` y `sql/tres_turnos.sql`.
2. **Variables**: `cp .env.example .env.local` y completarlas. En Vercel, las mismas en Settings > Environment Variables.
3. `npm install` y `npm run dev` → http://localhost:3000
4. **Cuenta**: con el email ya puesto en `ADMIN_EMAILS`, entrar y tocar *Crear cuenta*.

## Login
- Entra quien tenga usuario en Supabase Auth **y** su email en `ADMIN_EMAILS`. Sin esa variable no entra nadie.
- `src/proxy.ts` protege las pantallas y renueva la sesión. Cada ruta de `/api/admin` empieza con `denied()` (`src/lib/guard.ts`): 401 sin sesión, 402 con el abono vencido.
- *Crear cuenta* sólo funciona con emails de `ADMIN_EMAILS` que no tengan cuenta. No se manda mail de verificación, así que
  conviene autorizar el email justo antes de que la persona se registre.
- Si se olvidan la clave: borrar el usuario en Supabase > Authentication > Users y volver a crear la cuenta desde el login. No se pierde nada: los turnos y las fichas no dependen del usuario.

## Secciones
- **Calendario** (`/`): calendario con historial, turnos, seña, días cerrados e imagen para estados.
  La seña cobrada se guarda en `deposit_amount` y `paid_at`; sin `paid_at` = sin seña.
  Entran hasta tres turnos por horario (`appointments.seat`, 1 a 3); con uno solo, la imagen para estados ya lo muestra ocupado.
  *Copiar turnos* arma el mensaje que Karen manda cada mañana al grupo del negocio, con los turnos de hoy o del día que elija (`src/lib/agendaMessage.ts`): junta los perritos del mismo dueño y pone "•" si ninguno tiene visitas anteriores.
- **Fichas** (`/fichas`): datos, números extra con nombre, raza, tamaño (opciones en `src/lib/pets.ts`), foto, comportamiento (+++, ++-, ++--, --+, ---) y visitas con foto. Al agendar un turno se piden los mismos datos: si el perrito no tiene ficha, se crea sola; si tiene, se completan y los cambios se guardan en ella, previa confirmación. La foto de la última visita pasa a ser la de perfil.
- **Resumen** (`/resumen`): lo que facturó cada una por día y el total del mes. El equipo está en la tabla `workers`.
- Para sumar otra: agregarla en `SECTIONS` (`src/components/admin/AdminShell.tsx`) y crear su carpeta en `src/app/(panel)`.

## Abono mensual (Galiopay)
Avisa desde 5 días antes, y pasados los días de gracia bloquea el panel hasta que se pague: sólo quedan a la vista los próximos turnos, sin poder editar. La lógica está en `src/lib/subscription.ts`.
- **Variables**: `GALIOPAY_API_KEY` y `GALIOPAY_CLIENT_ID`. Con `GALIOPAY_SANDBOX=true` los pagos son de prueba: nunca dejarla en producción.
- **Encender o apagar**: `subscription.active`. Apagado (o sin las claves) no avisa ni bloquea.
- **Precio, comisiones, primer vencimiento y días de gracia**: también en la tabla `subscription`. Los cambios pueden tardar un minuto.
- **Meses sin pagar**: se cobran de a uno, empezando por el más viejo.
- **Marcar un mes como pago a mano** (transferencia directa, o para perdonarlo):
  ```sql
  insert into subscription_payments (period, paid_at) values ('2027-01', now())
  on conflict (period) do update set paid_at = now();
  ```
- Galiopay avisa en `/api/galiopay`. Si el aviso no llega, el pago se detecta al abrir el panel.
- Si la base falla al consultar el abono, no se bloquea.

## Notificaciones
Se activan en cada dispositivo desde el menú. En iPhone, sólo con la app instalada en la pantalla de inicio.
- **Dispositivo nuevo**: al ingresar desde uno que no está en `known_devices`, les llega a los dispositivos de **esa cuenta** que tengan
  notificaciones. Se reconoce por una cookie: borrar los datos del navegador, o entrar con otro, cuenta como nuevo (en el iPhone, Safari y la app van aparte).
- **Abono**: 5 días antes, el día que vence y el último antes del bloqueo, a **todas** las cuentas. Lo revisa `/api/cron/abono`, que Vercel
  llama una vez por día (`vercel.json`). Vercel no reintenta si falla: el aviso seguro es el cartel del panel.
- **Variables**: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` y `CRON_SECRET` (16 letras y números o más).

## Fotos y velocidad
- Las fotos se comprimen en el navegador (`src/lib/image.ts`): hasta 170 KB la completa y 60 KB la encuadrada.
- `api()` recuerda la última respuesta de cada GET: al volver a una sección se ve al instante y se actualiza por detrás.
- La región de las funciones de Vercel tiene que ser la misma que la del proyecto de Supabase (Settings > Functions).

## Configuración desde Supabase (Table Editor)
- `settings`: hasta cuántos días adelante y con qué anticipación aparecen horarios
  en la imagen para estados.
- `schedule`: horarios por día (0 = domingo … 6 = sábado). Cada fila es un turno, con inicio y fin. Sin filas = no se trabaja (sale tachado). El sábado tiene los suyos.
- `services`: servicios del desplegable.
- `workers`: quiénes aparecen en Resumen. Para sacar a alguien, `active` en false (sus montos se conservan).

## Restos de la etapa con reservas online
Los turnos que entraron por la página se conservan. Por eso siguen existiendo `mp_payment_id` y los estados
`pending`, `expired` y `refund_pending` ("Devolver seña").
