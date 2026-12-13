import { reconstructDocument } from '../client/src/pnote/pdf/reconstruct.ts';
const doc = reconstructDocument([{ index: 0, width: 612, height: 792, imageOnly: false, runs: [{ x: 72, y: 92, size: 12, text: 'Page one body text', hex: false }] }]);
console.log(JSON.stringify(doc, null, 1).slice(0, 800));
