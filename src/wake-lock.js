export function createScreenWakeLockController({
  nav = typeof navigator !== 'undefined' ? navigator : null,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  disabled = false
} = {}) {
  let sentinel = null;
  let active = false;
  let disposed = false;

  async function requestLock() {
    if (disabled || disposed || !active) return false;
    if (doc && doc.visibilityState === 'hidden') return false;
    if (!nav?.wakeLock?.request) return false;
    if (sentinel && !sentinel.released) return true;

    try {
      const acquired = await nav.wakeLock.request('screen');
      if (disposed || !active) {
        try {
          await acquired.release();
        } catch {
          // ignore
        }
        return false;
      }
      sentinel = acquired;
      sentinel.addEventListener?.('release', () => {
        if (sentinel === acquired) sentinel = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  async function releaseLock() {
    const current = sentinel;
    sentinel = null;
    if (!current) return;
    try {
      await current.release();
    } catch {
      // ignore
    }
  }

  function onVisibilityChange() {
    if (!doc) return;
    if (doc.visibilityState === 'hidden') {
      releaseLock();
    } else if (active) {
      requestLock();
    }
  }

  function onUserGesture() {
    if (active && (!sentinel || sentinel.released)) {
      requestLock();
    }
  }

  function start() {
    if (disposed) return;
    active = true;
    if (disabled) return;
    doc?.addEventListener?.('visibilitychange', onVisibilityChange);
    win?.addEventListener?.('pointerdown', onUserGesture, { passive: true });
    win?.addEventListener?.('keydown', onUserGesture, { passive: true });
    requestLock();
  }

  function stop() {
    active = false;
    doc?.removeEventListener?.('visibilitychange', onVisibilityChange);
    win?.removeEventListener?.('pointerdown', onUserGesture);
    win?.removeEventListener?.('keydown', onUserGesture);
    releaseLock();
  }

  function dispose() {
    disposed = true;
    stop();
  }

  return {
    start,
    stop,
    dispose,
    requestLock,
    releaseLock,
    isHeld: () => Boolean(sentinel && !sentinel.released)
  };
}
