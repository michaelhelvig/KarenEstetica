'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';
import { btnPrimary } from '@/lib/adminUi';
import { agendaMessage } from '@/lib/agendaMessage';
import type { Appt, PetSummary } from '@/lib/pets';
import DateField from './DateField';
import type { DayInfo } from './MonthCalendar';

const seg = 'rounded-xl px-4 py-2.5 text-sm font-semibold transition';

/** Arma el mensaje con los turnos de un día, o de todos los próximos, y lo copia para pegarlo en WhatsApp. */
export default function AgendaMessage({ byDate, pets, today, initialDate, info, off }: {
  byDate: Record<string, Appt[]>; pets: PetSummary[] | null; today: string; initialDate: string | null; info: DayInfo; off: number[];
}) {
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null); // resultado de copiar ese mismo texto

  const next = Object.keys(byDate).filter((d) => d >= today && byDate[d].some((a) => a.status !== 'refund_pending')).sort();
  const day = picked ?? initialDate ?? next[0] ?? today;
  const days = all ? next : next.includes(day) ? [day] : [];
  const text = pets && days.map((d) => agendaMessage(d, byDate[d], pets)).join('\n\n\n');
  const result = status?.text === text ? status : null; // si cambian el día o los turnos, el cartel de "copiado" deja de valer

  async function copy() {
    if (!text) return;
    try { await navigator.clipboard.writeText(text); setStatus({ text, ok: true }); } catch { setStatus({ text, ok: false }); }
  }

  return (
    <section className="space-y-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-rose/20 sm:p-6">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-soft text-rose-dark"><Icon name="copy" className="h-6 w-6" /></span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold leading-tight">Copiar turnos</h2>
          <p className="text-sm text-ink/60">El mensaje listo para pegar en WhatsApp.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {([[false, 'Un día'], [true, 'Todos los próximos']] as const).map(([v, name]) => (
          <button key={name} type="button" aria-pressed={all === v} onClick={() => setAll(v)} className={`${seg} ${all === v ? 'bg-rose text-white' : 'bg-blush'}`}>{name}</button>
        ))}
      </div>
      {!all && <DateField label="Día" value={day} min={today} info={info} off={off} onChange={setPicked} />}
      {text === null ? <p className="text-sm text-ink/60">Cargando fichas…</p>
        : !text ? <p className="text-sm text-ink/60">{all ? 'No hay turnos agendados.' : 'No hay turnos ese día.'}</p> : (
          <>
            <p className="max-h-72 select-text overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-blush p-4 text-sm">{text}</p>
            <p className="text-xs text-ink/60">“•” = primera vez: no tiene visitas cargadas en su ficha.</p>
            <button type="button" onClick={copy} className={`${btnPrimary} inline-flex w-full items-center justify-center gap-2 sm:w-auto`}>
              <Icon name={result?.ok ? 'check' : 'copy'} />{result?.ok ? '¡Copiado!' : 'Copiar mensaje'}
            </button>
            <p role="status" className={result && !result.ok ? 'text-sm text-red-700' : 'sr-only'}>{result ? (result.ok ? 'Mensaje copiado' : 'No se pudo copiar. Mantené apretado el texto para copiarlo a mano.') : ''}</p>
          </>
        )}
    </section>
  );
}
