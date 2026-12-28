export const DEFAULT_THEME_ID = 'extra-roll';
export const THEME_STORAGE_KEY = 'extra-roll-score-theme';

export const THEMES = [
  {
    id: 'extra-roll',
    name: 'Extra Roll',
    description: 'Jaune œuf vif, coquille crème, rouge stop & œuf d’or (thème du jeu)',
    dark: false,
    themeColor: '#FFC72C'
  },
  {
    id: 'poele-nuit',
    name: 'Poêle de Nuit',
    description: 'Fonte sombre, jaune d’œuf lumineux & reflets dorés pour jouer le soir',
    dark: true,
    themeColor: '#1B1612'
  },
  {
    id: 'bassecour',
    name: 'Basse-cour Crème',
    description: 'Coquille douce, terre cuite chaleureuse & or satiné',
    dark: false,
    themeColor: '#F6EBD4'
  }
];

export const DARK_THEME_IDS = new Set(THEMES.filter((t) => t.dark).map((t) => t.id));

export function resolveThemeId(candidate) {
  return THEMES.some((t) => t.id === candidate) ? candidate : DEFAULT_THEME_ID;
}

export function getThemeMeta(themeId) {
  const resolved = resolveThemeId(themeId);
  return THEMES.find((t) => t.id === resolved) || THEMES[0];
}

export function loadSavedTheme(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const raw = storage?.getItem(THEME_STORAGE_KEY);
    return resolveThemeId(raw);
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function applyThemeToDocument(themeId, doc = typeof document !== 'undefined' ? document : null) {
  const meta = getThemeMeta(themeId);
  if (!doc) return meta;
  doc.documentElement?.setAttribute('data-theme', meta.id);
  const metaTag = doc.querySelector?.('meta[name="theme-color"]');
  if (metaTag) {
    metaTag.setAttribute('content', meta.themeColor);
  }
  return meta;
}
