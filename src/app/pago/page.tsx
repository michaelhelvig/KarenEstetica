import Link from 'next/link';
import { btnPrimary } from '@/lib/adminUi';

// Adonde vuelve Galiopay. Es pública y sin datos: en el iPhone el pago se abre fuera de la app instalada, donde no hay sesión.
export default function Pago() {
  return (
    <main className="grid min-h-dvh place-items-center bg-rose-soft p-5">
      <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-xl shadow-ink/10 sm:p-8">
        <h1 className="font-display text-3xl font-extrabold leading-tight">¡Gracias!</h1>
        <p>Cuando se acredite la transferencia, el sistema se actualiza solo.</p>
        <p className="text-ink/70">Si usás la app instalada, cerrá esta pantalla y volvé a abrirla.</p>
        <Link href="/admin" className={`${btnPrimary} block text-center`}>Volver al sistema</Link>
      </div>
    </main>
  );
}
