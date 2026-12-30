(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UFShared = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FONT_DEFINITIONS = Object.freeze([
    Object.freeze({
      id: 'nastaliq',
      name: 'Noto Nastaliq Urdu',
      shortName: 'Nastaliq',
      family: 'UF Noto Nastaliq Urdu',
      file: 'noto-nastaliq-urdu-arabic-400-normal.woff2',
      language: 'ur',
      description: 'Traditional Urdu Nastaliq for classical reading'
    }),
    Object.freeze({
      id: 'naskh',
      name: 'Noto Naskh Arabic',
      shortName: 'Naskh',
      family: 'UF Noto Naskh Arabic',
      file: 'noto-naskh-arabic-arabic-400-normal.woff2',
      language: 'ar',
      description: 'Clear Naskh letterforms for Arabic and general reading'
    }),
    Object.freeze({
      id: 'amiri',
      name: 'Amiri',
      shortName: 'Amiri',
      family: 'UF Amiri',
      file: 'amiri-arabic-400-normal.woff2',
      language: 'ar',
      description: 'Classic, elegant Naskh for long-form reading'
    }),
    Object.freeze({
      id: 'scheherazade',
      name: 'Scheherazade New',
      shortName: 'Scheherazade',
      family: 'UF Scheherazade New',
      file: 'scheherazade-new-arabic-400-normal.woff2',
      language: 'ur',
      description: 'Warm, traditional Naskh with Urdu glyph support'
    }),
    Object.freeze({
      id: 'lateef',
      name: 'Lateef',
      shortName: 'Lateef',
      family: 'UF Lateef',
      file: 'lateef-arabic-400-normal.woff2',
      language: 'ur',
      description: 'Generous letterforms for comfortable Urdu reading'
    }),
    Object.freeze({
      id: 'noto-sans-arabic',
      name: 'Noto Sans Arabic',
      shortName: 'Noto Sans',
      family: 'UF Noto Sans Arabic',
      file: 'noto-sans-arabic-arabic-400-normal.woff2',
      language: 'ar',
      description: 'Modern, clean sans-serif Arabic and Urdu letterforms'
    }),
    Object.freeze({
      id: 'noto-kufi-arabic',
      name: 'Noto Kufi Arabic',
      shortName: 'Kufi',
      family: 'UF Noto Kufi Arabic',
      file: 'noto-kufi-arabic-arabic-400-normal.woff2',
      language: 'ar',
      description: 'Geometric Kufi letterforms for headings and contemporary reading'
    }),
    Object.freeze({
      id: 'vazirmatn',
      name: 'Vazirmatn',
      shortName: 'Vazirmatn',
      family: 'UF Vazirmatn',
      file: 'vazirmatn-arabic-400-normal.woff2',
      language: 'fa',
      description: 'Modern Persian typography with open, legible shapes'
    })
  ]);

  // Muted, low-glare palettes are shared by the reader, previews, and page surfaces.
  const THEME_DEFINITIONS = Object.freeze({
    light: Object.freeze({
      label: 'Soft light', background: '#f7f4ed', surface: '#fffdf8', text: '#29332f',
      muted: '#5b6560', accent: '#315f50', link: '#315f50', border: '#d8d2c4', colorScheme: 'light'
    }),
    sepia: Object.freeze({
      label: 'Warm sepia', background: '#f3ead8', surface: '#faf3e5', text: '#3b342b',
      muted: '#6b5e4d', accent: '#6b4f2a', link: '#6b4f2a', border: '#d8c8aa', colorScheme: 'light'
    }),
    dark: Object.freeze({
      label: 'Soft dark', background: '#202625', surface: '#292f2d', text: '#e3ded2',
      muted: '#b8b2a6', accent: '#a9c8b8', link: '#a9c8b8', border: '#46504b', colorScheme: 'dark'
    }),
    contrast: Object.freeze({
      label: 'High contrast', background: '#111111', surface: '#1a1a1a', text: '#ffffff',
      muted: '#d0d0d0', accent: '#ffd166', link: '#ffd166', border: '#555555', colorScheme: 'dark'
    })
  });

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    fontMode: 'auto',
    fontSize: 110,
    lineHeight: 1.8,
    letterSpacing: 0,
    wordSpacing: 0,
    theme: 'system',
    speechRate: 1,
    rulerHeight: 56,
    rulerDim: 0.25
  });

  const THEMES = Object.freeze(['system', ...Object.keys(THEME_DEFINITIONS)]);
  const THEME_OPTIONS = Object.freeze([
    Object.freeze(['system', 'System · auto detect browser']),
    ...Object.entries(THEME_DEFINITIONS).map(([id, theme]) => Object.freeze([id, theme.label]))
  ]);
  const ARABIC_SCRIPT_RE = /[\u0600-\u06ff\u0750-\u077f\u0870-\u088e\u0890-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
  const URDU_HINT_RE = /[\u0679\u067c\u0688\u0691\u06be\u06c3\u06d2\u06fe\u06f0-\u06f9]/;
  const PERSIAN_HINT_RE = /[\u067e\u0686\u0698\u06a9\u06af\u06cc]/;
  const CUSTOM_FONT_ID_RE = /^custom-[a-z0-9-]+$/;
  const DATA_FONT_RE = /^data:font\/(woff2|woff|ttf|otf);base64,[a-z0-9+/=]+$/i;
  const CUSTOM_FONT_FAMILY_CACHE = new WeakMap();
  const MAX_CUSTOM_FONT_DATA_URL_LENGTH = 4 * 1024 * 1024 + 1024;

  function clamp(value, minimum, maximum, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(maximum, Math.max(minimum, number));
  }

  function normalizeTheme(value) {
    // Legacy default preferences follow the browser; explicit theme choices are preserved.
    const theme = value === 'default' ? 'system' : value;
    return THEMES.includes(theme) ? theme : DEFAULT_SETTINGS.theme;
  }

  function resolveTheme(value, systemDark) {
    const theme = normalizeTheme(value);
    if (theme === 'system') return systemDark ? 'dark' : 'light';
    return theme;
  }

  function themeDefinition(value, systemDark) {
    return THEME_DEFINITIONS[resolveTheme(value, systemDark)] || THEME_DEFINITIONS.light;
  }

  function normalizeSettings(input) {
    const source = input && typeof input === 'object' ? input : {};
    const requestedMode = typeof source.fontMode === 'string' ? source.fontMode : 'auto';
    const validMode = requestedMode === 'auto' || requestedMode === 'original' ||
      FONT_DEFINITIONS.some((font) => font.id === requestedMode) || CUSTOM_FONT_ID_RE.test(requestedMode);
    return {
      enabled: source.enabled !== false,
      fontMode: validMode ? requestedMode : 'auto',
      fontSize: Math.round(clamp(source.fontSize, 80, 250, DEFAULT_SETTINGS.fontSize)),
      lineHeight: Math.round(clamp(source.lineHeight, 1.1, 3, DEFAULT_SETTINGS.lineHeight) * 100) / 100,
      letterSpacing: Math.round(clamp(source.letterSpacing, 0, 0.25, 0) * 100) / 100,
      wordSpacing: Math.round(clamp(source.wordSpacing, 0, 0.5, 0) * 100) / 100,
      theme: normalizeTheme(source.theme),
      speechRate: Math.round(clamp(source.speechRate, 0.5, 2, 1) * 100) / 100,
      rulerHeight: Math.round(clamp(source.rulerHeight, 24, 160, DEFAULT_SETTINGS.rulerHeight)),
      rulerDim: Math.round(clamp(source.rulerDim, 0, 0.8, DEFAULT_SETTINGS.rulerDim) * 100) / 100
    };
  }

  function getSiteKey(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch (_) {
      return '';
    }
  }

  function resolveSettings(globalSettings, siteSettings, url) {
    const base = normalizeSettings(globalSettings);
    const key = getSiteKey(url);
    const override = key && siteSettings && typeof siteSettings === 'object' ? siteSettings[key] : null;
    return normalizeSettings(override && typeof override === 'object' ? { ...base, ...override } : base);
  }

  function hasArabicScript(text) {
    return ARABIC_SCRIPT_RE.test(String(text || ''));
  }

  function languageFromHint(hint) {
    const language = String(hint || '').toLowerCase().split(/[-_]/)[0];
    if (language === 'ur') return 'nastaliq';
    if (language === 'fa' || language === 'per') return 'vazirmatn';
    if (['ar', 'ps', 'ku', 'sd', 'yi'].includes(language)) return 'naskh';
    return null;
  }

  function detectFontForText(text, languageHint, mode) {
    const value = String(text || '');
    if (!hasArabicScript(value)) return null;
    if (mode && mode !== 'auto') return mode === 'original' ? null : mode;
    const hinted = languageFromHint(languageHint);
    if (hinted) return hinted;
    if (URDU_HINT_RE.test(value)) return 'nastaliq';
    if (PERSIAN_HINT_RE.test(value)) return 'vazirmatn';
    return 'naskh';
  }

  function getFontDefinition(id) {
    return FONT_DEFINITIONS.find((font) => font.id === id) || null;
  }

  function normalizeCustomFonts(input) {
    if (!Array.isArray(input)) return [];
    return input.filter((font) => {
      return font && typeof font.id === 'string' && CUSTOM_FONT_ID_RE.test(font.id) &&
        typeof font.name === 'string' && font.name.trim().length > 0 && font.name.length <= 80 &&
        typeof font.dataUrl === 'string' && font.dataUrl.length <= MAX_CUSTOM_FONT_DATA_URL_LENGTH &&
        DATA_FONT_RE.test(font.dataUrl) && Number(font.size) > 0 && Number(font.size) <= 3 * 1024 * 1024;
    }).map((font) => ({
      id: font.id,
      name: font.name.trim(),
      dataUrl: font.dataUrl,
      mimeType: typeof font.mimeType === 'string' ? font.mimeType : 'font/woff2',
      size: Number(font.size),
      createdAt: Number(font.createdAt) || 0
    }));
  }

  function fontFamilyFor(id, customFonts) {
    const definition = getFontDefinition(id);
    if (definition) return `'${definition.family}', var(--uf-original-font, serif)`;
    if (!Array.isArray(customFonts)) return null;
    let cache = CUSTOM_FONT_FAMILY_CACHE.get(customFonts);
    if (!cache) {
      cache = new Map();
      CUSTOM_FONT_FAMILY_CACHE.set(customFonts, cache);
    }
    if (cache.has(id)) return cache.get(id);
    const custom = customFonts.find((font) => font && font.id === id);
    const family = custom && CUSTOM_FONT_ID_RE.test(custom.id) &&
      typeof custom.dataUrl === 'string' && DATA_FONT_RE.test(custom.dataUrl)
      ? `'UF Custom ${custom.id}', var(--uf-original-font, serif)`
      : null;
    cache.set(id, family);
    return family;
  }

  function isRestrictedUrl(url) {
    const value = String(url || '');
    return /^(chrome|chrome-extension|edge|about|devtools|view-source):/i.test(value) ||
      /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i.test(value);
  }

  function chunkText(text, maximumLength) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    const limit = clamp(maximumLength, 40, 500, 180);
    if (!clean) return [];
    const chunks = [];
    let remaining = clean;
    while (remaining.length > limit) {
      const window = remaining.slice(0, limit + 1);
      const punctuation = Math.max(
        window.lastIndexOf('. '), window.lastIndexOf('! '), window.lastIndexOf('? '),
        window.lastIndexOf('۔ '), window.lastIndexOf('؟ '), window.lastIndexOf('؛ ')
      );
      const space = window.lastIndexOf(' ');
      let split = punctuation >= limit * 0.35 ? punctuation + 1 : space;
      if (split < limit * 0.35) split = limit;
      chunks.push(remaining.slice(0, split).trim());
      remaining = remaining.slice(split).trim();
    }
    if (remaining) chunks.push(remaining);
    return chunks.filter(Boolean);
  }

  return {
    ARABIC_SCRIPT_RE,
    CUSTOM_FONT_ID_RE,
    DATA_FONT_RE,
    DEFAULT_SETTINGS,
    FONT_DEFINITIONS,
    THEMES,
    THEME_OPTIONS,
    THEME_DEFINITIONS,
    clamp,
    normalizeTheme,
    resolveTheme,
    themeDefinition,
    normalizeSettings,
    getSiteKey,
    resolveSettings,
    hasArabicScript,
    languageFromHint,
    detectFontForText,
    getFontDefinition,
    normalizeCustomFonts,
    fontFamilyFor,
    isRestrictedUrl,
    chunkText
  };
});
