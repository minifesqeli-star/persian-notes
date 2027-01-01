import {solarSprite} from "./deploy/solarSprite";
import {compactProjectedReference} from "./deploy/compactProjectedReference";
import {pdfCompression} from "./deploy/pdfCompression";
import {compactFontMetrics} from "./deploy/compactFontMetrics";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {saieBrowserProjection} from "./deploy/saieBrowserProjection";
import {assertNoPreviewModules} from "./deploy/preview-boundary.mjs";
export default defineConfig({
  // The local exam picker needs only these date/identity fields. Retain the
  // complete source, evidence, scope, and provenance on disk/server; ship
  // just the exact browser projection, not hundreds of unused report rows.
  plugins: [solarSprite(),compactProjectedReference(),{name:"saie-calendar-browser-projection",apply:"build",enforce:"pre",transform(code,id){
    const file=id.replaceAll("\\","/").match(/\/data\/saie\/(calendar-v1405|observed-scopes-v1405|curriculum-v1405|current-textbook-catalogue-candidates)\.json$/)?.[1];
    if(!file)return;
    const value=saieBrowserProjection(file+".json",JSON.parse(code));
    if(value)return JSON.stringify(value);
  }},react(),compactFontMetrics(),pdfCompression(),{name:"consulting-preview-boundary",apply:"build",generateBundle(_options,bundle){
    const modules=Object.values(bundle).flatMap(chunk=>chunk.type==="chunk"?Object.keys(chunk.modules):[]);
    assertNoPreviewModules(modules);
  }}],
  // Keep the exam tools and plan-PDF-only QR dependency in their lazy feature
  // bundles. Compact content-hashed JS names retain normal immutable caching.
  // Keep native ES2020 optional chains. Chromium 91 fixed spread calls in these chains.
  build:{target:["es2020","edge91","firefox78","chrome91","safari14"],manifest:true,minify:"terser",terserOptions:{maxWorkers:2,compress:{passes:3},format:{comments:false}},rollupOptions:{output:{chunkFileNames:"assets/[hash].js",onlyExplicitManualChunks:true,manualChunks(id){
    const path=id.replaceAll("\\","/");
    if(/\/(src\/(ExamMetadataImport|SaieExamInsights|SaieKnowledgeAdmin)\.tsx|api\/saie\/(examMetadata|exam)\.ts)$/.test(path))return "saie-exam-tools";
    if(/\/src\/(dailyPdf|planPdf)\.tsx?$/.test(path)||path.includes("/node_modules/qrcode-generator/"))return "plan-export-tools";
  }}}},
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:4080" } },
});
