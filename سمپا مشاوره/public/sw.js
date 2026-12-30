self.addEventListener("push", (e) => {
 let body="رویداد تازه‌ای داری. پنل را بررسی کن.";
 try {const value=e.data?.json();if(typeof value?.body==="string"&&value.body.trim())body=Array.from(value.body).slice(0,100).join("");}catch{}
 e.waitUntil(self.registration.showNotification("سمپا مشاوره",{body,icon:"/mentor.webp"}));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/app/"));
});
const cacheName="consult-shell-v2"
self.addEventListener("install",e=>e.waitUntil(caches.open(cacheName).then(c=>c.add("/offline.html"))))
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("consult-shell-")&&k!==cacheName).map(k=>caches.delete(k))))))
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=="GET"||u.pathname.startsWith("/api/"))return
 if(e.request.mode==="navigate")e.respondWith(fetch(e.request).catch(()=>caches.match("/offline.html")))
})
