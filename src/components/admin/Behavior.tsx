import { BEHAVIORS } from '@/lib/pets';

/** El recuadro es siempre neutro: el color va sólo en los signos. */
const TONES: Record<string, string> = {
  '+++': 'text-green-500', '++-': 'text-lime-500', '++--': 'text-yellow-500',
  '--+': 'text-orange-500', '---': 'text-red-500',
};
export const behaviorTone = (v: string) => TONES[v] ?? 'text-ink';
/** El guion común es muy cortito: en pantalla se muestra el signo menos, del mismo ancho que el "+". */
export const minus = (v: string) => v.replaceAll('-', '−');

export default function Behavior({ value }: { value: string }) {
  return (
    <span role="img" aria-label={BEHAVIORS.find((b) => b.value === value)?.label ?? value}
      className={`inline-block rounded-full bg-ink/5 px-3 py-1 text-xl font-bold leading-none ${behaviorTone(value)}`}>{minus(value)}</span>
  );
}
