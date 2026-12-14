import { useEffect, useState } from 'react';
import { resolveNoteTypography } from '@/utils/noteDesignCss';
import type { NoteDesign } from '@/types';

/** An already-resolved document.fonts.ready can predate the selected font. */
export function useDesignFont(design?: NoteDesign | null) {
  const { fontFamily, fontSize } = resolveNoteTypography(design);
  const font = `${fontSize}px "${fontFamily}"`;
  const [ready, setReady] = useState('');
  useEffect(() => {
    let current = true;
    const done = () => { if (current) setReady(font); };
    if (!document.fonts) done();
    else void Promise.all([document.fonts.load(font, 'جزوه'), document.fonts.load('bold ' + font, 'جزوه')]).then(done, done);
    return () => { current = false; };
  }, [font]);
  return font === ready;
}
