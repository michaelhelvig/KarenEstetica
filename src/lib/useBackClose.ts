import { useEffect, useRef } from 'react';

type Watcher = { onclose: (() => void) | null; destroy: () => void };

/**
 * Mientras `open` sea true, el botón "atrás" de Android llama a `close` en vez de cambiar de pantalla.
 * Es para lo que se abre encima sin ser una dirección aparte. Los <dialog> no lo necesitan: el navegador ya los cierra solo.
 */
export function useBackClose(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    const CloseWatcher = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher; // lo tiene Chrome; el iPhone no tiene botón "atrás"
    if (!open || !CloseWatcher || !window.matchMedia('(any-pointer: coarse)').matches) return;
    const watcher = new CloseWatcher();
    watcher.onclose = () => latest.current();
    return () => watcher.destroy();
  }, [open]);
}
