import { NextResponse } from 'next/server';
import { denied } from '@/lib/guard';
import { photoResponse } from '@/lib/petPhotos';

export const dynamic = 'force-dynamic';

/** GET /api/admin/photo/<archivo>.jpg -> una foto del bucket privado, sin consultar la base. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const no = await denied(); if (no) return no;
  const { file } = await params;
  if (!/^[0-9a-f-]{36}(-recorte)?\.jpg$/.test(file)) return NextResponse.json({ error: 'Sin foto' }, { status: 404 });
  return photoResponse(file);
}
