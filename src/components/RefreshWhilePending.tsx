'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Vuelve a consultar el estado del turno cada pocos segundos mientras se acredita el pago (máx. ~1 minuto). */
export default function RefreshWhilePending() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (++n > 15) clearInterval(t); else router.refresh(); }, 4000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
