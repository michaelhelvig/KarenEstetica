/** Lo que se factura y no es de ninguna en particular. */
export const EXTRAS = ['products', 'transport'] as const;
/** De quién (id de workers) o de qué es un monto. */
export type Who = number | (typeof EXTRAS)[number];
/** Lo facturado un día. `auto`: lo que suman las visitas. `manual`: lo agregado a mano, que se suma arriba (negativo si se corrigió para abajo). */
export type Entry = { day: string; who: Who; auto: number; manual: number };

/** Nunca baja de cero, aunque se borre una visita después de corregir el monto a mano. */
export const totalOf = (e: Entry) => Math.max(0, e.auto + e.manual);
