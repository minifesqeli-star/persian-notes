self.addEventListener("push", (e) => {
 let body="رویداد تازه‌ای داری. پنل را بررسی کن.";
 try {const value=e.data?.json();if(typeof value?.body==="string"&&value.body.trim())body=Array.from(value.body).slice(0,100).join("");}catch{}
 e.waitUntil(self.registration.showNotification("سمپا مشاوره",{body,icon:"/mentor.webp"}));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/app/"));
});
const cacheName="consult-shell-v3";
const offlinePath="/offline.html";
const offlineAssets=[
  "/errors/error.css",
  "/errors/error.js",
  "/errors/offline.webp",
  "/fonts/Hasti-Heavy.ttf",
  "/fonts/sahel/Sahel.woff2",
  "/fonts/sahel/Sahel-Bold.woff2",
];
const staticPaths=new Set(offlineAssets);
// Never cache the app shell, login, APIs, personal data or arbitrary URLs.
// All cache keys come from this fixed set, with no user credentials or query.
self.addEventListener("install", e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(offlineAssets.map(url=>new Request(url,{cache:"reload",credentials:"omit"})));
  const response=await fetch(offlinePath,{cache:"reload",credentials:"omit"});
  if(!response.ok)throw Error("Offline shell unavailable");
  // /offline.html doubles as the native app's online, static bootstrap.
  // Its build-time immutable panel preloads are useful online but do not
  // belong to the offline fallback, where they would only fail to load.
  const body=(await response.text()).replace(/<link rel="(?:modulepreload|preload)"[^>]*href="\/assets\/[^"]+"[^>]*>/g,"");
  const headers=new Headers(response.headers);
  for(const name of ["content-length","content-encoding","etag","last-modified"])headers.delete(name);
  headers.set("Cache-Control","no-store");
  await cache.put(offlinePath,new Response(body,{status:200,headers}));
  await self.skipWaiting();
})()));
self.addEventListener("activate", e=>e.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith("consult-shell-")&&k!==cacheName).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin||e.request.method!=="GET"||u.pathname==="/api"||u.pathname.startsWith("/api/")||u.pathname.startsWith("/downloads/"))return;
  if(e.request.mode==="navigate"){
    e.respondWith(fetch(e.request).catch(async()=>{
      const fallback=await (await caches.open(cacheName)).match(offlinePath);
      if(!fallback)return Response.error();
      // No response URL/redirect from the cached offline.html resource:
      // the browser retains the failed document URL, including its query,
      // and the retry action reloads precisely that navigation.
      return new Response(fallback.body,{status:503,statusText:"Service Unavailable",headers:fallback.headers});
    }));
    return;
  }
  if(!u.search&&staticPaths.has(u.pathname)){
    e.respondWith(fetch(e.request).catch(async()=>await (await caches.open(cacheName)).match(u.pathname)||Response.error()));
  }
});
