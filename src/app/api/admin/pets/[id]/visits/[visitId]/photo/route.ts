import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import { isAdmin } from '@/lib/adminAuth';
import { isUuid } from '@/lib/pets';
import { photoResponse } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';

/** GET -> la foto de una visita */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; visitId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { id, visitId } = await params;
  if (!isUuid(id) || !isUuid(visitId)) return photoResponse(null);
  const { data } = await db().from('pet_visits').select('photo_path').eq('id', visitId).eq('pet_id', id).maybeSingle();
  return photoResponse(data?.photo_path);
}
