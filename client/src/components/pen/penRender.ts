import type { PenStroke } from './penStore';
import { strokeGeometry } from './penStroke';
import { inkBounds } from './penErase';

/* ════════════════════════════════════════════════════════════════════════
   جوهر → PNG: خروجی نهایی قلم برای PDF / چاپ

   همان هندسه‌ای که روی صفحه دیده می‌شود (penStroke) روی canvas کشیده
   می‌شود؛ پس خط خروجی و خط روی برگه یکی‌اند، فقط با کیفیت ۲×.
   ════════════════════════════════════════════════════════════════════════ */

const A4_W = 794;
const A4_H = 1123;
const SCALE = 2;

function drawShape(ctx: CanvasRenderingContext2D, stroke: PenStroke) {
  const bounds = inkBounds(stroke.points);
  if (!bounds) return;
  const { left: minX, top: minY, right: maxX, bottom: maxY } = bounds;
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (stroke.shape === 'rect') {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(minX, minY, Math.max(1, maxX - minX), Math.max(1, maxY - minY), 4);
    else ctx.rect(minX, minY, Math.max(1, maxX - minX), Math.max(1, maxY - minY));
    ctx.stroke();
  } else if (stroke.shape === 'line') {
    const a = stroke.points[0]!, b = stroke.points[stroke.points.length - 1]!;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse((minX + maxX) / 2, (minY + maxY) / 2, Math.max(1, (maxX - minX) / 2), Math.max(1, (maxY - minY) / 2), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: PenStroke) {
  if (stroke.shape) {
    drawShape(ctx, stroke);
    return;
  }
  const geometry = strokeGeometry(stroke);
  if (!geometry) return;
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.fillStyle = stroke.color;
  if (geometry.blend === 'multiply') ctx.globalCompositeOperation = 'multiply';
  const path = new Path2D(geometry.d);
  for (const cap of geometry.caps) {
    const target = stroke.rendering ? path : new Path2D();
    target.moveTo(cap.x + cap.r, cap.y);
    target.arc(cap.x, cap.y, cap.r, 0, Math.PI * 2);
    if (!stroke.rendering) ctx.fill(target);
  }
  ctx.fill(path);
  ctx.restore();
}

/** strokes یک صفحه را به PNG شفاف A4 (۲× برای چاپ شارپ) تبدیل می‌کند */
export function strokesToPng(strokes: PenStroke[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = A4_W * SCALE;
  canvas.height = A4_H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(SCALE, SCALE);
  for (const stroke of strokes) drawStroke(ctx, stroke);
  return canvas.toDataURL('image/png');
}
