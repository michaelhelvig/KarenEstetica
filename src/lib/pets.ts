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
  transfer_fee: number | null; size: string | null; weight: number | null; behavior: string | null; breed: string | null; extra_phones: ExtraPhone[]; // weight: en kilos
};
export type Pet = PetFields & { id: string; photo_path: string | null };
/** Fechas de su primera y última visita y de su próximo turno, o null si no tiene. */
export type PetSummary = Pick<Pet, 'id' | 'name' | 'owner_name' | 'phone' | 'photo_path' | 'address' | 'extra_phones' | 'size' | 'weight' | 'behavior' | 'breed' | 'transfer_fee'> & { first_visit: string | null; last_visit: string | null; next_appt: string | null };
export type Appt = {
  id: string; pet_name: string; owner_name: string; phone: string; service: string | null; appt_date: string; appt_time: string;
  status: string; deposit_amount: number; paid_at: string | null; mp_payment_id: string | null; pet_id: string | null;
};
/** `amount` es el precio del servicio. `counted`: si suma en el Resumen (las cargadas antes de que se sumara solo, no). */
export type Visit = {
  id: string; visit_date: string; amount: number; products: number; transport: number; worker_id: number | null; counted: boolean;
  service: string | null; photo_path: string | null;
};
/** Visita como la necesita el turno de ese día: cuánto se cobró y quién lo bañó. */
export type VisitDay = Pick<Visit, 'visit_date' | 'amount' | 'products' | 'transport'> & { pet_id: string; worker: { name: string } | null };
export const VISIT_FIELDS = 'id,visit_date,amount,products,transport,worker_id,counted,service,photo_path';
export type Worker = { id: number; name: string; active: boolean };
/** Todo lo que se cobró en una visita. */
export const visitTotal = (v: Pick<Visit, 'amount' | 'products' | 'transport'>) => Number(v.amount) + Number(v.products) + Number(v.transport);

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

/** Descarta las fichas de otros clientes: si los dos tienen celular y no coincide ninguno, no es el mismo. */
export function samePhone<T extends PetKey>(phone: string, pets: T[]) {
  const t = tail(phone);
  return pets.filter((p) => {
    const own = [p.phone, ...p.extra_phones.map((x) => x.phone)].map(tail).filter((n) => n.length === 8);
    return t.length < 8 || !own.length || own.includes(t);
  });
}

/** Ficha que ya existe para lo que se está agendando. */
export const findPet = (a: { pet_name: string; owner_name: string; phone: string }, pets: PetKey[]) => petOf({ ...a, pet_id: null }, samePhone(a.phone, pets));

/** Junta los perritos del mismo dueño: mismo nombre de dueño y algún celular en común. Los demás quedan solos. */
export function byOwner<T extends PetKey>(pets: T[]): T[][] {
  const phones = (p: T) => [p.phone, ...p.extra_phones.map((x) => x.phone)].map(tail).filter((n) => n.length === 8);
  const same = (a: T, b: T) => !!a.owner_name && !!b.owner_name && norm(a.owner_name) === norm(b.owner_name) && phones(a).some((n) => phones(b).includes(n));
  let groups: T[][] = [];
  for (const p of pets) {
    const mine = groups.filter((g) => g.some((x) => same(x, p)));
    groups = [...groups.filter((g) => !mine.includes(g)), [...mine.flat(), p]];
  }
  return groups.map((g) => g.sort((a, b) => a.name.localeCompare(b.name, 'es')));
}

/** Primero los que tienen turno, del más cercano al más lejano; después los que vinieron hace menos, y al final los que nunca vinieron. */
export const byVisit = (dogs: PetSummary[]) => [...dogs].sort((a, b) =>
  (a.next_appt ?? '9').localeCompare(b.next_appt ?? '9') || (b.last_visit ?? '').localeCompare(a.last_visit ?? ''));

export const isUuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/** Fecha con formato correcto y que además existe (descarta 2026-02-31). */
export const isRealDate = (s: unknown): s is string => {
  if (!isDate(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** Monto en pesos válido (0 a 99.999.999), o null. */
export const toAmount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e8 ? v : null);

/** Peso máximo que se acepta, en kilos. El límite también está en la base (sql/peso.sql). */
const MAX_WEIGHT = 150;

/** Valida lo que llega del formulario de la ficha. */
export function parsePet(b: Record<string, unknown> | null): { fields: PetFields } | { error: string } {
  const text = (k: string, max: number) => String(b?.[k] ?? '').trim().slice(0, max) || null;
  const name = text('name', 60);
  if (!name) return { error: 'Completá el nombre del perrito.' };
  const fee = b?.transfer_fee ?? null;
  if (fee !== null && toAmount(fee) === null) return { error: 'El valor de traslado no es válido.' };
  const weight = b?.weight ?? null;
  if (weight !== null && !(typeof weight === 'number' && weight >= 0.01 && weight <= MAX_WEIGHT)) return { error: `El peso no es válido. Tiene que ser en kilos, hasta ${MAX_WEIGHT}.` };
  const behavior = text('behavior', 4);
  if (behavior && !BEHAVIORS.some((x) => x.value === behavior)) return { error: 'El comportamiento no es válido.' };
  const extra_phones: ExtraPhone[] = (Array.isArray(b?.extra_phones) ? b.extra_phones : []).slice(0, MAX_EXTRA_PHONES)
    .map((x) => ({ phone: String(x?.phone ?? '').trim().slice(0, 30), name: String(x?.name ?? '').trim().slice(0, 40) }))
    .filter((x) => x.phone || x.name); // los que quedaron vacíos no se guardan
  const missing = extra_phones.find((x) => !x.phone);
  if (missing) return { error: `Completá el número de ${missing.name}, o quitalo.` };
  return {
    fields: {
      name, behavior, extra_phones, weight: weight === null ? null : Math.round(weight * 100) / 100, owner_name: text('owner_name', 80), phone: text('phone', 30), address: text('address', 200),
      size: text('size', 30), breed: text('breed', 60), transfer_fee: toAmount(fee),
    },
  };
}
