import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {transform} from "esbuild";
import {assertNoPreviewModules} from "./deploy/preview-boundary.mjs";
export default defineConfig({
  plugins: [react(),{name:"consulting-preview-boundary",apply:"build",generateBundle(_options,bundle){
    const modules=Object.values(bundle).flatMap(chunk=>chunk.type==="chunk"?Object.keys(chunk.modules):[]);
    assertNoPreviewModules(modules);
  }},{name:"consulting-compact-js",apply:"build",renderChunk:{order:"post",async handler(code){
    // Re-minify Rollup output before content hashes are finalized. Preserve
    // UTF-8 Persian copy and legal comments; retain the modern-browser target.
    const result=await transform(code,{loader:"js",format:"esm",charset:"utf8",minify:true,target:["chrome107","edge107","firefox104","safari16"],legalComments:"inline"});
    return {code:result.code,map:null};
  }}}],
  // Keep the exam tools and plan-PDF-only QR dependency in their lazy feature
  // bundles. Compact content-hashed JS names retain normal immutable caching.
  build:{rollupOptions:{output:{chunkFileNames:"assets/[hash].js",onlyExplicitManualChunks:true,manualChunks(id){
    const path=id.replaceAll("\\","/");
    if(/\/(src\/(ExamMetadataImport|SaieExamInsights|SaieKnowledgeAdmin)\.tsx|api\/saie\/(examMetadata|exam)\.ts)$/.test(path))return "saie-exam-tools";
    if(/\/src\/(dailyPdf|planPdf)\.tsx?$/.test(path)||path.includes("/node_modules/qrcode-generator/"))return "plan-export-tools";
  }}}},
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:4080" } },
});
