import { isDate } from './dates';

export const SIZES = ['Mini', 'Pequeño', 'Mediano', 'Mediano/Grande', 'Grande'];
/** "Mediano" -> "MED", "Mediano/Grande" -> "MED/GRA" */
export const shortSize = (s: string) => (s === 'Mini' ? 'MINI' : s.split('/').map((x) => x.slice(0, 3).toUpperCase()).join('/'));

export const BEHAVIORS = [
  { value: '+++', label: 'Excelente' },
  { value: '++-', label: 'Bueno' },
  { value: '++--', label: 'Regular' },
  { value: '--+', label: 'Difícil' },
  { value: '---', label: 'Muy malo' },
];

/** Turnos que entran en un mismo horario. El límite también está en la base (sql/tres_turnos.sql). */
export const MAX_SEATS = 3;

/** Otro número de la ficha, además del principal, y de quién es ("Mamá"). */
export type ExtraPhone = { phone: string; name: string };
export const MAX_EXTRA_PHONES = 10;

export type PetFields = {
  name: string; owner_name: string | null; phone: string | null; address: string | null;
  transfer_fee: number | null; size: string | null; behavior: string | null; breed: string | null; extra_phones: ExtraPhone[];
};
export type Pet = PetFields & { id: string; photo_path: string | null };
/** `first_visit`: fecha de su primera visita, o null si todavía no tiene ninguna. */
export type PetSummary = Pick<Pet, 'id' | 'name' | 'owner_name' | 'phone' | 'photo_path' | 'address' | 'extra_phones' | 'size' | 'behavior' | 'breed' | 'transfer_fee'> & { first_visit: string | null };
export type Appt = {
  id: string; pet_name: string; owner_name: string; phone: string; service: string | null; appt_date: string; appt_time: string;
  status: string; deposit_amount: number; paid_at: string | null; mp_payment_id: string | null; pet_id: string | null;
};
export type Visit = { id: string; visit_date: string; amount: number; service: string | null; photo_path: string | null };

/** El nombre del archivo cambia con cada foto nueva, así que el navegador puede guardarlas para siempre sin mostrar una vieja. */
export const photoUrl = (p: { photo_path: string | null }) =>
  p.photo_path ? `/api/admin/photo/${p.photo_path}` : null;

/** Foto de una visita como se encuadró, para el historial. La completa es photoUrl(visita). */
export const visitThumbUrl = (v: Visit) => (v.photo_path ? `/api/admin/photo/${v.photo_path.replace('.jpg', '-recorte.jpg')}` : undefined);

/** Para comparar textos sin importar tildes ni mayúsculas ("Simón" = "simon"). */
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

type PetKey = Pick<Pet, 'id' | 'name' | 'owner_name' | 'phone' | 'extra_phones'>;
const tail = (p: string | null) => (p ?? '').replace(/\D/g, '').slice(-8);

/**
 * Ficha de un turno: la vinculada o, si no tiene, la única con el mismo nombre de perrito y el mismo celular (el principal o uno extra) o dueño.
 * Ante la duda (dos "Luna", o sólo coincide el nombre) devuelve null para que se elija a mano.
 */
export function petOf(a: { pet_id: string | null; pet_name: string; owner_name: string; phone: string }, pets: PetKey[]) {
  if (a.pet_id) return a.pet_id;
  const same = pets.filter((p) => norm(p.name) === norm(a.pet_name)
    && ((tail(a.phone).length === 8 && [p.phone, ...p.extra_phones.map((x) => x.phone)].some((n) => tail(n) === tail(a.phone))) || (!!p.owner_name && norm(p.owner_name) === norm(a.owner_name))));
  return same.length === 1 ? same[0].id : null;
}

/** Ficha que ya existe para lo que se está agendando. Si los dos tienen celular y no coincide ninguno, es otro cliente con los mismos nombres. */
export function findPet(a: { pet_name: string; owner_name: string; phone: string }, pets: PetKey[]) {
  const t = tail(a.phone);
  return petOf({ ...a, pet_id: null }, pets.filter((p) => {
    const own = [p.phone, ...p.extra_phones.map((x) => x.phone)].map(tail).filter((n) => n.length === 8);
    return t.length < 8 || !own.length || own.includes(t);
  }));
}

export const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/** Fecha con formato correcto y que además existe (descarta 2026-02-31). */
export const isRealDate = (s: unknown): s is string => {
  if (!isDate(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** Monto en pesos válido (0 a 99.999.999), o null. */
export const toAmount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e8 ? v : null);

/** Valida lo que llega del formulario de la ficha. */
export function parsePet(b: Record<string, unknown> | null): { fields: PetFields } | { error: string } {
  const text = (k: string, max: number) => String(b?.[k] ?? '').trim().slice(0, max) || null;
  const name = text('name', 60);
  if (!name) return { error: 'Completá el nombre del perrito.' };
  const fee = b?.transfer_fee ?? null;
  if (fee !== null && toAmount(fee) === null) return { error: 'El valor de traslado no es válido.' };
  const behavior = text('behavior', 4);
  if (behavior && !BEHAVIORS.some((x) => x.value === behavior)) return { error: 'El comportamiento no es válido.' };
  const extra_phones: ExtraPhone[] = (Array.isArray(b?.extra_phones) ? b.extra_phones : []).slice(0, MAX_EXTRA_PHONES)
    .map((x) => ({ phone: String(x?.phone ?? '').trim().slice(0, 30), name: String(x?.name ?? '').trim().slice(0, 40) }))
    .filter((x) => x.phone || x.name); // los que quedaron vacíos no se guardan
  const missing = extra_phones.find((x) => !x.phone);
  if (missing) return { error: `Completá el número de ${missing.name}, o quitalo.` };
  return {
    fields: {
      name, behavior, extra_phones, owner_name: text('owner_name', 80), phone: text('phone', 30), address: text('address', 200),
      size: text('size', 30), breed: text('breed', 60), transfer_fee: toAmount(fee),
    },
  };
}
