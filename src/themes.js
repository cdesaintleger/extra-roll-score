export const DEFAULT_THEME_ID = 'extra-roll';
export const THEME_STORAGE_KEY = 'extra-roll-score-theme';

export const THEMES = [
  {
    id: 'extra-roll',
    name: 'Extra Roll Officiel',
    description: 'Fond rouge vif facetté, cartes crème à bord blanc, bleu marine & splash jaune',
    dark: false,
    themeColor: '#E83635'
  },
  {
    id: 'nuit-marine',
    name: 'Nuit Marine',
    description: 'Bleu marine profond, cartes crème chaud, accents rouges & jaune vif pour le soir',
    dark: true,
    themeColor: '#101B44'
  },
  {
    id: 'creme-boite',
    name: 'Cartes Crème',
    description: 'Fond beige crème doux, cartes blanches, bleu marine & touches rouges',
    dark: false,
    themeColor: '#F6E7C8'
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
