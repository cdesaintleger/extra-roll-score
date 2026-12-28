import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { generateServiceWorker } from '../scripts/service-worker.mjs';

function createTempDist() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extra-roll-sw-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body>app</body></html>');
  fs.writeFileSync(path.join(dir, 'privacy.html'), '<!doctype html><html><body>privacy</body></html>');
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), '{}');
  return dir;
}

test('service worker caches assets, scopes cleanup, delays skipWaiting, and excludes privacy.html from root fallback', async () => {
  const distDir = createTempDist();
  const { outPath } = generateServiceWorker({ distDir });
  const swCode = fs.readFileSync(outPath, 'utf8');

  const listeners = new Map();
  const cacheStore = new Map();
  // Pre-populate an old cache in the same scope and a cache from another app on same origin
  cacheStore.set('extra-roll-score-' + encodeURIComponent('https://example.github.io/extra-roll-score/') + '-oldhash', new Map());
  cacheStore.set('other-app-cache-v1', new Map());

  let skipWaitingCalledAt = null;
  let addAllCompletedAt = null;
  let tick = 0;

  const cachesMock = {
    async open(name) {
      if (!cacheStore.has(name)) cacheStore.set(name, new Map());
      const bucket = cacheStore.get(name);
      return {
        async addAll(urls) {
          await Promise.resolve();
          for (const url of urls) {
            const abs = new URL(url, 'https://example.github.io/extra-roll-score/').pathname;
            bucket.set(abs, `cached:${abs}`);
          }
          addAllCompletedAt = ++tick;
        }
      };
    },
    async keys() {
      return [...cacheStore.keys()];
    },
    async delete(name) {
      return cacheStore.delete(name);
    },
    async match(request) {
      const reqUrl = typeof request === 'string' ? request : request.url;
      const pathname = new URL(reqUrl, 'https://example.github.io').pathname;
      for (const bucket of cacheStore.values()) {
        if (bucket.has(pathname)) return bucket.get(pathname);
      }
      return undefined;
    }
  };

  let fetchedUrls = [];
  const context = {
    URL,
    Request: class FakeRequest {
      constructor(url) {
        this.url = url.startsWith('http') ? url : `https://example.github.io${url}`;
      }
    },
    caches: cachesMock,
    fetch: async (req) => {
      const u = typeof req === 'string' ? req : req.url;
      fetchedUrls.push(u);
      return `network:${u}`;
    },
    self: {
      location: { origin: 'https://example.github.io' },
      registration: { scope: 'https://example.github.io/extra-roll-score/' },
      addEventListener(type, fn) {
        listeners.set(type, fn);
      },
      async skipWaiting() {
        skipWaitingCalledAt = ++tick;
      },
      clients: {
        async claim() {}
      }
    }
  };

  vm.runInNewContext(swCode, context);

  // Install
  let installPromise;
  listeners.get('install')({ waitUntil: (p) => { installPromise = p; } });
  await installPromise;
  assert.ok(addAllCompletedAt !== null, 'addAll should complete');
  assert.ok(skipWaitingCalledAt > addAllCompletedAt, 'skipWaiting must happen after addAll');

  // Activate: old cache in same scope removed, other app cache preserved
  let activatePromise;
  listeners.get('activate')({ waitUntil: (p) => { activatePromise = p; } });
  await activatePromise;
  assert.equal(cacheStore.has('other-app-cache-v1'), true);
  assert.equal(
    cacheStore.has('extra-roll-score-' + encodeURIComponent('https://example.github.io/extra-roll-score/') + '-oldhash'),
    false
  );

  // Navigate to privacy.html must return privacy.html, NOT index.html
  let privacyResponse;
  listeners.get('fetch')({
    request: {
      method: 'GET',
      mode: 'navigate',
      url: 'https://example.github.io/extra-roll-score/privacy.html'
    },
    respondWith: (p) => { privacyResponse = p; }
  });
  assert.equal(await privacyResponse, 'cached:/extra-roll-score/privacy.html');

  // Navigate to root must return cached index.html
  let rootResponse;
  listeners.get('fetch')({
    request: {
      method: 'GET',
      mode: 'navigate',
      url: 'https://example.github.io/extra-roll-score/'
    },
    respondWith: (p) => { rootResponse = p; }
  });
  assert.equal(await rootResponse, 'cached:/extra-roll-score/index.html');

  fs.rmSync(distDir, { recursive: true, force: true });
});
