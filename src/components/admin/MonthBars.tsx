'use client';
import { useEffect, useRef, useState } from 'react';
import { MESES, money } from '@/lib/adminUi';

/** Techo "redondo" para el eje: 1, 2, 2,5, 5 o 10 por una potencia de diez. */
function niceMax(n: number) {
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= n)!;
}
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-AR')} M` : n >= 1000 ? `$${(n / 1000).toLocaleString('es-AR')} mil` : money(n));

/** Barras con lo facturado cada día del mes. Al tocar un día se ve el monto, y desde ahí se abre el día. */
export default function MonthBars({ ym, totals, onOpen }: { ym: string; totals: Record<string, number>; onOpen: (day: string) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // En el celular no entran todos los días: el gráfico se desliza y arranca mostrando el último cargado.
  useEffect(() => {
    const box = scroller.current, last = box?.querySelector<HTMLElement>('button:last-of-type');
    if (box && last) box.scrollLeft = last.offsetLeft + last.offsetWidth - box.clientWidth + 24;
  }, []);
  const [y, m] = ym.split('-').map(Number);
  const days = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
  const top = niceMax(Math.max(1, ...Object.values(totals)));
  const shown = active && totals[active] !== undefined ? active : null;

  return (
    <div>
      <div className="flex min-h-9 items-center justify-between gap-2 text-sm" aria-live="polite">
        {shown ? (
          <>
            <span>{Number(shown.slice(8))} de {MESES[m - 1].toLowerCase()}: <b className="text-base">{money(totals[shown])}</b></span>
            <button type="button" onClick={() => onOpen(shown)} className="py-1 font-semibold underline">Ver día</button>
          </>
        ) : <span className="text-ink/60">Tocá un día para ver el monto de ese día.</span>}
      </div>
      <div className="mt-2 flex gap-2">
        <div aria-hidden className="flex h-40 flex-col justify-between text-right text-xs leading-none text-ink/60">
          <span>{short(top)}</span><span>{short(top / 2)}</span><span>$0</span>
        </div>
        <div ref={scroller} className="relative min-w-0 flex-1 overflow-x-auto pb-1">
          <div style={{ minWidth: days.length * 20 }}>
          <div className="relative flex h-40 items-end">
            {[0, 50, 100].map((p) => <span key={p} aria-hidden className="absolute inset-x-0 border-t border-ink/10" style={{ bottom: `${p}%` }} />)}
            {days.map((d) => {
              const v = totals[d];
              if (v === undefined) return <span key={d} className="flex-1" />;
              return (
                <button key={d} type="button" aria-label={`${Number(d.slice(8))} de ${MESES[m - 1].toLowerCase()}: ${money(v)}`}
                  aria-pressed={shown === d} onClick={() => setActive(d)} className="group relative flex h-full flex-1 items-end px-px">
                  <span className={`w-full rounded-t transition-colors ${shown === d ? 'bg-rose-dark' : 'bg-rose group-hover:opacity-80'}`} style={{ height: `${(v / top) * 100}%` }} />
                </button>
              );
            })}
          </div>
          <div aria-hidden className="mt-1 flex text-[11px] tabular-nums">
            {days.map((d, i) => <span key={d} onClick={() => totals[d] !== undefined && setActive(d)} className={`w-0 flex-1 py-1 text-center ${totals[d] === undefined ? 'text-ink/40' : `cursor-pointer rounded font-semibold ${shown === d ? 'bg-rose-dark text-white' : 'text-ink/80'}`}`}>{i + 1}</span>)}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
