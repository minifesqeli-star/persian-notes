self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("سمپا مشاوره", {
      body: "رویداد تازه‌ای داری. پنل را بررسی کن.",
      icon: "/mentor.webp",
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
});
