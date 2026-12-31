/** Build-time selection of immutable first-party UI assets only. No API,
 * account data, auth workers or server shell are ever cached here. */
export function panelPreloadFiles(manifest, sizeOf, maxBytes=2_500_000, maxLinks=16) {
  const valid = value => typeof value === "string" && /^assets\/(?:[A-Za-z0-9_-]+-)?[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(value);
  const entry = Object.keys(manifest).find(key=>manifest[key].isEntry && /(^|\/)(main\.tsx|index\.html)$/.test(manifest[key].src||key));
  const desk = Object.keys(manifest).find(key=>manifest[key].name==="Desk"&&manifest[key].isDynamicEntry||/(^|\/)Desk\.tsx$/.test(manifest[key].src||key));
  const seen=new Set(), files=new Set();
  function walk(key) {
    if(!key||seen.has(key)) return;
    seen.add(key);
    const chunk=manifest[key];
    if(!chunk) return;
    if(valid(chunk.file)) files.add(chunk.file);
    for(const css of chunk.css||[]) if(valid(css)) files.add(css);
    for(const dependency of chunk.imports||[]) walk(dependency);
  }
  walk(entry); walk(desk);
  const selected=[];
  let bytes=0;
  for(const file of files) {
    const size=sizeOf(file);
    if(!Number.isSafeInteger(size)||size<=0||bytes+size>maxBytes||selected.length>=maxLinks) continue;
    selected.push(file); bytes+=size;
  }
  return {files:selected,bytes};
}
export function insertPanelPreload(html, files) {
  const tags=files.map(file=>file.endsWith(".js")
    ? '<link rel="modulepreload" crossorigin href="/'+file+'">'
    : '<link rel="preload" as="style" crossorigin href="/'+file+'">').join("");
  return html.replace("</head>",tags+"</head>");
}
