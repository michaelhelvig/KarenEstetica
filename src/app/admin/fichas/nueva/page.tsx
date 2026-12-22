'use client';
import { useRouter } from 'next/navigation';
import PetForm from '@/components/admin/PetForm';

export default function NuevaFicha() {
  const router = useRouter();
  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-extrabold">Nueva mascota</h1>
      <PetForm onSaved={(id) => router.replace(`/admin/fichas/${id}`)} onCancel={() => router.push('/admin/fichas')} />
    </div>
  );
}
