import DOMPurify from 'dompurify';

// Applied at render time as well as on writes, including imported and older notes.
// Preserve educational data attributes, inline formula markup and page graphics.
if (typeof window !== 'undefined') {
  DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName === 'style' &&
        /url\s*\(|expression\s*\(|@import|behavior\s*:|\\|\/\*/i.test(data.attrValue)) data.keepAttr = false;
    if (data.attrName === 'src' && /^data:/i.test(data.attrValue) &&
        !/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(data.attrValue)) data.keepAttr = false;
  });
}
export function safeNoteHtml(value?: string | null) {
  if (!value) return '';
  if (typeof window === 'undefined') return '';
  return DOMPurify.sanitize(value, {
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    FORBID_TAGS: ['style','form','input','button','textarea','select','iframe','object','embed','audio','video','foreignObject','animate','set'],
    FORBID_ATTR: ['srcset','formaction','autofocus','contenteditable','name','target','ping'],
  });
}
