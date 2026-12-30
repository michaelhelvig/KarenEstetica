import { money } from '@/lib/adminUi';
import { visitTotal, type VisitDay } from '@/lib/pets';
import VisitPrices from './VisitPrices';

/** Lo que se cobró en una visita y quién lo bañó, para mostrar en el turno. El detalle aparece sólo si hubo productos o traslado. */
export default function VisitCharge({ visit: v }: { visit: VisitDay }) {
  return (
    <div className="mt-1.5 text-sm">
      <p>Se cobró <b className="text-base text-green-700">{money(visitTotal(v))}</b>{v.worker && <> · Lo bañó <b className="font-semibold">{v.worker.name}</b></>}</p>
      {(Number(v.products) > 0 || Number(v.transport) > 0) && <p className="text-ink/70"><VisitPrices visit={v} /></p>}
    </div>
  );
}
