'use client';
import Icon from '@/components/Icon';
import { MESES, monthName, shiftMonth, todayAR } from '@/lib/adminUi';

const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Turnos de cada día, para pintar el calendario. */
export type DayInfo = { counts: Record<string, number>; refunds: Set<string>; blocked: Set<string> };

/**
 * Calendario mensual del panel. Lo usan la sección Calendario y los campos de fecha.
 * - `info`: colorea según la cantidad de turnos y tacha los días cerrados. Los días pasados van en gris, con su cantidad.
 * - `off`: días de la semana que no se trabaja (0 = domingo); van tachados, pero se pueden elegir. `marked`: días a resaltar en verde.
 * - `compact`: versión chica para el calendario flotante.
 * - `min` / `max`: días que se pueden elegir. `firstMonth`: hasta qué mes se puede volver.
 */
export default function MonthCalendar({ ym, onYm, value, onSelect, info, off, marked, min, max, firstMonth = min?.slice(0, 7), compact }: {
  ym: string; onYm: (ym: string) => void; value: string | null; onSelect: (date: string) => void;
  info?: DayInfo; off?: number[]; marked?: Set<string>; min?: string; max?: string; firstMonth?: string; compact?: boolean;
}) {
  const today = todayAR();
  const [y, m] = ym.split('-').map(Number);
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // semana desde el lunes
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const arrow = `grid place-items-center rounded-full bg-blush disabled:opacity-30 ${compact ? 'h-9 w-9' : 'h-10 w-10'}`;

  return (
    <div>
      <div className={`flex items-center ${compact ? 'mb-1' : 'mb-3'}  justify-between`}>
        <button type="button" onClick={() => onYm(shiftMonth(ym, -1))} disabled={!!firstMonth && ym <= firstMonth} aria-label="Mes anterior"
          className={arrow}><Icon name="left" /></button>
        <h2 className={`font-display font-semibold ${compact ? 'text-base' : 'text-xl'}`}>{monthName(ym)}</h2>
        <button type="button" onClick={() => onYm(shiftMonth(ym, 1))} disabled={!!max && ym >= max.slice(0, 7)} aria-label="Mes siguiente"
          className={arrow}><Icon name="right" /></button>
      </div>

      <div className={`grid grid-cols-7 text-center text-sm ${compact ? 'gap-1' : 'gap-1.5'}`}>
        {DIAS.map((d, i) => <div key={i} className="pb-1 font-semibold text-ink/50">{d}</div>)}
        {Array.from({ length: offset }).map((_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: total }).map((_, i) => {
          const n = i + 1;
          const date = `${ym}-${String(n).padStart(2, '0')}`;
          const out = (!!min && date < min) || (!!max && date > max);
          const isBlocked = !!info?.blocked.has(date);
          const k = info?.counts[date] ?? 0;
          const isOff = !!off?.includes((offset + i + 1) % 7);
          const past = !!info && date < today;
          // 1-2 turnos: rosa | 3-4: amarillo | 5 o más: rojo
          const cls = marked?.has(date) ? 'bg-green-100 text-green-800 hover:bg-green-200'
            : past && k ? 'bg-ink/5 text-ink/60 hover:bg-ink/10'
            : past || out ? 'text-ink/25'
            : isBlocked || (isOff && !k) ? 'bg-ink/15 text-ink/40'
            : k >= 5 ? 'bg-red-400 text-white hover:bg-red-500'
              : k >= 3 ? 'bg-yellow-200 text-ink hover:bg-yellow-300'
                : k >= 1 ? 'bg-rose/20 text-ink hover:bg-rose/30'
                  : 'bg-blush text-ink/70 hover:bg-rose/10';
          const struck = !k && !marked?.has(date) ? isBlocked || isOff : isBlocked && !past;
          const badge = past ? 'bg-ink/60' : k >= 5 ? 'bg-red-600' : k >= 3 ? 'bg-yellow-700' : 'bg-rose-dark';
          return (
            <button key={date} type="button" disabled={out} onClick={() => onSelect(date)} aria-pressed={value === date}
              aria-label={`${n} de ${MESES[m - 1]}${isBlocked ? ': cerrado' : isOff && !k ? ': no se trabaja' : info ? `: ${k} turnos` : marked?.has(date) ? ': cargado' : ''}`}
              className={`flex flex-col items-center justify-center rounded-xl font-semibold transition ${compact ? 'h-9' : 'h-14 sm:h-16'} ${cls} ${date === today ? 'border-2 border-ink' : ''} ${value === date ? `ring-sun ring-offset-white ${compact ? 'ring-[3px] ring-offset-1' : 'ring-4 ring-offset-2'}` : ''}`}>
              {!compact && <span className="h-4 text-[10px] font-bold leading-4">{date === today ? 'Hoy' : ''}</span>}
              <span className={`${compact ? 'leading-4' : 'leading-5'} ${struck ? 'line-through decoration-2' : ''}`}>{n}</span>
              {(k > 0 || !compact) && (
                <span className={compact ? 'h-3 leading-3' : 'h-4'}>
                  {k > 0 && <span className={`inline-block rounded-full text-white ${compact ? 'px-1 text-[10px] leading-3' : 'px-1.5 text-[11px] leading-4'} ${badge}`}>{k}{info?.refunds.has(date) ? '!' : ''}</span>}
                </span>
              )}
            </button>
          );
        })}
        {/* En la versión flotante siempre hay 6 semanas, para que no cambie de tamaño al pasar de mes. */}
        {compact && Array.from({ length: 42 - offset - total }).map((_, i) => <div key={`f${i}`} className="h-9" />)}
      </div>
    </div>
  );
}
