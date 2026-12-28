import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

// Excel already uses fflate; the generated PDF streams need only its zlib
// encoder. Keep the original pako decoder, rather than altering any incoming
// zlib/PNG/PDF parsing semantics. This is intentionally a browser build-only
// substitution for the exact audited third-party importers, not a global alias.
const adapterId="\0consulting-generated-pdf-compression";
const audited=/\/node_modules\/(?:pdf-lib\/es\/core\/(?:PDFContext|structures\/PDFFlateStream)\.js|@pdf-lib\/standard-fonts\/es\/utils\.js|@pdf-lib\/upng\/UPNG\.js)$/;
const encoder=fileURLToPath(new URL("../src/pdfDeflate.ts",import.meta.url)).replaceAll("\\","/");
export function pdfCompression():Plugin {
  return {name:"consulting-generated-pdf-compression",apply:"build",enforce:"pre",
    resolveId(source, importer){
      if(source==="pako"&&importer&&audited.test(importer.replaceAll("\\","/").split("?")[0]))return adapterId;
    },
    load(id){
      if(id===adapterId)return `import {generatedPdfDeflate} from ${JSON.stringify(encoder)};import pakoInflate from "pako/lib/inflate.js";export default {deflate:generatedPdfDeflate,inflate:pakoInflate.inflate};`;
    }
  };
}
