import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:4080" } },
  preview: {
    port: 5181,
    host: "127.0.0.1",
    proxy: {
      "/api": {
        target: "https://sampastudy.ir",
        changeOrigin: true,
      },
    },
  },
});
