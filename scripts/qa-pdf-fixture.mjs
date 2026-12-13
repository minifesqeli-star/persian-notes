/* QA probe: build a minimal 1-page PDF fixture (same builder as the test
   suite) and run each stage of the PDF import pipeline in isolation. */
import { writeFileSync } from 'node:fs';

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function buildPdf(pages) {
  const objects = [];
  const kids = pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ');
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  pages.forEach((page, i) => {
    const pageObj = 3 + i * 2;
    const contentObj = pageObj + 1;
    let resources = '<< /Font << /F1 100 0 R >>';
    if (page.imageXObject) resources += ` /XObject << /Im0 ${contentObj + 1} 0 R >>`;
    resources += ' >>';
    objects[pageObj] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources ${resources} /Contents ${contentObj} 0 R >>`;
    const content = page.runs.map((r) => `BT /F1 12 Tf ${r.x} ${r.y} Td (${esc(r.text)}) Tj ET\n`).join('');
    objects[contentObj] = { stream: content };
    if (page.imageXObject) objects[contentObj + 1] = '<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /BitsPerComponent 8 >>';
  });
  objects[100] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  const chunks = ['%PDF-1.7\n'];
  const offsets = [];
  let pos = 9;
  for (let i = 1; i < objects.length; i++) {
    const o = objects[i];
    if (o === undefined) continue;
    offsets[i] = pos;
    if (typeof o === 'string' && o.startsWith('<<')) {
      const s = `${i} 0 obj\n${o}\nendobj\n`;
      chunks.push(s); pos += s.length;
    } else if (o && typeof o === 'object' && 'stream' in o) {
      const data = o.stream;
      const head = `${i} 0 obj\n<< /Length ${data.length} >>\nstream\n`;
      const tail = '\nendstream\nendobj\n';
      chunks.push(head + data + tail);
      pos += head.length + data.length + tail.length;
    }
  }
  const xrefPos = pos;
  const maxObj = objects.length;
  let xref = `xref\n0 ${maxObj}\n0000000000 65535 f \n`;
  for (let i = 1; i < maxObj; i++) {
    xref += offsets[i] !== undefined ? `${String(offsets[i]).padStart(10, '0')} 00000 n \n` : '0000000000 65535 f \n';
  }
  xref += `trailer\n<< /Size ${maxObj} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(xref);
  return new TextEncoder().encode(chunks.join(''));
}

const pdf = buildPdf([
  { runs: [{ x: 72, y: 700, text: 'Page one body text' }] },
  { runs: [{ x: 72, y: 700, text: 'Page two body text' }] },
]);

console.log('--- parsePdfText ---');
const { parsePdfText } = await import(new URL('../client/src/pnote/pdf/parsePdf.ts', import.meta.url));
const parsed = await parsePdfText(pdf);
console.log('pages:', parsed.pages.length, 'runs/page:', parsed.pages.map((p) => p.runs.length).join(','));

console.log('--- importPdf ---');
const { importPdf } = await import(new URL('../client/src/pnote/pdf/importPdf.ts', import.meta.url));
try {
  const result = await importPdf(pdf, 'book.pdf');
  console.log('stats:', JSON.stringify(result.stats));
  console.log('partial:', result.partial);
  console.log('doc:', JSON.stringify(result.document).slice(0, 500));
} catch (e) {
  console.log('importPdf THREW:', e.constructor.name, e.code ?? '', e.message);
}

console.log('--- validator on fixture doc ---');
const { pnoteValidateDocument } = await import(new URL('../client/src/pnote/validate.ts', import.meta.url));
const fake = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] };
console.log('plain doc ok:', pnoteValidateDocument(fake).ok, pnoteValidateDocument(fake).ok ? '' : pnoteValidateDocument(fake).reason);
