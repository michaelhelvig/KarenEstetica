'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';
import { btnPrimary, fmt } from '@/lib/adminUi';
import { agendaMessage } from '@/lib/agendaMessage';
import type { Appt, PetSummary } from '@/lib/pets';
import DateField from './DateField';
import type { DayInfo } from './MonthCalendar';

/**
 * Mensaje con los turnos del día, para copiar y mandar al grupo de WhatsApp del negocio. Karen lo usa cada mañana:
 * por eso arranca siempre en hoy, sin seguir al día elegido en el calendario.
 */
export default function AgendaMessage({ byDate, pets, today, info, off }: {
  byDate: Record<string, Appt[]>; pets: PetSummary[] | null; today: string; info: DayInfo; off: number[];
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null); // resultado de copiar ese mismo texto

  const day = picked && picked > today ? picked : today;
  const appts = (byDate[day] ?? []).filter((a) => a.status !== 'refund_pending');
  const text = pets && (appts.length ? agendaMessage(day, appts, pets) : '');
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
          <p className="text-sm text-ink/60">El mensaje del día para mandar al grupo.</p>
        </div>
      </div>
      <DateField label="Día" value={day} min={today} info={info} off={off} onChange={setPicked} />
      {text === null ? <p className="text-sm text-ink/60">Cargando fichas…</p>
        : !text ? <p className="text-sm text-ink/60">{day === today ? 'Hoy no hay turnos.' : 'No hay turnos ese día.'}</p> : (
          <>
            <p className="max-h-72 select-text overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-blush p-4 text-sm">{text}</p>
            <p className="text-xs text-ink/60">“•” = cliente nuevo: todavía no tiene visitas cargadas en su ficha.</p>
            <button type="button" onClick={copy} className={`${btnPrimary} inline-flex w-full items-center justify-center gap-2 sm:w-auto`}>
              <Icon name={result?.ok ? 'check' : 'copy'} />{result?.ok ? '¡Copiado!' : day === today ? 'Copiar turnos de hoy' : `Copiar turnos del ${fmt(day).slice(0, 5)}`}
            </button>
            <p role="status" className={result && !result.ok ? 'text-sm text-red-700' : 'sr-only'}>{result ? (result.ok ? 'Mensaje copiado' : 'No se pudo copiar. Mantené apretado el texto para copiarlo a mano.') : ''}</p>
          </>
        )}
    </section>
  );
}
