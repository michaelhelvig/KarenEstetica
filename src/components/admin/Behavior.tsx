import { BEHAVIORS } from '@/lib/pets';

export const behaviorTone = (v: string) => (v.startsWith('+') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800');
/** El guion común es muy cortito: en pantalla se muestra el signo menos, del mismo ancho que el "+". */
export const minus = (v: string) => v.replaceAll('-', '−');

export default function Behavior({ value }: { value: string }) {
  return (
    <span role="img" aria-label={BEHAVIORS.find((b) => b.value === value)?.label ?? value}
      className={`inline-block rounded-full px-3 py-1 text-xl font-bold leading-none ${behaviorTone(value)}`}>{minus(value)}</span>
  );
}
