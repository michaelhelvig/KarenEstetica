import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { isUuid } from '@/lib/pets';
import { cropOf, photoResponse } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';

/** GET -> la foto completa de una visita | GET ?recorte=1 -> la encuadrada (o la completa, en las visitas viejas que no la tienen) */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; visitId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { id, visitId } = await params;
  if (!isUuid(id) || !isUuid(visitId)) return photoResponse(null);
  const { data } = await db().from('pet_visits').select('photo_path').eq('id', visitId).eq('pet_id', id).maybeSingle();
  const path = data?.photo_path as string | null | undefined;
  return path && new URL(req.url).searchParams.has('recorte') ? photoResponse(cropOf(path), path) : photoResponse(path);
}
