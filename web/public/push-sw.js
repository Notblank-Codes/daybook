// Push reminders, loaded into the generated service worker (workbox importScripts).
// A push carries { id, title, body }. Tapping it opens Daybook on that item.
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { title: event.data ? event.data.text() : 'Reminder' };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || 'Reminder', {
      body: d.body || '',
      tag: d.id || 'daybook',
      data: { id: d.id || null },
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const id = event.notification.data && event.notification.data.id;
  const url = id ? '/?item=' + encodeURIComponent(id) : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if (id) open.postMessage({ type: 'daybook:open-item', id });
        return;
      }
      return self.clients.openWindow(url);
    }),
  );
});
