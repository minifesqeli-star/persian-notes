import {compactFontMetrics} from "./deploy/compactFontMetrics";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {assertNoPreviewModules} from "./deploy/preview-boundary.mjs";
export default defineConfig({
  // The local exam picker needs only these date/identity fields. Retain the
  // complete source, evidence, scope, and provenance on disk/server; ship
  // just the exact browser projection, not hundreds of unused report rows.
  plugins: [{name:"saie-calendar-browser-projection",apply:"build",enforce:"pre",transform(code,id){
    if(!id.replaceAll("\\","/").endsWith("/data/saie/calendar-v1405.json"))return;
    const value=JSON.parse(code);
    value.exams=value.exams.map(({id,provider,date,jalaliDate,profiles,status,dateCertainty}:Record<string,unknown>)=>({id,provider,date,jalaliDate,profiles,status,dateCertainty}));
    return JSON.stringify(value);
  }},react(),compactFontMetrics(),{name:"consulting-preview-boundary",apply:"build",generateBundle(_options,bundle){
    const modules=Object.values(bundle).flatMap(chunk=>chunk.type==="chunk"?Object.keys(chunk.modules):[]);
    assertNoPreviewModules(modules);
  }}],
  // Keep the exam tools and plan-PDF-only QR dependency in their lazy feature
  // bundles. Compact content-hashed JS names retain normal immutable caching.
  build:{rollupOptions:{output:{chunkFileNames:"assets/[hash].js",onlyExplicitManualChunks:true,manualChunks(id){
    const path=id.replaceAll("\\","/");
    if(/\/(src\/(ExamMetadataImport|SaieExamInsights|SaieKnowledgeAdmin)\.tsx|api\/saie\/(examMetadata|exam)\.ts)$/.test(path))return "saie-exam-tools";
    if(/\/src\/(dailyPdf|planPdf)\.tsx?$/.test(path)||path.includes("/node_modules/qrcode-generator/"))return "plan-export-tools";
  }}}},
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:4080" } },
});
