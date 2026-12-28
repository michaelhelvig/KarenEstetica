'use client';
import { useEffect } from 'react';
import { registerSW } from '@/lib/serviceWorker';

/** Registra el service worker al abrir el panel. */
export default function PwaRegister() {
  useEffect(() => { registerSW(); }, []);
  return null;
}
