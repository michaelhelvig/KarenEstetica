import { norm, petOf, type Appt, type PetSummary } from './pets';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const TOGETHER = 60; // minutos: los turnos de un mismo dueño separados por hasta una hora van juntos ("9.00hs/10.00hs")

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** "09:30:00" -> "9.30hs" */
const hour = (t: string) => `${Number(t.slice(0, 2))}.${t.slice(3, 5)}hs`;
const tail = (p: string) => p.replace(/\D/g, '').slice(-8);

/** Mismo nombre de dueño. Si los dos turnos tienen celular y no coincide, son dos personas que se llaman igual. */
const sameOwner = (a: Appt, b: Appt) => norm(a.owner_name) === norm(b.owner_name) && (!a.phone || !b.phone || tail(a.phone) === tail(b.phone));

/**
 * Los turnos de un día como texto, para el grupo del negocio: hora, dirección para el traslado (si está en la ficha), dueño y perritos.
 * "•" antes del dueño: es la primera vez, ninguno de sus perritos tiene visitas anteriores a ese día.
 */
export function agendaMessage(date: string, appts: Appt[], pets: PetSummary[]) {
  const groups: Appt[][] = [];
  const list = appts.filter((a) => a.status !== 'refund_pending').sort((a, b) => a.appt_time.localeCompare(b.appt_time));
  for (const a of list) {
    const g = groups.find((x) => sameOwner(x[0], a) && mins(a.appt_time) - mins(x[x.length - 1].appt_time) <= TOGETHER);
    if (g) g.push(a); else groups.push([a]);
  }
  const blocks = groups.map((g) => {
    const cards = g.map((a) => { const id = petOf(a, pets); return pets.find((p) => p.id === id); });
    const isNew = !cards.some((p) => p?.first_visit && p.first_visit < date);
    return [
      [...new Set(g.map((a) => hour(a.appt_time)))].join('/'),
      ...new Set(cards.flatMap((p) => p?.address?.trim() || [])),
      `${isNew ? '•' : ''}${g[0].owner_name.trim()}`,
      ...g.map((a) => `${a.pet_name.trim()} 🐶`),
    ].join('\n');
  });
  const [, m, d] = date.split('-').map(Number);
  return [`${DIAS[new Date(`${date}T00:00:00Z`).getUTCDay()]} ${d} de ${MESES[m - 1]}`, ...blocks].join('\n\n');
}
