// Service Worker for Web Push Notifications
// This handles push events and shows notifications even when the app is in background

const CACHE_NAME = 'prosync-sw-v1';

// Listen for push events
self.addEventListener('push', (event) => {
    console.log('[SW] Push event received:', event);

    let data = {
        title: 'PROSync Notification',
        body: 'You have a new notification',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: 'default',
        data: { url: '/' }
    };

    try {
        if (event.data) {
            const payload = event.data.json();
            data = {
                title: payload.title || data.title,
                body: payload.body || data.body,
                icon: payload.icon || data.icon,
                badge: payload.badge || data.badge,
                tag: payload.tag || data.tag,
                data: payload.data || data.data
            };
        }
    } catch (e) {
        console.error('[SW] Error parsing push data:', e);
    }

    const options = {
        body: data.body,
        icon: data.icon,
        badge: data.badge,
        // A stable tag lets a repeat delivery REPLACE the existing popup rather
        // than stacking another one. Never use a timestamp here.
        tag: data.tag,
        renotify: false,
        data: data.data,
        // Was `true`, which pinned every notification on screen until manually
        // dismissed — so they visibly piled up. Let the OS auto-dismiss.
        requireInteraction: false,
        vibrate: [200, 100, 200],
        actions: [
            { action: 'open', title: 'Open' },
            { action: 'dismiss', title: 'Dismiss' }
        ]
    };

    event.waitUntil(
        (async () => {
            const windowClients = await clients.matchAll({
                type: 'window',
                includeUncontrolled: true,
            });
            const isAppFocused = windowClients.some((c) => c.focused);

            // Subscriptions use `userVisibleOnly: true`, so the browser REQUIRES
            // a notification for every push. Skipping it makes Chrome fall back
            // to its own generic "site updated in the background" message, which
            // is worse than the duplicate we're trying to avoid.
            //
            // So: always show, but if the app is already focused the in-app toast
            // is handling this event — dismiss ours immediately so the user
            // doesn't get the same thing twice.
            await self.registration.showNotification(data.title, options);

            if (isAppFocused) {
                const shown = await self.registration.getNotifications({ tag: options.tag });
                shown.forEach((n) => n.close());
            }
        })()
    );
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
    console.log('[SW] Notification click:', event.action);

    event.notification.close();

    if (event.action === 'dismiss') {
        return;
    }

    // Get the URL to open
    const urlToOpen = event.notification.data?.url || '/';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                // Check if there's already a window/tab open
                for (const client of clientList) {
                    if ('focus' in client) {
                        client.focus();
                        // Navigate to the notification URL if different
                        if (client.url !== urlToOpen && 'navigate' in client) {
                            return client.navigate(urlToOpen);
                        }
                        return client;
                    }
                }
                // If no window is open, open a new one
                if (clients.openWindow) {
                    return clients.openWindow(urlToOpen);
                }
            })
    );
});

// Handle notification close
self.addEventListener('notificationclose', (event) => {
    console.log('[SW] Notification closed');
});

// Service worker activation
self.addEventListener('activate', (event) => {
    console.log('[SW] Service worker activated');
    event.waitUntil(clients.claim());
});

// Service worker installation
self.addEventListener('install', (event) => {
    console.log('[SW] Service worker installed');
    self.skipWaiting();
});
