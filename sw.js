// The offline shell.
//
// Two rules keep a deploy from ever showing a stale page:
//   1. A navigation is network first. If the network answers, that answer is what the reader sees,
//      and it is copied over the cached shell for the next time there is no network.
//   2. Every asset is a hashed file name (app-XXXXXXXX.js), so a new build asks for a URL that has
//      never been cached. Nothing old can be served in place of it.
// The version below is stamped at build time, and activate drops every cache from an older one, so
// a new build cannot leave a previous shell behind.

const VERSION = 'app-WKQSAZYT.js-app-1A19194C.css-r2';
const SHELL = 'marvel-shell-' + VERSION;
const ASSETS = 'marvel-assets-' + VERSION;
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(SHELL);
        await cache.addAll(SHELL_FILES).catch(() => undefined);
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key !== SHELL && key !== ASSETS).map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

const cacheable = (url) => /\/assets\/|\.(png|jpg|jpeg|webp|svg|woff2?|ttf|css|js)$/i.test(url.pathname);

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;   // TMDB images and Supabase go straight out

    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(request);
                if (fresh && fresh.ok) {
                    const copy = fresh.clone();
                    const cache = await caches.open(SHELL);
                    await cache.put('./index.html', copy);
                }
                return fresh;
            } catch {
                const cache = await caches.open(SHELL);
                const hit = (await cache.match('./index.html')) || (await cache.match('./'));
                return hit || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
            }
        })());
        return;
    }

    if (cacheable(url)) {
        event.respondWith((async () => {
            try {
                const cache = await caches.open(ASSETS);
                const hit = await cache.match(request);
                if (hit) return hit;
                const fresh = await fetch(request);
                if (fresh && fresh.ok) await cache.put(request, fresh.clone());
                return fresh;
            } catch {
                // A cache that cannot be opened must never be the reason a page fails.
                return fetch(request);
            }
        })());
    }
});
