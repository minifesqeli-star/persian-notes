import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {assertNoPreviewModules} from "./deploy/preview-boundary.mjs";
export default defineConfig({
  plugins: [react(),{name:"consulting-preview-boundary",apply:"build",generateBundle(_options,bundle){
    const modules=Object.values(bundle).flatMap(chunk=>chunk.type==="chunk"?Object.keys(chunk.modules):[]);
    assertNoPreviewModules(modules);
  }}],
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:4080" } },
});
