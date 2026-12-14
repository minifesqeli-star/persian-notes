import { useEffect, useRef, useState, type ReactElement } from 'react';
import { PauseIcon, PlayIcon } from '@/components/icons';
import { faDigits } from '@/utils/fa';
import type { GuideSceneId } from '@/wiki/articles';

const STEP_MS = 4200;

const SCENES: Record<GuideSceneId, { label: string; captions: string[] }> = {
  overview: {
    label: 'از صفحهٔ خالی تا جزوهٔ منظم',
    captions: [
      'یک جزوه با عنوان و موضوع مشخص شروع می‌شود.',
      'صفحه‌ها کنار هم می‌نشینند و ساختار جزوه شکل می‌گیرد.',
      'تغییرات خودکار ذخیره می‌شوند؛ نوشتن قطع نمی‌شود.',
    ],
  },
  organize: {
    label: 'جزوه‌ها، موضوع‌ها و جستجو',
    captions: [
      'جزوه‌ها را به موضوع‌های مشخص وصل کنید.',
      'با جستجوی سراسری، صفحهٔ موردنظر را پیدا کنید.',
      'جزوه‌های مهم را ستاره‌دار کنید تا همیشه در دسترس باشند.',
    ],
  },
  editor: {
    label: 'نوشتن و قالب‌بندی در ویرایشگر',
    captions: [
      'در خط خالی «/» را بزنید تا منوی بلوک باز شود.',
      'بلوک مناسب را انتخاب کنید: جدول، فرمول، تصویر یا کادر آموزشی.',
      'متن را انتخاب کنید و قالب‌بندی را از نوار ابزار اعمال کنید.',
    ],
  },
  ai: {
    label: 'ساخت هوشمند، با بازبینی شما',
    captions: [
      'متن خام را وارد و نوع خروجی را انتخاب کنید.',
      'هوش مصنوعی ساختار و بلوک‌های جزوه را پیشنهاد می‌دهد.',
      'پیش‌نویس را ببینید و فقط با تأیید خودتان درج کنید.',
    ],
  },
  collab: {
    label: 'همکاری زنده و پیشنهادها',
    captions: [
      'همکاران را به گروه دعوت کنید.',
      'حضور، مکان‌نما و تغییرات را زنده ببینید.',
      'پیشنهادها را بازبینی و تأیید یا رد کنید.',
    ],
  },
  export: {
    label: 'از سند تا PDF و Word',
    captions: [
      'پیش‌نمایش، صفحه‌ها و قاب‌های واقعی سند را نشان می‌دهد.',
      'PDF و چاپ همان ساختار صفحه‌بندی را حفظ می‌کنند.',
      'Word با بلوک‌ها و جدول‌های قابل ویرایش ساخته می‌شود.',
    ],
  },
  security: {
    label: 'نشست‌ها، کلیدها و حریم خصوصی',
    captions: [
      'ورود، یک نشست اختصاصی و امن می‌سازد.',
      'با تغییر رمز، نشست‌های دیگر باطل می‌شوند.',
      'کلیدها و داده‌های حساس رمزنگاری‌شده می‌مانند.',
    ],
  },
  shortcuts: {
    label: 'با صفحه‌کلید سریع‌تر بنویسید',
    captions: [
      'با «/» منوی بلوک را باز کنید.',
      'با Ctrl+S همین حالا ذخیره کنید.',
      'با Ctrl+Shift+F وارد حالت تمرکز شوید.',
    ],
  },
};

function OverviewScene() {
  return (
    <>
      <div className="gm-orb" />
      <div className="gm-float gm-ov-page gm-ov-a"><b>جزوه</b><i /><i /><i /></div>
      <div className="gm-float gm-ov-page gm-ov-b"><b>صفحه ۲</b><i /><i /><i /><i /></div>
      <div className="gm-float gm-ov-page gm-ov-c"><b>صفحه ۳</b><i /><i /></div>
      <span className="gm-tag gm-tag-a">موضوع</span>
      <span className="gm-tag gm-tag-b">ذخیرهٔ خودکار</span>
    </>
  );
}

function OrganizeScene() {
  return (
    <>
      <div className="gm-folder gm-folder-a"><b>موضوع A</b><i /></div>
      <div className="gm-folder gm-folder-b"><b>موضوع B</b><i /></div>
      <div className="gm-mini gm-note-a"><i /><i /></div>
      <div className="gm-mini gm-note-b"><i /><i /></div>
      <div className="gm-mini gm-note-c"><i /><i /></div>
      <div className="gm-searchbeam" />
      <div className="gm-searchbox">جستجو در همهٔ جزوه‌ها…</div>
    </>
  );
}

function EditorScene() {
  return (
    <>
      <div className="gm-sheet">
        <div className="gm-toolbar"><i /><i /><i /></div>
        <div className="gm-copy">
          <i /><i /><i className="short" /><i /><i className="short" />
        </div>
        <span className="gm-caret" />
        <div className="gm-slash">
          <b>/</b>
          <span>فهرست</span>
          <span>جدول</span>
          <span>فرمول</span>
        </div>
        <div className="gm-selectbar">B&nbsp; I&nbsp; U&nbsp; •</div>
      </div>
    </>
  );
}

function AiScene() {
  return (
    <>
      <div className="gm-source">
        <b>متن خام</b>
        <i /><i /><i /><i className="short" />
      </div>
      <div className="gm-scan" />
      <div className="gm-ai-output">
        <b>پیش‌نویس</b>
        <i /><i /><i /><i className="short" />
      </div>
      <span className="gm-ai-badge">ساختار پیشنهادی</span>
    </>
  );
}

function CollabScene() {
  return (
    <>
      <div className="gm-collab-doc"><i /><i /><i /><i className="short" /><i /></div>
      <span className="gm-live-cursor gm-cursor-a">نیلوفر</span>
      <span className="gm-live-cursor gm-cursor-b">سالار</span>
      <div className="gm-proposal">
        <b>پیشنهاد ویرایش</b>
        <i className="del" /><i className="add" />
        <span>پذیرش</span>
      </div>
    </>
  );
}

function ExportScene() {
  return (
    <>
      <div className="gm-export-page"><b>جزوه</b><i /><i /><i /></div>
      <div className="gm-export-chips">
        <span>PDF</span>
        <span>Word</span>
        <span>چاپ</span>
      </div>
      <div className="gm-export-progress"><i /></div>
    </>
  );
}

function SecurityScene() {
  return (
    <>
      <div className="gm-lock"><span /></div>
      <div className="gm-session-list">
        <div><i />مرورگر — دستگاه دیگر</div>
        <div><i />مرورگر — دستگاه دیگر</div>
        <div className="current"><i />این دستگاه</div>
      </div>
      <span className="gm-key">کلید رمزنگاری‌شده</span>
    </>
  );
}

function ShortcutsScene() {
  return (
    <>
      <div className="gm-keycaps">
        <kbd>/</kbd>
        <kbd>Ctrl</kbd>
        <kbd>S</kbd>
        <kbd>Shift</kbd>
        <kbd>F</kbd>
      </div>
      <div className="gm-key-label">درج بلوک، ذخیره، تمرکز</div>
    </>
  );
}

const VISUALS: Record<GuideSceneId, () => ReactElement> = {
  overview: OverviewScene,
  organize: OrganizeScene,
  editor: EditorScene,
  ai: AiScene,
  collab: CollabScene,
  export: ExportScene,
  security: SecurityScene,
  shortcuts: ShortcutsScene,
};

export function GuideMotion({ scene, title }: { scene: GuideSceneId; title?: string }) {
  const meta = SCENES[scene];
  const Visual = VISUALS[scene];
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reduced || paused || !visible) return;
    const timer = window.setInterval(() => {
      setStep((value) => (value + 1) % meta.captions.length);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [reduced, paused, visible, meta.captions.length]);

  return (
    <div className="g-player" ref={rootRef} role="region" aria-label={title ?? meta.label}>
      <div className="gm-stage" data-scene={scene} data-step={step}
        data-paused={paused || reduced || !visible} aria-hidden="true">
        <div className="gm-grid" />
        <Visual />
      </div>
      <div className="g-player-controls">
        {!import.meta.env.SSR && !reduced && (
          <button type="button" className="g-play" aria-label={paused ? 'ادامهٔ پخش' : 'مکث'}
            onClick={() => setPaused(!paused)}>
            {paused ? <PlayIcon size={19} /> : <PauseIcon size={19} />}
          </button>
        )}
        <p aria-live={paused || reduced ? 'polite' : 'off'}>{meta.captions[step]}</p>
        <div className="g-track" hidden={import.meta.env.SSR}>
          {meta.captions.map((caption, i) => (
            <button type="button" key={caption} aria-label={`نمایش بخش ${faDigits(i + 1)}`}
              aria-pressed={i === step} onClick={() => { setPaused(true); setStep(i); }} />
          ))}
        </div>
      </div>
    </div>
  );
}
