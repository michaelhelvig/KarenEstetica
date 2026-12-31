// Compresión de fotos en el navegador, antes de subirlas.
// Cuenta para el plan free de Supabase (1 GB de archivos): cada visita con foto ocupa como mucho 230 KB,
// así que 50 mascotas con 20 fotos cada una son unos 230 MB.
export const FULL = { side: 1200, kb: 170 }; // foto completa de una visita, la que se abre en grande
export const SQUARE = { side: 600, kb: 60 }; // encuadrada: perfil, grilla de fichas e historial

/** Dibuja una parte de la foto y la guarda en JPEG, bajando la calidad de a poco hasta que entre en el peso. */
export async function compress(img: HTMLImageElement, area: { x: number; y: number; w: number; h: number }, limit: { side: number; kb: number }): Promise<Blob> {
  const k = Math.min(1, limit.side / Math.max(area.w, area.h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(area.w * k));
  c.height = Math.max(1, Math.round(area.h * k));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; // los PNG transparentes quedarían con fondo negro
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, area.x, area.y, area.w, area.h, 0, 0, c.width, c.height);
  let blob: Blob | null = null;
  for (const q of [0.82, 0.72, 0.62, 0.5, 0.38]) {
    blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= limit.kb * 1024) break;
  }
  if (!blob) throw new Error('sin imagen');
  return blob;
}

/** Si el navegador sabe abrir esa imagen. */
function opens(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  return new Promise<boolean>((done) => {
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}

/**
 * Deja la foto elegida en un formato que el navegador pueda abrir.
 * Muchos Samsung y iPhone guardan en HEIC ("alta eficiencia"), que Chrome no abre: esas se pasan a JPEG en el mismo celular.
 * El conversor pesa unos 3 MB, así que se baja sólo cuando aparece una. Lanza un error con el texto para mostrar.
 */
export async function readable(file: File): Promise<Blob> {
  if (await opens(file)) return file;
  const mb = `${(file.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  const kind = file.name.match(/\.(\w{1,5})$/)?.[1] ?? (file.type.replace('image/', '') || 'desconocido');
  const capture = 'Hacele una captura de pantalla y subí la captura.';
  let bytes: ArrayBuffer;
  try { bytes = await file.arrayBuffer(); } catch { throw new Error(`El celular no nos dejó leer esa foto (${kind}, ${mb}). ${capture}`); }
  const copy = new Blob([bytes]);
  try {
    if (new TextDecoder().decode(bytes.slice(4, 8)) === 'ftyp') { // así empiezan los HEIC, se llame como se llame el archivo
      const { heicTo } = await import('heic-to/next');
      return await heicTo({ blob: copy, type: 'image/jpeg', quality: 0.92 });
    }
    if (await opens(copy)) return copy;
  } catch (e) { console.error('[foto]', e); }
  throw new Error(`No pudimos abrir esa foto (${kind}, ${mb}). ${capture}`);
}

/** Comprime una foto entera, sin recortarla. */
export async function compressFull(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return compress(img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }, FULL);
}
