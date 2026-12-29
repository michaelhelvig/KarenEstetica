import { BEHAVIORS, shortSize } from '@/lib/pets';
import { behaviorTone, minus } from './Behavior';

/** Comportamiento y tamaño del perrito, en chiquito, para reconocerlo de un vistazo en los turnos. */
export default function PetBadge({ behavior, size }: { behavior: string | null; size: string | null }) {
  if (!behavior && !size) return null;
  const text = [behavior && `Comportamiento: ${BEHAVIORS.find((b) => b.value === behavior)?.label ?? behavior}`, size && `Tamaño: ${size}`].filter(Boolean).join('. ');
  return (
    <span role="img" aria-label={text} title={text} className="order-last ml-auto shrink-0 whitespace-nowrap rounded-lg px-2 py-1 sm:order-none sm:ml-0 text-center font-bold leading-tight bg-ink/5 text-ink/70">
      {behavior && <span className={`block text-lg leading-none ${behaviorTone(behavior)}`}>{minus(behavior)}</span>}
      {size && <span className={`block text-xs ${behavior ? 'mt-1' : ''}`}>{shortSize(size)}</span>}
    </span>
  );
}
