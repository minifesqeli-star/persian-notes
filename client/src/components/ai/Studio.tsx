import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Book2Icon, CheckIcon, ChecklistIcon, DocumentTextIcon, FolderTreeIcon, LayersIcon, LayoutListIcon, MicrophoneIcon, StarsIcon } from '@/components/icons';
import type { AINoteType } from '@/types';
import { faDigits } from '@/utils/fa';
import './studio.css';

type Mode = 'text' | 'voice';
type ModeProps = { mode: Mode; onMode: (value: Mode) => void; disabled: boolean };

const MODES: Array<{ id: Mode; title: string; hint: string; Icon: typeof DocumentTextIcon }> = [
  { id: 'text', title: 'از متن', hint: 'متن درس را بچسبان یا فایل متنی را رها کن', Icon: DocumentTextIcon },
  { id: 'voice', title: 'از صدا', hint: 'فایل صوتی کلاس یا ضبط با میکروفون', Icon: MicrophoneIcon },
];

/** Two separate entrance forms — not one toggle. Each source keeps its own
 *  form and its own flow; switching never resets the other one. */
export function SourceTabs({ mode, onMode, disabled }: ModeProps) {
  return (
    <div className="luna-modes" role="group" aria-label="منبع جزوه">
      {MODES.map(({ id, title, hint, Icon }) => (
        <button key={id} type="button" disabled={disabled} aria-pressed={mode === id} onClick={() => onMode(id)}>
          <span className="luna-mode-icon" aria-hidden="true"><Icon /></span>
          <span className="luna-mode-copy"><strong>{title}</strong><small>{hint}</small></span>
          <span className="luna-mode-check" aria-hidden="true">{mode === id ? <CheckIcon /> : null}</span>
        </button>
      ))}
    </div>
  );
}

/** Shared, honest progress for long single-request generations. */
export function GenerationProgress({ elapsed, stages, estimate = 45 }: {
  elapsed: number; stages: string[]; estimate?: number;
}) {
  const percent = Math.min(96, Math.max(4, Math.round((elapsed / estimate) * 100)));
  const stage = Math.min(stages.length - 1, Math.floor((percent / 100) * stages.length));
  return (
    <div role="status" aria-live="polite" className="luna-progress">
      <div className="luna-progress-head">
        <span>{stages[stage]}</span>
        <bdi dir="ltr">{faDigits(percent)}٪</bdi>
      </div>
      <div className="luna-progress-track" aria-hidden="true">
        <div className="luna-progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <ol className="luna-progress-steps" aria-hidden="true">
        {stages.map((label, index) => (
          <li key={label} className={index < stage ? 'done' : index === stage ? 'active' : ''}>
            <span />{label}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function StudioHeader({ mode, disabled, current, onBack, active, finished = false, modes }: Omit<ModeProps, 'onMode'> & {
  current: number; onBack: (index: number) => void; active: boolean; finished?: boolean; modes?: ReactNode;
}) {
  const steps = ['منبع', ...(mode === 'voice' ? ['بازبینی متن'] : []), 'طراحی', 'تأیید و ذخیره'];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!active) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }, [current, active, finished]);

  return (
    <header className="luna-header">
      <div className="luna-header-copy">
        <h1 tabIndex={-1} ref={heading}><StarsIcon aria-hidden="true" /> نوتی</h1>
        {current === 0 && <p>متن درس یا صدای کلاس را بده؛ نوتی آن را به جزوه‌ای مرتب و آمادهٔ ویرایش تبدیل می‌کند.</p>}
        <ol className="luna-steps" aria-label="مراحل ساخت جزوه">
          {steps.map((label, index) => (
            <li key={label} aria-current={current === index && !finished ? 'step' : undefined}
              className={index < current || finished ? 'complete' : ''}>
              <button disabled={index >= current || disabled || finished} onClick={() => onBack(index)}
                title={index === 0 && mode === 'voice' ? 'بارگذاری و برش صدا' : label}>
                <b>{index < current || finished ? <CheckIcon /> : faDigits(index + 1)}</b>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </div>
      {modes && <div className="luna-header-modes">{modes}</div>}
    </header>
  );
}

const formats = {
  full: [Book2Icon, 'جزوهٔ کامل و آموزشی', 'توضیح درس همراه با تعریف و مثال'],
  exam: [ChecklistIcon, 'جزوهٔ امتحانی', 'نکته‌های کلیدی و سؤال‌های مهم'],
  summary: [LayoutListIcon, 'خلاصه مرور سریع', 'مرور فشردهٔ مفاهیم اصلی'],
  flashcards: [LayersIcon, 'فلش‌کارت', 'پرسش و پاسخ برای تمرین و یادآوری'],
  tree: [FolderTreeIcon, 'نمودار درختی', 'نمایش ارتباط بین موضوع‌ها'],
} as const;

export function OutputPicker({ types, selected, onSelect }: {
  types: { id: AINoteType }[]; selected: AINoteType; onSelect: (id: AINoteType) => void;
}) {
  return (
    <fieldset className="luna-output rounded-xl bg-surface-1 pn-shadow-card">
      <legend>نوع جزوه</legend>
      {types.map(({ id }) => {
        const [Icon, label, detail] = formats[id];
        return (
          <label key={id}>
            <span className="luna-symbol" aria-hidden="true"><Icon /></span>
            <span><strong>{label}</strong><small>{detail}</small></span>
            <input type="radio" name="ai-note-type" value={id} checked={selected === id} onChange={() => onSelect(id)} />
          </label>
        );
      })}
    </fieldset>
  );
}

export function SourceWorkspace({ tabs, source, metadata, output, actions }: {
  tabs?: ReactNode; source: ReactNode; metadata: ReactNode; output: ReactNode; actions: ReactNode;
}) {
  // One form per source: the two radio groups stay independent, and only the
  // active source is mounted by the host, so nothing bleeds between them.
  return (
    <form className="luna-workspace" onSubmit={(event) => event.preventDefault()}>
      <section className="luna-source rounded-xl bg-surface-1 pn-shadow-card">
        <h2>منبع جزوه</h2>
        {tabs}
        {source}
        {metadata}
      </section>
      {output}
      <div className="luna-actions">{actions}</div>
    </form>
  );
}

export function RecordingTime() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="luna-clock">در حال ضبط <bdi dir="ltr">{faDigits(Math.floor(seconds / 60))}:{faDigits(String(seconds % 60).padStart(2, '0'))}</bdi></span>;
}
