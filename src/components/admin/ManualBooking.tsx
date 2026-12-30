'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { api, btnGhost, btnPrimary, digits, fmt, input, kilos, label, money, thousands, todayAR } from '@/lib/adminUi';
import { minus } from './Behavior';
import DateField from './DateField';
import type { DayInfo } from './MonthCalendar';
import TimeField from './TimeField';
import PetInputs, { draftOf, petBody, type PetDraft } from './PetInputs';
import PetPicker from './PetPicker';
import { useConfirm } from './useConfirm';
import { byVisit, findPet, MAX_SEATS, norm, samePhone, type Appt, type PetSummary } from '@/lib/pets';

export type Slot = { time: string; end: string };
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const field = `${input} w-full`;
/** Lo que se completa solo al reconocer una ficha. */
const DETAILS = ['phone', 'extra_phones', 'address', 'fee', 'size', 'weight', 'breed', 'behavior'] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Sin espacios de más ni números extra vacíos, para comparar como se va a guardar. */
function clean(d: PetDraft) {
  const b = petBody(d);
  return { ...b, phone: b.phone.trim(), address: b.address.trim(), breed: b.breed.trim(), owner_name: b.owner_name.trim(),
    extra_phones: b.extra_phones.map((x) => ({ phone: x.phone.trim(), name: x.name.trim() })).filter((x) => x.phone || x.name) };
}
const LABELS: Record<string, string> = { owner_name: 'Dueño', phone: 'Celular', extra_phones: 'Otros números', address: 'Dirección', transfer_fee: 'Traslado', size: 'Tamaño', weight: 'Peso', breed: 'Raza', behavior: 'Comportamiento' };
/** Un dato de la ficha, para leerlo en el aviso de cambios. */
function shown(d: PetDraft, k: string) {
  const b = clean(d);
  if (k === 'extra_phones') return b.extra_phones.map((x) => (x.name ? `${x.phone} (${x.name})` : x.phone)).join(', ');
  if (k === 'transfer_fee') return b.transfer_fee === null ? '' : money(b.transfer_fee);
  if (k === 'weight') return b.weight === null ? '' : kilos(b.weight);
  return k === 'behavior' ? minus(b.behavior) : String(b[k as keyof typeof b] ?? '');
}

/** Mismo dueño y mismo nombre de perrito: sólo se distinguen por la foto y los demás datos. */
const twins = (p: { name: string; owner_name: string | null }, pets: PetSummary[]) => pets.filter((x) => norm(x.name) === norm(p.name) && norm(x.owner_name ?? '') === norm(p.owner_name ?? ''));

/** Campos de la ficha (con el nombre que usa la API) que se cambiaron al agendar. Los nombres se corrigen sólo desde la ficha, salvo un dueño que faltaba. */
function changesOf(d: PetDraft, p: PetSummary) {
  const now = clean(d), old = clean(draftOf(p));
  return (Object.keys(now) as (keyof typeof now)[]).filter((k) => k !== 'name' && (k !== 'owner_name' || !p.owner_name) && !same(now[k], old[k]));
}

/** Ventana para agendar un turno a mano (los que Karen arregla por WhatsApp, teléfono o en el local). */
export default function ManualBooking({ initialDate, services, schedule, byDate, pets, info, off, closed, onClose, onSaved }: {
  initialDate: string; services: string[]; schedule: Slot[][]; byDate: Record<string, Appt[]>; pets: PetSummary[] | null;
  info: DayInfo; off: number[]; closed: Record<string, string[]>; onClose: () => void; onSaved: (a: Appt, warning: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<PetDraft>(() => draftOf());
  const [pet, setPet] = useState<PetSummary | null>(null); // ficha reconocida: el turno queda vinculado y no se sugieren más
  const [filled, setFilled] = useState<{ from: PetSummary; keys: (keyof PetDraft)[] } | null>(null); // lo que se completó solo, para sacarlo si al final era otro perrito
  const [forceNew, setForceNew] = useState(false); // avisó que no es el perrito reconocido
  const [picking, setPicking] = useState<PetSummary[] | null>(null); // fichas para preguntar, de a una, si es ese perrito
  const [service, setService] = useState(services[0] ?? '');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [custom, setCustom] = useState(false);
  const [deposit, setDeposit] = useState<boolean | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [ask, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);

  // Los horarios salen de lo que el calendario ya tiene cargado. Si justo se ocupó desde otro dispositivo, avisa al guardar.
  const day = {
    slots: schedule[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? [],
    taken: (byDate[date] ?? []).filter((a) => a.status !== 'refund_pending').map((a) => ({ time: a.appt_time.slice(0, 5), pet: a.pet_name, owner: a.owner_name })),
    closed: info.blocked.has(date),
    shut: closed[date] ?? [], // horarios sueltos cerrados
  };

  // Sugiere fichas con lo que se va escribiendo del dueño, del perrito o de los dos. Las que se llaman igual van en una sola sugerencia.
  const matches = (draft.owner_name.trim() || draft.name.trim()) && !pet
    ? (pets ?? []).filter((p) => norm(p.owner_name ?? '').includes(norm(draft.owner_name)) && norm(p.name).includes(norm(draft.name)))
      .filter((p, i, all) => all.indexOf(twins(p, all)[0]) === i).slice(0, 6) : [];
  // Más de una ficha con lo que se escribió: hay que elegir cuál es, para no crear una repetida.
  const unclear = !pet && !forceNew && draft.owner_name.trim() && draft.name.trim() ? samePhone(draft.phone, twins(draft, pets ?? [])) : [];
  const changed = pet ? changesOf(draft, pet) : [];

  /** Saca de lo escrito lo que se había completado solo con los datos de una ficha y nadie tocó. */
  function unfill(d: PetDraft, keys: readonly (keyof PetDraft)[] = DETAILS): PetDraft {
    if (!filled) return d;
    const old = draftOf(filled.from), empty = draftOf();
    return { ...d, ...Object.fromEntries(keys.filter((k) => filled.keys.includes(k) && same(d[k], old[k])).map((k) => [k, empty[k]])) };
  }
  /** Completa con los datos de la ficha. Lo que ya estaba escrito queda, salvo que la ficha se haya elegido a mano (`all`). */
  function link(before: PetDraft, p: PetSummary, all: boolean) {
    const d = unfill(before), own = draftOf(p);
    const keys = DETAILS.filter((k) => own[k].length && (all || k === 'phone' || !d[k].length));
    setDraft({ ...d, ...Object.fromEntries(keys.map((k) => [k, own[k]])) }); setFilled({ from: p, keys: [...keys] }); setPet(p); setForceNew(false);
  }
  const use = (p: PetSummary) => link({ ...draft, name: p.name, owner_name: p.owner_name ?? draft.owner_name }, p, true);
  /** Ninguna de las fichas que se mostraron: queda con esos nombres, como perrito nuevo. */
  function useNew(p: PetSummary) { setDraft({ ...unfill(draft), name: p.name, owner_name: p.owner_name ?? draft.owner_name }); setPet(null); setFilled(null); setForceNew(true); }
  function notThis() { setDraft(unfill(draft)); setPet(null); setFilled(null); setForceNew(true); }

  function change(c: Partial<PetDraft>) {
    let d = { ...draft, ...c };
    const from = filled?.from, renamed = c.name !== undefined || c.owner_name !== undefined;
    const otherOwner = c.owner_name !== undefined && !!from?.owner_name && norm(c.owner_name) !== norm(from.owner_name);
    const otherPet = c.name !== undefined && !!from && norm(c.name) !== norm(from.name);
    const linked = pet && !otherOwner && !otherPet;
    if (!linked && (renamed || (c.phone !== undefined && !forceNew))) {
      const id = findPet({ pet_name: d.name, owner_name: d.owner_name, phone: d.phone }, pets ?? []);
      const found = pets?.find((p) => p.id === id);
      if (found) return link(d, found, false);
    }
    if (otherOwner || otherPet) { // ya no es esa ficha; si sólo cambió el perrito, los datos del dueño sirven igual
      d = unfill(d, otherOwner ? DETAILS : ['size', 'weight', 'breed', 'behavior']);
      if (otherOwner) setFilled(null);
      setPet(null);
    }
    if (renamed) setForceNew(false);
    setDraft(d);
  }
  const inSlot = (t: string, s?: Slot) => !!s && t >= s.time && t < s.end;
  const takenIn = (s: Slot) => day.taken.filter((x) => inSlot(x.time, s));
  const noGrid = day.closed || day.slots.length === 0;
  const showCustom = custom || noGrid;
  const sharing = !showCustom && time ? takenIn(day.slots.find((s) => s.time === time)!) : []; // con quién comparte el horario elegido
  // Con hora a mano se avisa si cae en el mismo turno que otro perrito, o a menos de media hora.
  const clash = showCustom && time
    ? day.taken.find((x) => inSlot(x.time, day.slots.find((s) => inSlot(time, s))) || Math.abs(mins(x.time) - mins(time)) < 30) : undefined;

  const shutSlot = showCustom && time ? day.slots.find((s) => inSlot(time, s) && day.shut.includes(s.time)) : undefined;

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (!time) return setError('Elegí un horario.');
    if (deposit === null) return setError('Indicá si abonó la seña: SI o NO.');
    if (deposit && !Number(depositAmount)) return setError('Completá cuánto dejó de seña.');
    if (unclear.length > 1) return setPicking(byVisit(unclear));
    if (pet && changed.length && !(await ask({
      title: `Modificaste la ficha de ${pet.name}`, yes: 'Sí, agendar', no: 'Volver', safe: true,
      text: <>
        {changed.map((k) => (
          <span key={k} className="mb-2 block break-words rounded-xl bg-blush px-3 py-2 text-left text-sm">
            <b className="block font-semibold text-ink">{LABELS[k]}</b>
            {shown(draftOf(pet), k) || 'Sin cargar'} → <b className="font-semibold text-ink">{shown(draft, k) || 'Sin cargar'}</b>
          </span>
        ))}
        ¿Querés agendar el turno y guardar {changed.length === 1 ? 'este cambio' : 'estos cambios'} en la ficha?
      </>,
    }))) return;
    setBusy(true);
    const r = await api<{ appointment: Appt; warning: string | null }>('/api/admin/appointments', 'POST', {
      petId: pet?.id ?? null, petName: draft.name, ownerName: draft.owner_name, phone: draft.phone, pet: petBody(draft), changed, newPet: forceNew, service, date, time, deposit: deposit ? Number(depositAmount) : null,
    });
    setBusy(false);
    if (r.error !== null) return setError(r.error);
    onSaved(r.data.appointment, r.data.warning);
  }

  return (
    <>
    <dialog ref={dialog} onClose={onClose} aria-labelledby="mb-title"
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg rounded-3xl bg-white p-5 text-ink shadow-2xl backdrop:bg-ink/40 sm:p-7">
      <form onSubmit={save} className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="mb-title" className="font-display text-2xl font-semibold">Agendar turno</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar" className="grid h-11 w-11 place-items-center rounded-xl"><Icon name="close" className="h-6 w-6" /></button>
        </div>

        <PetInputs booking value={draft} onChange={change}>
          {matches.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink/60">Usar ficha:</span>
              {matches.map((p) => {
                const all = twins(p, pets ?? []);
                return (
                  <button key={p.id} type="button" onClick={() => setPicking(byVisit(all))}
                    className="rounded-full bg-rose-soft px-3 py-1.5 font-semibold">{p.owner_name ? `${p.owner_name} · ` : ''}{p.name}{all.length > 1 && ` (${all.length})`}</button>
                );
              })}
            </div>
          )}
          {pet ? (
            <div role="status" className="rounded-xl bg-green-100 px-3 py-2 text-sm text-green-900">
              <p><b className="font-semibold">Ficha reconocida: {pet.owner_name ? `${pet.owner_name} · ` : ''}{pet.name}.</b> {changed.length ? 'Lo que cambiaste también se va a guardar en su ficha.' : 'Completamos los datos que ya tenía guardados.'}</p>
              <button type="button" onClick={notThis} className="py-1 font-semibold underline">No es este perrito</button>
            </div>
          ) : unclear.length > 1 ? (
            <div role="status" className="rounded-xl bg-yellow-100 px-3 py-2 text-sm text-yellow-900">
              <p><b className="font-semibold">Hay {unclear.length} fichas con estos nombres.</b> Elegí cuál es el perrito.</p>
              <button type="button" onClick={() => setPicking(byVisit(unclear))} className="py-1 font-semibold underline">Ver las fichas</button>
            </div>
          ) : pets && draft.owner_name.trim() && draft.name.trim() && (
            <p role="status" className="rounded-xl bg-yellow-100 px-3 py-2 text-sm text-yellow-900"><b className="font-semibold">{forceNew ? 'Es un perrito nuevo.' : 'Este perrito todavía no tiene ficha.'}</b> Al agendar se va a crear una ficha nueva con estos datos.</p>
          )}
        </PetInputs>
        <div className="grid gap-4 sm:grid-cols-2">
          {services.length > 0 && (
            <div>
              <label className={label} htmlFor="mb-svc">Servicio</label>
              <select id="mb-svc" value={service} onChange={(e) => setService(e.target.value)} className={field}>
                {services.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          )}
          <div className="sm:col-span-2">
            <DateField label="Fecha" value={date} min={todayAR()} info={info} off={off} onChange={(d) => { setError(''); setTime(''); setDate(d); }} />
          </div>
        </div>

        <fieldset>
          <legend className={label}>Horario</legend>
          {noGrid && <p className="mb-2 text-sm text-ink/70">El {fmt(date)} {day.closed ? 'está marcado como cerrado' : 'no hay horario de atención'}. Si igual lo querés agendar, elegí la hora.</p>}
          {!showCustom && (
            <div className="grid grid-cols-4 gap-2">
              {day.slots.map((s) => {
                const t = s.time, who = takenIn(s), shut = day.shut.includes(t), full = shut || who.length >= MAX_SEATS;
                return (
                  <button key={t} type="button" disabled={full} aria-pressed={time === t} title={who.length ? `Agendado: ${who.map((x) => `${x.owner} (${x.pet})`).join(' y ')}` : undefined} onClick={() => setTime(t)}
                    className={`rounded-xl border-2 py-2.5 font-semibold transition ${time === t ? 'border-rose bg-rose text-white' : full ? 'border-transparent bg-ink/5 text-ink/40' : who.length ? 'border-yellow-200 bg-yellow-200 hover:border-rose' : 'border-rose/30 hover:border-rose'}`}>
                    <span className={`block leading-tight ${full ? 'line-through' : ''}`}>{t}</span>{(shut || who.length > 0) && <span className="block text-[11px] font-semibold leading-tight">{shut ? 'Cerrado' : full ? 'Lleno' : who.length === 1 ? '1 turno' : `${who.length} turnos`}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {showCustom && <TimeField label="Hora del turno" value={time} onChange={setTime} />}
          {sharing.length > 0 && <p className="mt-2 text-sm font-semibold text-amber-700">A esa hora ya {sharing.length === 1 ? 'está' : 'están'} {sharing.map((x) => `${x.owner} (${x.pet})`).join(' y ')}. Este sería el {sharing.length === 1 ? 'segundo' : 'tercer'} turno.</p>}
          {shutSlot && <p className="mt-2 text-sm font-semibold text-amber-700">Ese horario está cerrado. Igual lo podés agendar.</p>}
          {clash && <p className="mt-2 text-sm font-semibold text-amber-700">Se superpone con el turno de {clash.owner}, con {clash.pet} ({clash.time}).</p>}
          {!noGrid && (
            <button type="button" onClick={() => { setCustom((c) => !c); setTime(''); }} className="mt-2 block py-1 text-sm underline">
              {custom ? 'Ver los horarios habituales' : 'Poner otro horario'}
            </button>
          )}
        </fieldset>

        <fieldset>
          <legend className={label}>¿Abonó la seña?</legend>
          <div className="grid grid-cols-2 gap-2">
            {([[true, 'SI'], [false, 'NO']] as const).map(([v, text]) => (
              <button key={text} type="button" aria-pressed={deposit === v} onClick={() => setDeposit(v)}
                className={`rounded-xl border-2 py-2.5 font-semibold transition ${deposit === v ? (v ? 'border-green-700 bg-green-700 text-white' : 'border-ink bg-ink text-white') : 'border-ink/15 hover:border-ink/30'}`}>{text}</button>
            ))}
          </div>
          {deposit && (
            <div className="mt-3">
              <label className={label} htmlFor="mb-deposit">¿Cuánto dejó? ($)</label>
              <input id="mb-deposit" autoFocus inputMode="numeric" autoComplete="off" value={thousands(depositAmount)} onChange={(e) => setDepositAmount(digits(e.target.value))} className={`${input} w-44`} />
            </div>
          )}
        </fieldset>

        {error && <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button disabled={busy} className={btnPrimary}>{busy ? 'Agendando…' : 'Agendar turno'}</button>
        </div>
      </form>
    </dialog>
    {confirmDialog}
    {picking && <PetPicker pets={picking} onClose={() => setPicking(null)} onPick={(p) => { use(p); setPicking(null); }} onNew={() => { useNew(picking[0]); setPicking(null); }} />}
    </>
  );
}
