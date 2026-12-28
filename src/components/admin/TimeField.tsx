'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { btnPrimary, input } from '@/lib/adminUi';
import Popup from './Popup';

const STEP = 5; // minutos entre opciones
const START = '09'; // hora que se ve primero al abrir, si todavía no se eligió ninguna
const two = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => two(i));
const MINUTES = Array.from({ length: 60 / STEP }, (_, i) => two(i * STEP));

/** Campo de hora (formato 24 hs) con una lista de horas y otra de minutos. `value` es HH:MM, o '' si todavía no se eligió. */
export default function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [h, m] = value ? value.split(':') : ['', ''];
  const text = value ? `${value} hs` : 'Elegir hora';
  const close = () => { setOpen(false); button.current?.focus(); };

  return (
    <div>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${text}`} onClick={() => setOpen((o) => !o)}
        className={`${input} flex w-44 items-center justify-between text-left`}>
        {text}<Icon name="clock" className="h-5 w-5 text-rose-dark" />
      </button>
      {open && (
        <Popup anchor={button} label={`Elegir ${label.toLowerCase()}`} onClose={() => setOpen(false)} className="w-44">
          <div className="grid grid-cols-2 gap-2">
            <Column title="Hora" options={HOURS} value={h} start={h || START} onPick={(x) => onChange(`${x}:${m || '00'}`)} />
            {/* Los minutos se habilitan al elegir la hora, y elegirlos cierra la ventanita. */}
            <Column title="Min" options={MINUTES} value={m} start={m || '00'} disabled={!h} onPick={(x) => { onChange(`${h}:${x}`); close(); }} />
          </div>
          <button type="button" disabled={!value} onClick={close} className={`${btnPrimary} mt-3 w-full !py-2 text-sm`}>Listo</button>
        </Popup>
      )}
    </div>
  );
}

function Column({ title, options, value, start, disabled, onPick }: {
  title: string; options: string[]; value: string; start: string; disabled?: boolean; onPick: (v: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const first = useRef(start);
  // Al abrir, la lista ya aparece en la opción elegida.
  useEffect(() => {
    const el = list.current?.children[options.indexOf(first.current)] as HTMLElement | undefined;
    if (el && list.current) list.current.scrollTop = el.offsetTop;
  }, [options]);

  return (
    <div>
      <p aria-hidden className="pb-1 text-center text-sm font-semibold text-ink/50">{title}</p>
      <div ref={list} role="group" aria-label={title === 'Min' ? 'Minutos' : title} className="relative h-48 space-y-1 overflow-y-auto overscroll-contain rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {options.map((o) => (
          <button key={o} type="button" disabled={disabled} aria-pressed={value === o} onClick={() => onPick(o)}
            className={`block h-10 w-full rounded-xl font-semibold tabular-nums transition ${value === o ? 'bg-rose text-white' : 'bg-blush text-ink/70 hover:bg-rose/10 disabled:opacity-40'}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}
