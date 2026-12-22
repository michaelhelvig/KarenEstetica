'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fmt, input, todayAR } from '@/lib/adminUi';
import MonthCalendar, { type DayInfo } from './MonthCalendar';

const MARGIN = 8; // separación con el campo y con los bordes de la pantalla

/** Campo de fecha (día/mes/año) que abre un calendario flotante. `value` es YYYY-MM-DD, o '' si todavía no se eligió. */
export default function DateField({ label, value, onChange, min, max, info }: {
  label: string; value: string; onChange: (date: string) => void; min?: string; max?: string; info?: DayInfo;
}) {
  const month = (value || todayAR()).slice(0, 7);
  const [open, setOpen] = useState(false);
  const [ym, setYm] = useState(month);
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const text = value ? fmt(value) : 'Elegir día';

  // Se ubica debajo del campo; si no entra, arriba. Usa posición fija para que no lo recorte la ventana de "Agendar turno".
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = button.current?.getBoundingClientRect(), p = popup.current;
      if (!b || !p) return;
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const below = b.bottom + MARGIN, above = b.top - MARGIN - p.offsetHeight;
      const top = below + p.offsetHeight <= vh - MARGIN || above < MARGIN ? below : above;
      p.style.top = `${Math.max(MARGIN, Math.min(top, vh - MARGIN - p.offsetHeight))}px`;
      p.style.left = `${Math.max(MARGIN, Math.min(b.left, vw - MARGIN - p.offsetWidth))}px`;
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open]);

  // Se cierra tocando afuera o con Escape (sin cerrar también la ventana que lo contiene).
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popup.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); setOpen(false); button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div>
      <span aria-hidden className="mb-1 block text-sm font-semibold">{label}</span>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${text}`} onClick={() => { setYm(month); setOpen((o) => !o); }}
        className={`${input} flex w-44 items-center justify-between text-left`}>
        {text}<span aria-hidden>📅</span>
      </button>
      {open && (
        <div ref={popup} role="dialog" aria-label={`Elegir ${label.toLowerCase()}`} className="fixed z-50 w-[19rem] rounded-2xl bg-white p-3 shadow-xl shadow-ink/20 ring-1 ring-ink/10">
          <MonthCalendar compact ym={ym} onYm={setYm} value={value} min={min} max={max} info={info}
            onSelect={(d) => { onChange(d); setOpen(false); button.current?.focus(); }} />
        </div>
      )}
    </div>
  );
}
