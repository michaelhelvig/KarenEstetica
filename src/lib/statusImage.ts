export type StatusSlot = { time: string; free: boolean };
export type StatusDay = { date: string; weekday: number; closed: boolean; slots: StatusSlot[] };
export type StatusOptions = { strike: boolean; host: string; displayFont: string; bodyFont: string };

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

const W = 1080, MIN_H = 1920, PAD = 60, LABEL_W = 250;
const CHIP_W = 100, CHIP_H = 62, GAP = 12, CARD_PAD = 24, CARD_GAP = 22, HEADER_H = 400;

/** "NOVIEMBRE del 10 al 15" (o "27 OCTUBRE al 01 NOVIEMBRE" si cruza de mes) */
export function statusTitle(days: StatusDay[]) {
  if (!days.length) return '';
  const a = days[0].date.split('-'), b = days[days.length - 1].date.split('-');
  if (days.length === 1) return `${MESES[+a[1] - 1]} ${a[2]}`;
  return a[1] === b[1] ? `${MESES[+a[1] - 1]} del ${a[2]} al ${b[2]}` : `${a[2]} ${MESES[+a[1] - 1]} al ${b[2]} ${MESES[+b[1] - 1]}`;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Ajusta el tamaño de la fuente hasta que el texto entre en maxW. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxW: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxW && s > 18) { s -= 2; ctx.font = `${weight} ${s}px ${family}`; }
}

/** Dibuja la imagen (formato historia 9:16) con los turnos de la semana. Las fuentes ya deben estar cargadas. */
export function drawStatusImage(canvas: HTMLCanvasElement, days: StatusDay[], o: StatusOptions) {
  const ctx = canvas.getContext('2d')!;
  const perRow = Math.floor((W - 2 * PAD - 28 - LABEL_W + GAP) / (CHIP_W + GAP));

  // --- medidas ---
  const rows = days.map((d) => {
    const n = d.closed ? 0 : (o.strike ? d.slots : d.slots.filter((s) => s.free)).length;
    return Math.max(1, Math.ceil(n / perRow));
  });
  const heights = rows.map((r) => Math.max(128, r * CHIP_H + (r - 1) * GAP + 2 * CARD_PAD));
  const cardsH = heights.reduce((a, b) => a + b, 0) + Math.max(0, days.length - 1) * CARD_GAP;
  const contentH = HEADER_H + cardsH + 70 + 36 + 90;
  const H = Math.max(MIN_H, contentH + 80);
  const oy = (H - contentH) / 2;
  canvas.width = W;
  canvas.height = H;

  // --- fondo ---
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#F29AB8');
  g.addColorStop(1, '#C0577F');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, r] of [[990, 170, 220], [70, 560, 120], [1010, 950, 150], [50, 1380, 190], [960, 1720, 170]]) {
    ctx.beginPath();
    ctx.arc(x, y * (H / MIN_H), r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
  }

  // --- encabezado ---
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `700 36px ${o.bodyFont}`;
  ctx.fillText('Karen Estética Canina', W / 2, oy + 90);
  ctx.fillStyle = '#FFFFFF';
  fit(ctx, '🐶 TURNOS 💞', 800, 140, o.displayFont, W - 2 * PAD);
  ctx.fillText('🐶 TURNOS 💞', W / 2, oy + 235);
  ctx.fillStyle = '#FFE3A8';
  fit(ctx, statusTitle(days), 800, 58, o.displayFont, W - 2 * PAD);
  ctx.fillText(statusTitle(days), W / 2, oy + 325);

  // --- una tarjeta por día ---
  let y = oy + HEADER_H;
  days.forEach((d, i) => {
    const h = heights[i];
    const cy = y + h / 2;
    rr(ctx, PAD, y, W - 2 * PAD, h, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    fit(ctx, DIAS[d.weekday], 800, 44, o.displayFont, LABEL_W - 55);
    ctx.fillText(DIAS[d.weekday], PAD + 30, cy - 2);
    ctx.fillStyle = '#FFE3A8';
    ctx.font = `700 30px ${o.bodyFont}`;
    ctx.fillText(`${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`, PAD + 30, cy + 40);

    const list = d.closed ? [] : o.strike ? d.slots : d.slots.filter((s) => s.free);
    const x0 = PAD + LABEL_W;
    if (!list.length) {
      ctx.fillStyle = '#FFE3A8';
      ctx.font = `800 40px ${o.displayFont}`;
      ctx.fillText(d.closed ? 'Cerrado' : 'Completo', x0, cy + 14);
    } else {
      const r = rows[i];
      const top = y + (h - (r * CHIP_H + (r - 1) * GAP)) / 2;
      list.forEach((s, k) => {
        const cx = x0 + (k % perRow) * (CHIP_W + GAP);
        const ty = top + Math.floor(k / perRow) * (CHIP_H + GAP);
        rr(ctx, cx, ty, CHIP_W, CHIP_H, 20);
        ctx.fillStyle = s.free ? '#FFFFFF' : 'rgba(255,255,255,0.10)';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.font = `700 30px ${o.bodyFont}`;
        ctx.fillStyle = s.free ? '#8A2F55' : 'rgba(255,255,255,0.55)';
        ctx.fillText(s.time, cx + CHIP_W / 2, ty + CHIP_H / 2 + 10);
        if (!s.free) {
          const tw = ctx.measureText(s.time).width / 2 + 4;
          ctx.beginPath();
          ctx.moveTo(cx + CHIP_W / 2 - tw, ty + CHIP_H / 2);
          ctx.lineTo(cx + CHIP_W / 2 + tw, ty + CHIP_H / 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      });
    }
    y += h + CARD_GAP;
  });

  // --- pie ---
  const fy = y - CARD_GAP + 70;
  ctx.textAlign = 'center';
  if (o.strike) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `600 28px ${o.bodyFont}`;
    ctx.fillText('Los horarios tachados ya están reservados', W / 2, fy);
  }
  rr(ctx, (W - 780) / 2, fy + 36, 780, 90, 45);
  ctx.fillStyle = '#FFE3A8';
  ctx.fill();
  ctx.fillStyle = '#8A2F55';
  const cta = `Sacá tu turno en ${o.host}`;
  fit(ctx, cta, 800, 38, o.displayFont, 720);
  ctx.fillText(cta, W / 2, fy + 36 + 58);
}
