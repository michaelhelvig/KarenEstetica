import { BEHAVIORS } from '@/lib/pets';

const TONES: Record<string, string> = {
  '+++': 'bg-green-100 text-green-800', '-++': 'bg-lime-100 text-lime-800', '+--': 'bg-orange-100 text-orange-800', '---': 'bg-red-100 text-red-800',
};
export const behaviorTone = (v: string) => TONES[v] ?? 'bg-ink/10 text-ink';
/** El guion común es muy cortito: en pantalla se muestra el signo menos, del mismo ancho que el "+". */
export const minus = (v: string) => v.replaceAll('-', '−');

export default function Behavior({ value }: { value: string }) {
  return (
    <span role="img" aria-label={BEHAVIORS.find((b) => b.value === value)?.label ?? value}
      className={`inline-block rounded-full px-3 py-1 text-xl font-bold leading-none ${behaviorTone(value)}`}>{minus(value)}</span>
  );
}
