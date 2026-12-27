'use client';
import { useRef, useState } from 'react';
import { fmt, input, todayAR } from '@/lib/adminUi';
import MonthCalendar, { type DayInfo } from './MonthCalendar';
import Popup from './Popup';

/** Campo de fecha (día/mes/año) que abre un calendario flotante. `value` es YYYY-MM-DD, o '' si todavía no se eligió. */
export default function DateField({ label, value, onChange, min, max, info }: {
  label: string; value: string; onChange: (date: string) => void; min?: string; max?: string; info?: DayInfo;
}) {
  const month = (value || todayAR()).slice(0, 7);
  const [open, setOpen] = useState(false);
  const [ym, setYm] = useState(month);
  const button = useRef<HTMLButtonElement>(null);
  const text = value ? fmt(value) : 'Elegir día';

  return (
    <div>
      <span aria-hidden className="mb-1 block text-sm font-semibold">{label}</span>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${text}`} onClick={() => { setYm(month); setOpen((o) => !o); }}
        className={`${input} flex w-44 items-center justify-between text-left`}>
        {text}<span aria-hidden>📅</span>
      </button>
      {open && (
        <Popup anchor={button} label={`Elegir ${label.toLowerCase()}`} onClose={() => setOpen(false)} className="w-[19rem]">
          <MonthCalendar compact ym={ym} onYm={setYm} value={value} min={min} max={max} info={info}
            onSelect={(d) => { onChange(d); setOpen(false); button.current?.focus(); }} />
        </Popup>
      )}
    </div>
  );
}
