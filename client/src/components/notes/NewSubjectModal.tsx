import { useState } from 'react';
import { Modal, Select, ButtonWithSpinner, Field } from '@/components/ui';
import { subjectsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import type { Subject } from '@/types';

export function NewSubjectModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: () => void }) {
  const { reloadSubjects, subjects, toast } = useApp();
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  /* default swatch = the selected appearance palette's primary, so a brand
     new subject looks native to the current theme (read once, at mount) */
  const [color, setColor] = useState(
    () =>
      (typeof document !== 'undefined'
        ? getComputedStyle(document.documentElement).getPropertyValue('--pn-primary').trim()
        : '') || '#014baa',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) {
      setError('نام موضوع را وارد کنید.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await subjectsApi.create({ name: name.trim(), color, parentId: parentId || null });
      await reloadSubjects();
      toast('موضوع ساخته شد.', 'success');
      setName('');
      setParentId('');
      onClose();
      onCreated?.();
    } catch (e) {
      toast('ساخت موضوع ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="موضوع جدید">
      <div className="space-y-4">
        <Field label="نام موضوع" error={error || undefined}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ color }}
            placeholder="مثلاً: فیزیولوژی"
            autoComplete="off"
            className="w-full min-h-10 rounded-lg px-3 text-sm bg-white pn-shadow-input transition-[box-shadow] duration-100 focus-visible:pn-shadow-input-focus placeholder:text-gray-400 dark:bg-surface-1 dark:text-gray-200"
            onKeyDown={(e) => e.key === 'Enter' && !busy && void create()}
          />
        </Field>
        <Select value={parentId} onChange={(e) => setParentId(e.target.value)} label="زیرمجموعه (اختیاری — برای فصل/بخش)">
          <option value="">— موضوع اصلی —</option>
          {subjects.filter((s: Subject) => !s.parentId).map((s: Subject) => (
            <option key={s._id} value={s._id}>{s.name}</option>
          ))}
        </Select>
        <Field label="رنگ">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-16 cursor-pointer rounded-lg shadow-ring" />
        </Field>
        <div className="flex justify-end">
          <ButtonWithSpinner loading={busy} onClick={() => void create()}>ساخت موضوع</ButtonWithSpinner>
        </div>
      </div>
    </Modal>
  );
}
