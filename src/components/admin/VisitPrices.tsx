import { money } from '@/lib/adminUi';
import type { Visit } from '@/lib/pets';

/** "Servicio $20.000 · Productos $5.000 · Traslado $3.000". Lo que no se cobró no aparece. */
export default function VisitPrices({ visit: v }: { visit: Pick<Visit, 'amount' | 'products' | 'transport'> }) {
  return <>{([['Servicio', v.amount], ['Productos', v.products], ['Traslado', v.transport]] as const)
    .filter(([, n]) => Number(n) > 0).map(([k, n]) => `${k} ${money(n)}`).join(' · ')}</>;
}
