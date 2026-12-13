import {
  EraserIcon,
  HighlighterIcon,
  MagicWand3Icon,
  PaintBrushIcon,
  PenIcon,
  PencilIcon,
  type IconComponent,
} from '@/components/icons';
import type { PenTool } from './penStore';

/* ════════════════════════════════════════════════════════════════════════
   ابزارهای قلم — از همان مجموعه‌آیکن خود سایت (Solar / components/icons)

   جای تصویرسازی‌های سه‌بعدی، هر ابزار با همان آیکن‌های خطیِ بقیهٔ رابط نشان
   داده می‌شود؛ پس در نوار فوتر هم‌زبان سطل زباله و بقیهٔ کنترل‌هاست، در روز
   و شب درست دیده می‌شود و مثل آیکن، مقیاس‌پذیر است.
   ════════════════════════════════════════════════════════════════════════ */

const TOOL_ICONS: Record<PenTool, IconComponent> = {
  ballpoint: PencilIcon,
  pen: PenIcon,
  pencil: PencilIcon,
  highlighter: HighlighterIcon,
  marker: PaintBrushIcon,
  eraser: EraserIcon,
  laser: MagicWand3Icon,
};

export function PenToolArt({ tool }: { tool: PenTool }) {
  const Icon = TOOL_ICONS[tool] ?? PenIcon;
  return <Icon className={'pn-pen-pick-icon' + (tool === 'ballpoint' ? ' pn-ballpoint-icon' : '')} aria-hidden="true" />;
}
