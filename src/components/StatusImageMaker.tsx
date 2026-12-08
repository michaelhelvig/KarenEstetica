'use client';
import { useEffect, useRef, useState } from 'react';
import { drawStatusImage, type StatusDay } from '@/lib/statusImage';

const seg = 'rounded-xl px-4 py-2 text-sm font-semibold transition';

export default function StatusImageMaker() {
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<'this' | 'next'>('next');
  const [strike, setStrike] = useState(true); // true: muestra todos y tacha los ocupados | false: sólo disponibles
  const [days, setDays] = useState<StatusDay[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [canShare, setCanShare] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try { setCanShare(!!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] })); } catch { setCanShare(false); }
  }, []);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setDays(null); setError('');
    fetch(`/api/admin/weekly?week=${week}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => alive && setDays(d.days))
      .catch(() => alive && setError('No se pudieron cargar los turnos. Probá de nuevo.'));
    return () => { alive = false; };
  }, [open, week, reload]);

  useEffect(() => {
    if (!days?.length) return;
    let alive = true;
    (async () => {
      const root = getComputedStyle(document.documentElement);
      const displayFont = root.getPropertyValue('--font-display').trim() || 'sans-serif';
      const bodyFont = root.getPropertyValue('--font-body').trim() || 'sans-serif';
      try {
        await Promise.all([`800 40px ${displayFont}`, `700 30px ${bodyFont}`, `600 28px ${bodyFont}`].map((f) => document.fonts.load(f)));
      } catch { /* si falla, se usa la fuente de respaldo */ }
      if (alive && canvasRef.current) drawStatusImage(canvasRef.current, days, { strike, host: window.location.host, displayFont, bodyFont });
    })();
    return () => { alive = false; };
  }, [days, strike]);

  const toBlob = () => new Promise<Blob | null>((res) => canvasRef.current?.toBlob(res, 'image/png') ?? res(null));
  const fileName = `turnos-${days?.[0]?.date ?? 'semana'}.png`;

  async function download() {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function share() {
    const blob = await toBlob();
    if (!blob) return;
    try { await navigator.share({ files: [new File([blob], fileName, { type: 'image/png' })], title: 'Turnos disponibles' }); } catch { /* cancelado */ }
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-6">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="font-display text-xl font-semibold">📸 Actualización de turnos en estados</span>
        <span aria-hidden>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-ink/70">Generá una imagen con los turnos de martes a domingo para descargarla y subirla a tu estado de WhatsApp.</p>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setWeek('this')} className={`${seg} ${week === 'this' ? 'bg-aqua text-white' : 'bg-foam'}`}>Esta semana</button>
            <button onClick={() => setWeek('next')} className={`${seg} ${week === 'next' ? 'bg-aqua text-white' : 'bg-foam'}`}>Próxima semana</button>
            <button onClick={() => setReload((n) => n + 1)} className={`${seg} border-2 border-ink/15`}>↻ Actualizar</button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={strike} onChange={(e) => setStrike(e.target.checked)} className="h-4 w-4" />
            Mostrar los horarios ocupados tachados (si no, sólo aparecen los disponibles)
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}
          {!error && days === null && <p className="text-sm text-ink/60">Cargando turnos…</p>}
          {days && days.length === 0 && <p className="text-sm text-ink/60">No hay horarios para mostrar en esa semana.</p>}

          {days && days.length > 0 && (
            <div className="space-y-3">
              <canvas ref={canvasRef} className="w-full max-w-xs rounded-2xl shadow-md" />
              <div className="flex flex-wrap gap-2">
                <button onClick={download} className={`${seg} bg-aqua text-white hover:bg-aqua-dark`}>⬇ Descargar imagen</button>
                {canShare && <button onClick={share} className={`${seg} border-2 border-ink/15`}>Compartir</button>}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
