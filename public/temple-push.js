// Generic notifications only. No private data, identifiers or URLs from a push payload.
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Shree Swaminarayan Mandir', {
    body: 'You have a temple update. Open the app to view it.',
    icon: new URL('icons/icon-192x192.png', self.registration.scope).href,
    tag: 'temple-update',
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('temple-inbox', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients => {
    for (const client of clients) {
      if (client.url.startsWith(self.registration.scope)) { await client.navigate(target); return client.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
