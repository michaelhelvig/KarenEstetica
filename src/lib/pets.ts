import { isDate } from './dates';

export const SIZES = ['Chico', 'Mediano', 'Grande'];

export const BEHAVIORS = [
  { value: '+++', label: 'Muy bueno' },
  { value: '++', label: 'Bueno' },
  { value: '+', label: 'Bastante bueno' },
  { value: '-', label: 'Un poco difícil' },
  { value: '--', label: 'Malo' },
  { value: '---', label: 'Muy malo' },
];

export type PetFields = {
  name: string; owner_name: string | null; phone: string | null; address: string | null;
  transfer_fee: number | null; size: string | null; behavior: string | null;
};
export type Pet = PetFields & { id: string; photo_path: string | null };
export type PetSummary = Pick<Pet, 'id' | 'name' | 'owner_name' | 'phone' | 'photo_path'>;
export type Visit = { id: string; visit_date: string; amount: number; service: string | null };

/** El nombre del archivo cambia con cada foto nueva, así que sirve para que el navegador no muestre una vieja. */
export const photoUrl = (p: { id: string; photo_path: string | null }) =>
  p.photo_path ? `/api/admin/pets/${p.id}/photo?v=${encodeURIComponent(p.photo_path)}` : null;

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
  const behavior = text('behavior', 3);
  if (behavior && !BEHAVIORS.some((x) => x.value === behavior)) return { error: 'El comportamiento no es válido.' };
  return {
    fields: {
      name, behavior, owner_name: text('owner_name', 80), phone: text('phone', 30), address: text('address', 200),
      size: text('size', 30), transfer_fee: toAmount(fee),
    },
  };
}
