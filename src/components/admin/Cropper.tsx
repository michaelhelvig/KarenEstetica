'use client';
import { useEffect, useRef, useState } from 'react';
import { btnGhost, btnPrimary } from '@/lib/adminUi';

/** Achica una foto entera, sin recortarla (las del celular pesan varios MB), y la pasa a JPEG. */
export async function shrink(src: string, max = 1400): Promise<Blob> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; // los PNG transparentes quedarían con fondo negro
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error('sin imagen');
  return blob;
}

type View = { zoom: number; cx: number; cy: number }; // cx, cy: centro del recuadro, en píxeles de la foto
const MAX_ZOOM = 4;

/** Ventana para encuadrar: se arrastra la foto y se acerca con la barra o con dos dedos. Devuelve un JPEG cuadrado y liviano. */
export default function Cropper({ src, title = 'Encuadrar foto', onDone, onCancel, onError }: { src: string; title?: string; onDone: (b: Blob) => void; onCancel: () => void; onError: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, cx: 0, cy: 0 });

  useEffect(() => { dialog.current?.showModal(); }, []);

  const sideOf = (zoom: number) => (size ? Math.min(size.w, size.h) / zoom : 1); // lado del recuadro, en píxeles de la foto
  /** Aplica un cambio sin dejar que el recuadro se salga de la foto. */
  const change = (fn: (v: View) => View) => setView((old) => {
    if (!size) return old;
    const v = fn(old);
    const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom));
    const half = sideOf(zoom) / 2;
    return { zoom, cx: Math.min(size.w - half, Math.max(half, v.cx)), cy: Math.min(size.h - half, Math.max(half, v.cy)) };
  });

  /** Centro y separación de los dedos (o el mouse) apoyados. */
  const touch = () => {
    const p = [...pointers.current.values()].slice(0, 2);
    const x = p.reduce((a, b) => a + b.x, 0) / p.length, y = p.reduce((a, b) => a + b.y, 0) / p.length;
    return { x, y, gap: p.length === 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const before = touch();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = touch();
    const width = e.currentTarget.clientWidth;
    change((v) => {
      const k = sideOf(v.zoom) / width;
      return {
        zoom: before.gap && after.gap ? v.zoom * (after.gap / before.gap) : v.zoom,
        cx: v.cx - (after.x - before.x) * k, cy: v.cy - (after.y - before.y) * k,
      };
    });
  }
  const release = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  function arrows(e: React.KeyboardEvent) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    change((v) => ({ ...v, cx: v.cx + d[0] * sideOf(v.zoom) * 0.05, cy: v.cy + d[1] * sideOf(v.zoom) * 0.05 }));
  }

  function done() {
    if (!size || !img.current) return;
    const side = sideOf(view.zoom);
    const c = document.createElement('canvas');
    c.width = c.height = Math.max(1, Math.round(Math.min(1000, side)));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; // los PNG transparentes quedarían con fondo negro
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img.current, view.cx - side / 2, view.cy - side / 2, side, side, 0, 0, c.width, c.height);
    c.toBlob((b) => (b ? onDone(b) : onError()), 'image/jpeg', 0.85);
  }

  const side = sideOf(view.zoom);
  const pct = (n: number) => `${(n / side) * 100}%`;

  return (
    <dialog ref={dialog} onClose={onCancel} aria-labelledby="crop-title"
      className="!m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-sm rounded-3xl bg-white p-5 text-ink shadow-2xl backdrop:bg-ink/40">
      <div className="space-y-4">
        <div>
          <h2 id="crop-title" className="font-display text-2xl font-semibold">{title}</h2>
          <p className="text-sm text-ink/70">Arrastrá la foto para acomodarla.</p>
        </div>
        <div role="group" tabIndex={0} aria-label="Foto: movela arrastrando o con las flechas" onKeyDown={arrows}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
          onPointerMove={move} onPointerUp={release} onPointerCancel={release}
          className="relative mx-auto aspect-square w-full max-w-[min(100%,55dvh)] cursor-move touch-none select-none overflow-hidden rounded-2xl bg-rose-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={img} src={src} alt="" draggable={false} onError={onError}
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              setSize({ w, h }); setView({ zoom: 1, cx: w / 2, cy: h / 2 });
            }}
            className="absolute max-w-none"
            style={size ? { width: pct(size.w), height: pct(size.h), left: pct(side / 2 - view.cx), top: pct(side / 2 - view.cy) } : { visibility: 'hidden' }} />
        </div>
        <label className="block text-sm font-semibold">
          Acercar
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.zoom} onChange={(e) => { const zoom = Number(e.target.value); change((v) => ({ ...v, zoom })); }} className="mt-1 block h-8 w-full accent-rose" />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={btnGhost}>Volver</button>
          <button type="button" onClick={done} disabled={!size} className={btnPrimary}>Usar foto</button>
        </div>
      </div>
    </dialog>
  );
}
