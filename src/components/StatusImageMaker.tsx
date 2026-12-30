'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { drawStatusImage, type StatusDay } from '@/lib/statusImage';

const seg = 'rounded-xl px-4 py-2.5 text-sm font-semibold transition';

/** Espera a la promesa, pero no más de `ms`: una fuente que tarda (o no responde) nunca debe dejar la imagen sin generar. */
const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

export default function StatusImageMaker() {
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<'this' | 'next'>('this');
  const [strike, setStrike] = useState(true); // true: muestra todos y tacha los ocupados | false: sólo disponibles
  const [days, setDays] = useState<StatusDay[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [canShare, setCanShare] = useState(false);
  const [ios, setIos] = useState(false);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    try { setCanShare(!!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] })); } catch { setCanShare(false); }
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    return () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); };
  }, []);

  // 1) trae los turnos de la semana elegida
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

  // 2) dibuja la imagen en un canvas fuera de pantalla y la muestra como <img>
  //    (un <img> se ve siempre bien en la PWA y permite mantener apretado para guardar)
  useEffect(() => {
    if (!days?.length) { blobRef.current = null; setImgUrl(null); return; }
    let alive = true;
    (async () => {
      try {
        const root = getComputedStyle(document.documentElement);
        const displayFont = root.getPropertyValue('--font-display').trim() || 'sans-serif';
        const bodyFont = root.getPropertyValue('--font-body').trim() || 'sans-serif';
        await withTimeout(
          Promise.all([`800 40px ${displayFont}`, `700 30px ${bodyFont}`, `600 28px ${bodyFont}`].map((f) => document.fonts.load(f))).catch(() => undefined),
          2500,
        );
        const canvas = document.createElement('canvas');
        drawStatusImage(canvas, days, { strike, displayFont, bodyFont });
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) throw new Error('sin imagen');
        if (!alive) return;
        blobRef.current = blob;
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(blob);
        setImgUrl(urlRef.current);
        setError('');
      } catch {
        if (alive) setError('No se pudo generar la imagen. Probá de nuevo con “Actualizar”.');
      }
    })();
    return () => { alive = false; };
  }, [days, strike]);

  const fileName = `turnos-${days?.[0]?.date ?? 'semana'}.png`;

  function download() {
    if (!imgUrl) return;
    const a = document.createElement('a');
    a.href = imgUrl; a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  async function share() {
    const blob = blobRef.current;
    if (!blob) return;
    try { await navigator.share({ files: [new File([blob], fileName, { type: 'image/png' })], title: 'Turnos disponibles' }); } catch { /* cancelado */ }
  }

  const hasDays = !!days && days.length > 0;

  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-rose/20 sm:p-6">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 text-left">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-soft text-rose-dark"><Icon name="image" className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold leading-tight">Actualización de turnos en estados</span>
          <span className="block text-sm text-ink/60">{open ? 'Tocá para cerrar' : 'Tocá para generar la imagen'}</span>
        </span>
        <Icon name="down" className={`h-5 w-5 text-ink/50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-ink/70">Generá una imagen con los turnos de martes a sábado para subirla a tu estado de WhatsApp.</p>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setWeek('this')} className={`${seg} ${week === 'this' ? 'bg-rose text-white' : 'bg-blush'}`}>Esta semana</button>
            <button onClick={() => setWeek('next')} className={`${seg} ${week === 'next' ? 'bg-rose text-white' : 'bg-blush'}`}>Próxima semana</button>
            <button onClick={() => setReload((n) => n + 1)} className={`${seg} inline-flex items-center gap-2 border-2 border-ink/15`}><Icon name="refresh" className="h-4 w-4" />Actualizar</button>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={strike} onChange={(e) => setStrike(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-rose" />
            <span>Mostrar tachados los horarios ocupados o cerrados (si no, sólo aparecen los disponibles)</span>
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}
          {!error && days === null && <p className="text-sm text-ink/60">Cargando turnos…</p>}
          {days && days.length === 0 && <p className="text-sm text-ink/60">No hay horarios para mostrar en esa semana.</p>}

          {hasDays && !error && (
            <div className="space-y-3">
              {imgUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imgUrl} alt="Vista previa de la imagen de turnos para el estado" className="block w-full max-w-xs rounded-2xl shadow-md" />
              ) : (
                <p className="text-sm text-ink/60">Generando imagen…</p>
              )}
              {imgUrl && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {canShare && <button onClick={share} className={`${seg} bg-rose text-white hover:bg-rose-dark`}>Compartir / guardar</button>}
                    {!ios && <button onClick={download} className={`${seg} inline-flex items-center justify-center gap-2 ${canShare ? 'border-2 border-ink/15' : 'bg-rose text-white hover:bg-rose-dark'}`}><Icon name="download" />Descargar imagen</button>}
                  </div>
                  <p className="text-xs text-ink/50">También podés mantener apretada la imagen para guardarla en tu galería.</p>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
