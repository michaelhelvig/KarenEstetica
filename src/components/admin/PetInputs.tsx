'use client';
import { useId } from 'react';
import Icon from '@/components/Icon';
import { decimal, digits, input, label, thousands } from '@/lib/adminUi';
import { BEHAVIORS, MAX_EXTRA_PHONES, SIZES, type ExtraPhone, type PetFields } from '@/lib/pets';
import { behaviorTone, minus } from './Behavior';

const field = `${input} w-full`;

/** Los datos de una ficha mientras se escriben. */
export type PetDraft = {
  name: string; owner_name: string; phone: string; address: string; fee: string; size: string; weight: string; breed: string; behavior: string;
  extra_phones: ExtraPhone[]; // números además del principal
};
export const draftOf = (pet?: PetFields): PetDraft => ({
  name: pet?.name ?? '', owner_name: pet?.owner_name ?? '', phone: pet?.phone ?? '', address: pet?.address ?? '',
  fee: pet?.transfer_fee != null ? String(Math.round(pet.transfer_fee)) : '', size: pet?.size ?? '', weight: pet?.weight != null ? String(pet.weight).replace('.', ',') : '', breed: pet?.breed ?? '', behavior: pet?.behavior ?? '',
  extra_phones: pet?.extra_phones ?? [],
});
/** Como los espera la API. */
export const petBody = ({ fee, weight, ...rest }: PetDraft) => ({ ...rest, transfer_fee: fee ? Number(fee) : null, weight: /\d/.test(weight) ? Number(weight.replace(',', '.')) : null });

/** Todos los campos de una ficha menos la foto. Los comparten la ficha y "Agendar turno" (`booking`); `children` va debajo de los nombres. */
export default function PetInputs({ value: f, onChange, booking, children }: {
  value: PetDraft; onChange: (change: Partial<PetDraft>) => void; booking?: boolean; children?: React.ReactNode;
}) {
  const id = useId();
  const set = (k: keyof PetDraft) => (e: { target: { value: string } }) => onChange({ [k]: e.target.value });
  const setExtra = (i: number, change: Partial<ExtraPhone>) => onChange({ extra_phones: f.extra_phones.map((x, k) => (k === i ? { ...x, ...change } : x)) });

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor={`${id}-owner`}>Nombre del dueño</label>
          <input id={`${id}-owner`} required={booking} maxLength={80} autoComplete="off" value={f.owner_name} onChange={set('owner_name')} className={field} />
        </div>
        <div>
          <label className={label} htmlFor={`${id}-name`}>Nombre del perrito</label>
          <input id={`${id}-name`} required maxLength={60} autoComplete="off" value={f.name} onChange={set('name')} className={field} />
        </div>
        {children && <div className="space-y-2 empty:hidden sm:col-span-2">{children}</div>}
        <div>
          <label className={label} htmlFor={`${id}-phone`}>Celular{booking && <span className="font-normal text-ink/60"> (opcional)</span>}</label>
          <input id={`${id}-phone`} type="tel" maxLength={30} autoComplete="off" value={f.phone} onChange={set('phone')} className={field} />
          {f.extra_phones.map((x, i) => (
            <div key={i} role="group" aria-label={`Número extra ${i + 1}`} className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5">
              <input type="tel" autoFocus={!x.phone && !x.name} maxLength={30} autoComplete="off" aria-label="Número" placeholder="Número" value={x.phone} onChange={(e) => setExtra(i, { phone: e.target.value })} className={`${field} !px-2`} />
              <input maxLength={40} autoComplete="off" aria-label="De quién es" placeholder="Ej.: Mamá" value={x.name} onChange={(e) => setExtra(i, { name: e.target.value })} className={`${field} !px-2`} />
              <button type="button" aria-label={`Quitar número${x.name ? ` de ${x.name}` : ''}`} onClick={() => onChange({ extra_phones: f.extra_phones.filter((_, k) => k !== i) })} className="-mr-2 grid h-11 w-8 place-items-center rounded-xl text-ink/60"><Icon name="close" /></button>
            </div>
          ))}
          {f.extra_phones.length < MAX_EXTRA_PHONES && (
            <button type="button" onClick={() => onChange({ extra_phones: [...f.extra_phones, { phone: '', name: '' }] })} className="mt-1 py-2 text-sm font-semibold text-rose-dark underline">+ Agregar otro número</button>
          )}
        </div>
        <div className="space-y-4">
          <div>
            <label className={label} htmlFor={`${id}-address`}>Dirección <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id={`${id}-address`} maxLength={200} autoComplete="off" value={f.address} onChange={set('address')} className={field} />
          </div>
          <div>
            <label className={label} htmlFor={`${id}-fee`}>Valor de traslado ($) <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id={`${id}-fee`} inputMode="numeric" autoComplete="off" value={thousands(f.fee)} onChange={(e) => onChange({ fee: digits(e.target.value) })} className={field} />
          </div>
        </div>
        <fieldset className={booking ? 'sm:col-span-2' : undefined}>
          <legend className={label}>Tamaño <span className="font-normal text-ink/60">(opcional)</span></legend>
          <div className="grid grid-cols-6 gap-2">
            {SIZES.map((s, i) => (
              <button key={s} type="button" aria-pressed={f.size === s} onClick={() => onChange({ size: f.size === s ? '' : s })}
                className={`${i < 3 ? 'col-span-2' : 'col-span-3'} rounded-xl border-2 px-1 py-2.5 text-sm font-semibold transition ${f.size === s ? 'border-rose bg-rose text-white' : 'border-ink/10 hover:border-rose'}`}>{s}</button>
            ))}
          </div>
          {f.size && !SIZES.includes(f.size) && <p className="mt-2 text-sm text-ink/70">Hasta ahora tenía “{f.size}”. Elegí el tamaño nuevo.</p>}
        </fieldset>
        <div className={booking ? 'contents' : 'space-y-4'}>
          <div>
            <label className={label} htmlFor={`${id}-weight`}>Peso (kg) <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id={`${id}-weight`} inputMode="decimal" autoComplete="off" placeholder="Ej.: 12,5" value={f.weight} onChange={(e) => onChange({ weight: decimal(e.target.value) })} className={field} />
          </div>
          <div>
            <label className={label} htmlFor={`${id}-breed`}>Raza <span className="font-normal text-ink/60">(opcional)</span></label>
            <input id={`${id}-breed`} maxLength={60} autoComplete="off" value={f.breed} onChange={set('breed')} className={field} />
          </div>
        </div>
      </div>

      <fieldset>
        <legend className={label}>Comportamiento <span className="font-normal text-ink/60">(opcional)</span></legend>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {BEHAVIORS.map((b) => (
            <button key={b.value} type="button" aria-pressed={f.behavior === b.value} aria-label={b.label} onClick={() => onChange({ behavior: f.behavior === b.value ? '' : b.value })}
              className={`h-11 whitespace-nowrap rounded-xl border-2 text-base font-bold leading-none transition sm:text-2xl ${f.behavior === b.value ? `bg-ink/5 ${behaviorTone(b.value)} border-current` : 'border-ink/10 text-ink/60 hover:border-ink/30'}`}>{minus(b.value)}</button>
          ))}
        </div>
        <div aria-hidden className="mt-1 flex justify-between text-sm text-ink/70"><span>{BEHAVIORS[0].label}</span><span>{BEHAVIORS[BEHAVIORS.length - 1].label}</span></div>
      </fieldset>
    </>
  );
}
