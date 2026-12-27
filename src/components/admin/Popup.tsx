'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';

const MARGIN = 8; // separación con el campo y con los bordes de la pantalla

/**
 * Ventanita flotante pegada a un campo (`anchor`). La usan los campos de fecha y de hora.
 * Se cierra tocando afuera o con Escape.
 */
export default function Popup({ anchor, label, onClose, className, children }: {
  anchor: React.RefObject<HTMLElement | null>; label: string; onClose: () => void; className: string; children: React.ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  // Se ubica debajo del campo; si no entra, arriba. Usa posición fija para que no lo recorte la ventana de "Agendar turno".
  useLayoutEffect(() => {
    const place = () => {
      const b = anchor.current?.getBoundingClientRect(), p = popup.current;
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
  }, [anchor]);

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popup.current?.contains(t) && !anchor.current?.contains(t)) close.current();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // que no cierre también la ventana que lo contiene
      close.current(); anchor.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [anchor]);

  return (
    <div ref={popup} role="dialog" aria-label={label} className={`fixed z-50 rounded-2xl bg-white p-3 shadow-xl shadow-ink/20 ring-1 ring-ink/10 ${className}`}>
      {children}
    </div>
  );
}
