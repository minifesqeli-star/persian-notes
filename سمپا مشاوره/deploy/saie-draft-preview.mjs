// Isolated, synthetic coach fixture. No student session, API or production bundle.
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";

const result = await build({
  entryPoints: ["preview/saie-draft.tsx"],
  outfile: "build/saie.js",
  jsx: "automatic",
  bundle: true,
  write: false,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
  external: ["/fonts/*"],
  loader: { ".woff2": "dataurl" },
});
const css = result.outputFiles
  .find((f) => f.path.endsWith(".css"))
  .text.replace(
    /url\(["']?(\/fonts\/[\w./-]+\.(woff2|ttf))["']?\)/g,
    (_, file, format) =>
      "url(data:font/" +
      format +
      ";base64," +
      readFileSync("public" + file, "base64") +
      ")",
  );
const mark = await readFile("public/mark.svg", "base64");
const js = result.outputFiles
  .find((f) => f.path.endsWith(".js"))
  .text.replaceAll('"/mark.svg"', '"data:image/svg+xml;base64,' + mark + '"')
  .replaceAll("</script", "<\\/script");
await mkdir("build", { recursive: true });
await writeFile(
  "build/saie-draft.html",
  `<!doctype html>
<html lang="fa" dir="rtl"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>دستیار برنامه‌ساز | سمپا مشاوره</title>
<style>${css}</style></head>
<body><div id="root"></div><script>
window.fetch=async()=>{throw Error("offline")};
${js}</script></body></html>`,
);
