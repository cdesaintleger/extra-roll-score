import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DARK_THEME_IDS,
  DEFAULT_THEME_ID,
  THEMES,
  applyThemeToDocument,
  loadSavedTheme,
  resolveThemeId
} from '../src/themes.js';
import { createScreenWakeLockController } from '../src/wake-lock.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('themes metadata and persistence fallback', () => {
  assert.ok(THEMES.length >= 3);
  assert.equal(resolveThemeId('unknown-theme'), DEFAULT_THEME_ID);
  assert.equal(resolveThemeId('nuit-marine'), 'nuit-marine');
  assert.equal(DARK_THEME_IDS.has('nuit-marine'), true);
  assert.equal(DARK_THEME_IDS.has('extra-roll'), false);

  const fakeStorage = {
    getItem: () => 'invalid-value'
  };
  assert.equal(loadSavedTheme(fakeStorage), DEFAULT_THEME_ID);

  let setAttr = null;
  let metaColor = null;
  const fakeDoc = {
    documentElement: {
      setAttribute: (k, v) => {
        if (k === 'data-theme') setAttr = v;
      }
    },
    querySelector: () => ({
      setAttribute: (k, v) => {
        if (k === 'content') metaColor = v;
      }
    })
  };
  const meta = applyThemeToDocument('nuit-marine', fakeDoc);
  assert.equal(setAttr, 'nuit-marine');
  assert.equal(metaColor, meta.themeColor);
});

test('PWA manifest and PNG icons exist with valid PNG signatures', () => {
  const manifestPath = path.join(rootDir, 'public', 'manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.start_url, './');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const icon of manifest.icons) {
    const filePath = path.join(rootDir, 'public', icon.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(filePath), `Icon missing: ${icon.src}`);
    const header = fs.readFileSync(filePath).subarray(0, 8);
    assert.deepEqual(header, pngMagic, `Invalid PNG header for ${icon.src}`);
  }
});

test('Screen Wake Lock controller acquires, releases on hidden, and cleans up on dispose', async () => {
  let releasedCount = 0;
  let requestCount = 0;
  const docListeners = new Map();
  const winListeners = new Map();

  const fakeDoc = {
    visibilityState: 'visible',
    addEventListener: (e, fn) => docListeners.set(e, fn),
    removeEventListener: (e) => docListeners.delete(e)
  };
  const fakeWin = {
    addEventListener: (e, fn) => winListeners.set(e, fn),
    removeEventListener: (e) => winListeners.delete(e)
  };
  const fakeNav = {
    wakeLock: {
      async request(type) {
        assert.equal(type, 'screen');
        requestCount += 1;
        const sentinel = {
          released: false,
          async release() {
            this.released = true;
            releasedCount += 1;
          },
          addEventListener() {}
        };
        return sentinel;
      }
    }
  };

  const controller = createScreenWakeLockController({
    nav: fakeNav,
    doc: fakeDoc,
    win: fakeWin
  });

  controller.start();
  await Promise.resolve();
  assert.equal(requestCount, 1);
  assert.equal(controller.isHeld(), true);

  // Page hidden -> release
  fakeDoc.visibilityState = 'hidden';
  docListeners.get('visibilitychange')();
  await Promise.resolve();
  assert.equal(releasedCount, 1);
  assert.equal(controller.isHeld(), false);

  // Page visible again -> re-acquire
  fakeDoc.visibilityState = 'visible';
  docListeners.get('visibilitychange')();
  await Promise.resolve();
  assert.equal(requestCount, 2);
  assert.equal(controller.isHeld(), true);

  // Dispose -> release & detach listeners
  controller.dispose();
  await Promise.resolve();
  assert.equal(releasedCount, 2);
  assert.equal(docListeners.size, 0);
});

test('Android native configuration sets applicationId, version, and FLAG_KEEP_SCREEN_ON', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const gradle = fs.readFileSync(path.join(rootDir, 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /applicationId\s+"fr\.extrarollscore\.app"/);
  assert.match(gradle, /versionCode\s+[1-9]\d*\b/);
  assert.match(gradle, new RegExp(`versionName\\s+"${pkg.version.replaceAll('.', '\\.')}"`));

  const mainActivity = fs.readFileSync(
    path.join(rootDir, 'android', 'app', 'src', 'main', 'java', 'fr', 'extrarollscore', 'app', 'MainActivity.java'),
    'utf8'
  );
  assert.match(mainActivity, /FLAG_KEEP_SCREEN_ON/);
});

