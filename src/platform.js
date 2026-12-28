import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { DARK_THEME_IDS } from './themes.js';

export function isNativeAndroid() {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function setSystemBarTheme(themeId) {
  if (!isNativeAndroid()) return;
  try {
    const isDark = DARK_THEME_IDS.has(themeId);
    await SystemBars.setStyle({
      style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light
    });
  } catch {
    // Ignore on platforms where SystemBars plugin is unavailable
  }
}
