import { sanitizeNoteDesign } from './design.js';
import { ApiError } from '../../../middleware/error.js';

type Data = Record<string, unknown>;

/** Project a document onto the allowed portable properties before validation.
 * Never copy data linked to an element, history, document identity or assets. */
export function portableDesign(raw: Data, includeText = false) {
  const keys = ['preset','border','typography','typographyExtra','colors','eduBlocks','components','layout'];
  const safe = sanitizeNoteDesign(Object.fromEntries(keys.map(k => [k, raw[k]])));
  if (!safe || (raw.layout && !safe.layout) || !keys.slice(1).some(k => safe[k])) {
    throw new ApiError(400, 'این طراحی قابل ذخیره نیست.');
  }
  const border = safe.border as Data | undefined;
  if (border) {
    delete border.headerLabel;
    delete border.sideLabel;
  }
  const layout = safe.layout as Record<string, Data> | undefined;
  if (layout && !includeText) {
    for (const key of ['header','footer']) {
      if (layout[key]) {
        delete layout[key].text;
        layout[key].enabled = false;
      }
    }
  }
  return safe;
}
