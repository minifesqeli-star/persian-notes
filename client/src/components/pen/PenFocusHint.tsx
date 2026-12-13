import { useEffect, useRef, useState } from 'react';
import { MaximizeIcon } from '@/components/icons';

const detectedKey = 'pn-stylus-detected-v1';
const tipKey = 'pn-pen-focus-hint-v1:';
const shown = new Set<string>();

function alreadyShown(key: string) {
  try { return shown.has(key) || localStorage.getItem(key) === '1'; }
  catch { return shown.has(key); }
}

export function PenFocusHint({ enabled, userId, onFocus }: {
  enabled: boolean;
  userId?: string;
  onFocus: () => void;
}) {
  const hasPen = useRef(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const key = tipKey + (userId ?? 'device');
    try { hasPen.current ||= localStorage.getItem(detectedKey) === '1'; } catch {}

    function reveal() {
      if (!enabled || !hasPen.current || alreadyShown(key)) return;
      shown.add(key);
      try { localStorage.setItem(key, '1'); } catch {}
      setVisible(true);
    }

    function detect(event: PointerEvent) {
      // Touch and mouse input alone do not tell us whether this device supports an active stylus.
      if (event.pointerType !== 'pen') return;
      if (!hasPen.current) {
        hasPen.current = true;
        try { localStorage.setItem(detectedKey, '1'); } catch {}
      }
      reveal();
    }

    if (enabled) reveal();
    else setVisible(false);
    window.addEventListener('pointerover', detect, true);
    window.addEventListener('pointerdown', detect, true);
    return () => {
      window.removeEventListener('pointerover', detect, true);
      window.removeEventListener('pointerdown', detect, true);
    };
  }, [enabled, userId]);

  if (!enabled || !visible) return null;
  return (
    <aside className="pn-pen-focus-hint" dir="rtl" aria-label="راهنمای حالت قلم">
      <p role="status">برای فضای بیشتر هنگام نوشتن و رسم، «حالت تمرکز» را از گوشهٔ بالای سمت چپ روشن کنید.</p>
      <div>
        <button type="button" onClick={() => { setVisible(false); onFocus(); }}>
          <MaximizeIcon aria-hidden="true" />
          روشن‌کردن حالت تمرکز
        </button>
        <button type="button" onClick={() => setVisible(false)}>بستن</button>
      </div>
    </aside>
  );
}
