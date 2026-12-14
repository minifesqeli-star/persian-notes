import { useMemo } from 'react';
import { resolveNoteEduBlocks, resolveNoteTypography } from '@/utils/noteDesignCss';
import { resolvePageGeometry, resolvePageLayout } from '@/utils/pageGeometry';
import { DEFAULT_BORDER_SETTINGS, type NoteDesign, type PageKind } from '@/types';

const alpha = (color: string, a: number) => `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;

const SHEET_TEXT =
  'قلب در هر دقیقه حدود هفتاد بار می‌تپد و خون را به همهٔ اندام‌های بدن می‌رساند. این حرکت را دستگاه الکتریکی قلب با نظم کنترل می‌کند.';

export interface NoteSheetPreviewProps {
  design: NoteDesign;
  pageKind?: PageKind;
  /** tiny version used inside the preset cards */
  compact?: boolean;
}

export function NoteSheetPreview({ design, pageKind = 'framed', compact = false }: NoteSheetPreviewProps) {
  const border = { ...DEFAULT_BORDER_SETTINGS, ...(design.border ?? {}) };
  const geometry = useMemo(() => resolvePageGeometry(design, pageKind), [design, pageKind]);
  const layout = resolvePageLayout(design);
  const t = resolveNoteTypography(design);
  const edu = resolveNoteEduBlocks(design);
  const ink = edu.borderColor || t.accentColor;
  const thick = Math.max(0.6, border.thickness ?? 1);
  const cq = (px: number) => `${((px / geometry.widthPx) * 100).toFixed(2)}cqw`;
  const at = (px: number, total: number) => `${((px / total) * 100).toFixed(2)}%`;
  const boxPadding = cq(edu.padding > 0 ? edu.padding : 8);
  const boxShadow = edu.shadow === 'raised'
    ? `${cq(0.6)} ${cq(1)} ${cq(2.4)} rgba(15,23,42,0.16)`
    : edu.shadow === 'soft'
      ? `${cq(0.4)} ${cq(0.6)} ${cq(1.4)} rgba(15,23,42,0.1)`
      : 'none';
  const frameInset = cq(5);
  const frameBase = { position: 'absolute' as const, pointerEvents: 'none' as const, borderRadius: cq(3) };

  const corner = cq(6);
  const cornerWidth = cq(0.9) ;
  const corners = [
    { top: frameInset, left: frameInset, borderTop: `${cornerWidth} solid ${border.secondaryColor}`, borderLeft: `${cornerWidth} solid ${border.secondaryColor}` },
    { top: frameInset, right: frameInset, borderTop: `${cornerWidth} solid ${border.secondaryColor}`, borderRight: `${cornerWidth} solid ${border.secondaryColor}` },
    { bottom: frameInset, left: frameInset, borderBottom: `${cornerWidth} solid ${border.secondaryColor}`, borderLeft: `${cornerWidth} solid ${border.secondaryColor}` },
    { bottom: frameInset, right: frameInset, borderBottom: `${cornerWidth} solid ${border.secondaryColor}`, borderRight: `${cornerWidth} solid ${border.secondaryColor}` },
  ];

  const frame = border.style === 'none' ? null : border.style === 'minimal' ? (
    <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(0.3)} solid ${alpha(border.primaryColor, 0.5)}` }} />
  ) : border.style === 'double' ? (
    <>
      <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(1.4)} double ${border.primaryColor}` }} />
      <div aria-hidden="true" style={{ ...frameBase, inset: `calc(${frameInset} + ${cq(2.6)})`, border: `${cq(0.2)} solid ${alpha(border.secondaryColor, 0.85)}` }} />
    </>
  ) : border.style === 'ornate' ? (
    <>
      <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(0.35 * thick)} solid ${border.primaryColor}` }} />
      <div aria-hidden="true" style={{ ...frameBase, inset: `calc(${frameInset} + ${cq(2.2)})`, border: `${cq(0.16)} solid ${alpha(border.secondaryColor, 0.9)}` }} />
      {corners.map((c, i) => (
        <div key={i} aria-hidden="true" style={{ position: 'absolute', width: corner, height: corner, ...c }} />
      ))}
    </>
  ) : (
    <>
      <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(0.55 * thick)} solid ${border.primaryColor}` }} />
      <div aria-hidden="true" style={{ ...frameBase, inset: `calc(${frameInset} + ${cq(2)})`, border: `${cq(0.18)} solid ${alpha(border.secondaryColor, 0.9)}` }} />
    </>
  );

  const title = (
    <div
      style={{
        fontSize: cq(t.fontSize * t.h1Scale),
        fontWeight: 800,
        lineHeight: 1.22,
        color: t.headingColor,
        marginBottom: cq(t.headingSpacing),
      }}
    >
      سیکل قلبی
    </div>
  );

  const subhead = !compact && (
    <div
      style={{
        fontSize: cq(t.fontSize * t.h2Scale),
        fontWeight: 700,
        lineHeight: 1.3,
        color: t.headingColor,
        paddingBottom: cq(1.4),
        marginBottom: cq(t.headingSpacing),
        borderBottom: `${cq(0.26)} solid ${alpha(t.accentColor, 0.22)}`,
      }}
    >
      مراحل انقباض
    </div>
  );

  const paragraph = compact ? (
    <>
      {[96, 84, 68].map((w, i) => (
        <div
          key={i}
          style={{ height: cq(1.6), width: `${w}%`, margin: `${cq(2.2)} 0`, borderRadius: cq(0.8), background: t.textColor, opacity: 0.35 }}
        />
      ))}
    </>
  ) : (
    <p style={{ margin: `0 0 ${cq(t.paragraphSpacing)}`, fontSize: cq(t.fontSize), color: t.textColor }}>
      {SHEET_TEXT}
    </p>
  );

  const box = (
    <div
      style={{
        margin: `${cq(6)} 0`,
        padding: boxPadding,
        borderStyle: edu.borderStyle,
        borderWidth: cq(edu.borderWidth),
        borderColor: ink,
        borderRadius: cq(edu.radius),
        background: edu.base === 'minimal' ? 'transparent' : alpha(ink, edu.tint === 'strong' ? 0.16 : 0.08),
        boxShadow,
        borderInlineStartWidth: edu.accentBar === 'none' ? undefined : cq(Math.max(2, edu.borderWidth * 3)),
        borderInlineStartColor: edu.accentBar === 'none' ? undefined : ink,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: cq(3),
          padding: edu.titleBar === 'none' ? 0 : `${cq(1.6)} ${cq(4)}`,
          borderRadius: cq(Math.max(0, edu.radius - 2)),
          background: edu.titleBar === 'full' ? ink : edu.titleBar === 'soft' ? alpha(ink, 0.14) : 'transparent',
          color: edu.titleBar === 'full' ? '#ffffff' : ink,
          fontWeight: edu.titleWeight >= 700 ? 700 : 600,
          fontSize: cq(t.fontSize * 0.9),
        }}
      >
        {edu.iconsVisible && (
          <span aria-hidden="true" style={{ width: cq(3), height: cq(3), borderRadius: '50%', background: 'currentColor', opacity: 0.85, flex: 'none' }} />
        )}
        نکتهٔ مهم
      </div>
      {compact ? (
        <div style={{ height: cq(1.4), width: '78%', marginTop: cq(3.4), borderRadius: cq(0.8), background: t.textColor, opacity: 0.3 }} />
      ) : (
        <p style={{ margin: `${cq(4)} 0 0`, fontSize: cq(t.fontSize * 0.94), color: t.textColor, opacity: 0.92 }}>
          بازگشت خون از سیاهرگ‌ها به دهلیز راست آغاز چرخهٔ قلبی است.
        </p>
      )}
    </div>
  );

  return (
    <div
      dir="rtl"
      data-sheet-style={border.style}
      className="pn-sheet-preview"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: '#ffffff',
        fontFamily: `'${t.fontFamily}', Vazirmatn, Tahoma, sans-serif`,
        color: t.textColor,
      }}
    >
      {frame}
      <div
        style={{
          position: 'absolute',
          left: at(geometry.writable.x, geometry.widthPx),
          top: at(geometry.writable.y, geometry.heightPx),
          width: at(geometry.writable.width, geometry.widthPx),
          height: at(geometry.writable.height, geometry.heightPx),
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          textAlign: 'justify',
        }}
      >
        {!compact && geometry.running.headerEnabled && (layout.header?.text ?? '') && (
          <div
            style={{
              flex: 'none',
              textAlign: border.style === 'minimal' ? 'start' : 'center',
              fontSize: cq(t.fontSize * 0.72),
              color: t.mutedColor,
              marginBottom: cq(6),
              paddingBottom: cq(2),
              borderBottom: border.style === 'minimal' ? 'none' : `${cq(0.16)} solid ${alpha(border.secondaryColor, 0.8)}`,
            }}
          >
            {layout.header?.text}
          </div>
        )}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: `repeat(${compact ? 1 : geometry.columns.count}, minmax(0, 1fr))`,
            columnGap: cq(geometry.columns.gapPx),
            overflow: 'hidden',
          }}
        >
          {Array.from({ length: compact ? 1 : geometry.columns.count }).map((_, col) => (
            <div
              key={col}
              style={{
                minWidth: 0,
                overflow: 'hidden',
                paddingInlineStart: col > 0 ? cq(8) : undefined,
                borderInlineStart: col > 0 && geometry.columns.separator ? `${cq(0.16)} solid ${alpha(t.mutedColor, 0.4)}` : undefined,
              }}
            >
              {col === 0 && title}
              {col === 0 && subhead}
              {col === 0 && paragraph}
              {compact ? box : col > 0 ? paragraph : null}
              {!compact && col === 0 && box}
            </div>
          ))}
        </div>
        {!compact && geometry.running.footerEnabled && (layout.footer?.text ?? '') && (
          <div
            style={{
              flex: 'none',
              textAlign: border.style === 'minimal' ? 'start' : 'center',
              fontSize: cq(t.fontSize * 0.7),
              color: t.mutedColor,
              paddingTop: cq(2),
              marginTop: cq(4),
              borderTop: border.style === 'minimal' ? 'none' : `${cq(0.16)} solid ${alpha(border.secondaryColor, 0.6)}`,
            }}
          >
            {layout.footer?.text}
          </div>
        )}
        {!compact && geometry.running.pageNumber?.enabled && (
          <div
            style={{
              flex: 'none',
              fontSize: cq(t.fontSize * 0.7),
              color: t.mutedColor,
              textAlign:
                geometry.running.pageNumber.position === 'start'
                  ? 'start'
                  : geometry.running.pageNumber.position === 'end'
                    ? 'end'
                    : 'center',
            }}
          >
            {geometry.running.pageNumber.format === 'persian' ? '۱' : '1'}
          </div>
        )}
      </div>
    </div>
  );
}
