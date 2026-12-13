/**
 * Brand marks — SAMPA (سمپا نوت).
 *
 *   • <SampaAppMark size={28} />   — new SAMPA brand mark on transparent background
 *   • <SampaWordmark height={18} /> — full «SAMPA» typography logotype
 */
import sampaLogoSvg from '@/assets/brand/sampa-logo.svg?raw';
import sampaSSvg from '@/assets/brand/sampa-s.svg?raw';

const LOGO_ASPECT = 1798 / 321;

export function SampaAppMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center text-ink-900 dark:text-white ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="grid h-full w-full place-items-center [&>svg]:block [&>svg]:h-full [&>svg]:w-auto"
        dangerouslySetInnerHTML={{ __html: sampaSSvg }}
      />
    </span>
  );
}

export function SampaWordmark({
  height = 18,
  title = 'سمپا نوت',
  className = '',
}: {
  height?: number;
  title?: string;
  className?: string;
}) {
  return (
    <span
      dir="ltr"
      role="img"
      aria-label={title}
      className={`inline-flex shrink-0 items-center text-ink-900 dark:text-white [&>svg]:block [&>svg]:h-full [&>svg]:w-auto ${className}`}
      style={{ height, width: height * LOGO_ASPECT }}
      dangerouslySetInnerHTML={{ __html: sampaLogoSvg }}
    />
  );
}
