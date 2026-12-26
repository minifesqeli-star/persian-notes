import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {assertNoPreviewModules} from "./deploy/preview-boundary.mjs";
export default defineConfig({
  plugins: [react(),{name:"consulting-preview-boundary",apply:"build",generateBundle(_options,bundle){
    const modules=Object.values(bundle).flatMap(chunk=>chunk.type==="chunk"?Object.keys(chunk.modules):[]);
    assertNoPreviewModules(modules);
  }}],
  // Both exam import and insight tools share the same metadata parser. Keep
  // them lazy, in one feature bundle to avoid duplicate chunk overhead.
  build:{rollupOptions:{output:{onlyExplicitManualChunks:true,manualChunks(id){
    const path=id.replaceAll("\\","/");
    if(/\/(src\/(ExamMetadataImport|SaieExamInsights|SaieKnowledgeAdmin)\.tsx|api\/saie\/(examMetadata|exam)\.ts)$/.test(path))return "saie-exam-tools";
    if(/\/src\/(dailyPdf|planPdf)\.tsx?$/.test(path))return "plan-export-tools";
  }}}},
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:4080" } },
});
