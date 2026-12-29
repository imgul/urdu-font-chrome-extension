(function (root, factory) {
  const shared = root.UFShared || (typeof require === 'function' ? require('./shared.js') : null);
  const api = factory(root, shared);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root && root.document && root.chrome && root.chrome.runtime && root.chrome.runtime.id) {
    root.UFContent = api;
    api.start().catch((error) => console.error('Urdu Font & Reader could not start:', error));
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root, shared) {
  'use strict';

  if (!shared) throw new Error('UFShared must be loaded before content.js');

  const HOST_ID = 'uf-reader-host';
  const STYLE_ID = 'uf-reader-font-faces';
  const MARK_ATTRIBUTE = 'data-uf-font';
  const INLINE_PROPERTIES = [
    '--uf-font-family', '--uf-font-size', '--uf-line-height', '--uf-letter-spacing',
    '--uf-word-spacing', '--uf-original-font', '--uf-original-font-size'
  ];
  const EXCLUDED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'META', 'LINK', 'TITLE',
    'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'OPTGROUP', 'BUTTON', 'CODE', 'PRE',
    'KBD', 'SAMP', 'SVG', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'VIDEO', 'AUDIO',
    'IMG', 'PICTURE', 'SOURCE', 'TRACK', 'MAP', 'AREA'
  ]);
  const EXCLUDED_ANCESTOR_SELECTOR = Array.from(EXCLUDED_TAGS, (tag) => tag.toLowerCase()).join(',');
  const EDITOR_SELECTOR = [
    '[contenteditable]:not([contenteditable="false"])', '[role="textbox"]',
    '[role="searchbox"]', '.monaco-editor', '.CodeMirror', '.cm-editor',
    '.prosemirror', '.ProseMirror', '.ql-editor', '.tiptap', '.lexical',
    '.public-DraftEditor-content', '.DraftEditor-root', '[data-slate-editor]'
  ].join(',');
  const PAGE_THEME_EXCLUDED_SELECTOR = [
    'script', 'style', 'noscript', 'template', 'head', 'meta', 'link', 'title',
    'input', 'textarea', 'select', 'option', 'optgroup', 'button', 'kbd', 'samp',
    'svg', 'canvas', 'iframe', 'object', 'embed', 'video', 'audio', 'img', 'picture',
    'source', 'track', 'map', 'area', 'nav', 'aside', 'footer', 'dialog',
    'body > header', 'body > footer', 'body > nav', 'body > aside',
    '[contenteditable]:not([contenteditable="false"])',
    '[role="textbox"]', '[role="searchbox"]', '[role="button"]', '[role="menu"]',
    '[role="toolbar"]', '[role="navigation"]', '[role="tablist"]', '[role="dialog"]',
    '[role="banner"]', '[role="contentinfo"]', '.monaco-editor', '.CodeMirror', '.cm-editor',
    '.prosemirror', '.ProseMirror', '.ql-editor', '.tiptap', '.lexical',
    '.public-DraftEditor-content', '.DraftEditor-root', '[data-slate-editor]'
  ].join(',');
  const PAGE_THEME_READING_SELECTOR = [
    'article', 'main', '[role="main"]', '[role="log"]', '[data-message-id]',
    '#mw-content-text', '.mw-parser-output', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'li', 'blockquote'
  ].join(',');
  const PAGE_THEME_UI_CLASS_RE = /(^|[\s_-])(sidebar|sidenav|navigation|nav|navbar|topbar|toolbar|menu|drawer)([\s_-]|$)/i;
  const PAGE_THEME_ICON_RE = /(^|\s)(material-icons|material-symbols|icon|fa[srl]?|glyph)(\s|$)/i;
  const ARABIC_UNICODE_RANGE = 'U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFF';
  const BASE_CSS = `[data-uf-font] {
    font-family: var(--uf-font-family) !important;
    font-size: var(--uf-font-size, 1em) !important;
    line-height: var(--uf-line-height, 1.8) !important;
    letter-spacing: var(--uf-letter-spacing, 0em) !important;
    word-spacing: var(--uf-word-spacing, 0em) !important;
  }`;

  const state = {
    started: false,
    globalSettings: { ...shared.DEFAULT_SETTINGS },
    siteSettings: {},
    customFonts: [],
    effectiveSettings: { ...shared.DEFAULT_SETTINGS },
    systemDark: false,
    panelOpen: false,
    readerOpen: false,
    rulerEnabled: false,
    rulerY: 0,
    readerBlocks: [],
    status: 'Ready',
    speechGeneration: 0,
    speechActive: false,
    speechPaused: false,
    speechQueue: [],
    speechIndex: 0
  };

  const marked = new Set();
  const inlineOriginals = new WeakMap();
  const ui = {};
  let styleElement = null;
  let host = null;
  let shadow = null;
  let observer = null;
  const shadowRoots = new Set();
  const observedShadowRoots = new WeakSet();
  let scanTimer = null;
  let storageBound = false;
  let messagesBound = false;
  let pageEventsBound = false;
  let systemThemeBound = false;
  let pageThemeRoot = null;
  let pageThemeValue = '';
  const pageThemeElements = new Set();
  const pageThemeBackdropElements = new Set();
  const pageThemeInlineOriginals = new WeakMap();
  const documentFontFaces = new Map();

  function documentObject() {
    return root.document;
  }

  function currentUrl() {
    return root.location && root.location.href ? root.location.href : 'https://localhost/';
  }

  function currentSettings() {
    return shared.resolveSettings(state.globalSettings, state.siteSettings, currentUrl());
  }

  function storageGet(defaults) {
    if (!root.chrome || !root.chrome.storage || !root.chrome.storage.local) {
      return Promise.resolve(defaults);
    }
    return new Promise((resolve, reject) => {
      root.chrome.storage.local.get(defaults, (items) => {
        const error = root.chrome.runtime && root.chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve(items || defaults);
      });
    });
  }

  function storageSet(values) {
    if (!root.chrome || !root.chrome.storage || !root.chrome.storage.local) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      root.chrome.storage.local.set(values, () => {
        const error = root.chrome.runtime && root.chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve();
      });
    });
  }

  function loadStorage(includeCustomFonts = true) {
    const defaults = { settings: shared.DEFAULT_SETTINGS, siteSettings: {} };
    if (includeCustomFonts) defaults.customFonts = [];
    return storageGet(defaults).then((items) => {
      state.globalSettings = shared.normalizeSettings(items.settings);
      state.siteSettings = items.siteSettings && typeof items.siteSettings === 'object' ? items.siteSettings : {};
      if (includeCustomFonts) state.customFonts = shared.normalizeCustomFonts(items.customFonts);
      state.effectiveSettings = currentSettings();
    });
  }

  function setInline(element, property, value) {
    let originals = inlineOriginals.get(element);
    if (!originals) {
      originals = {};
      inlineOriginals.set(element, originals);
    }
    if (!Object.prototype.hasOwnProperty.call(originals, property)) {
      originals[property] = element.style.getPropertyValue(property);
    }
    element.style.setProperty(property, value);
  }

  function unmarkElement(element) {
    const originals = inlineOriginals.get(element) || {};
    for (const property of INLINE_PROPERTIES) {
      if (Object.prototype.hasOwnProperty.call(originals, property) && originals[property]) {
        element.style.setProperty(property, originals[property]);
      } else {
        element.style.removeProperty(property);
      }
    }
    inlineOriginals.delete(element);
    element.removeAttribute(MARK_ATTRIBUTE);
    element.removeAttribute('data-uf-language');
    marked.delete(element);
  }

  function clearMarks() {
    for (const element of Array.from(marked)) unmarkElement(element);
  }

  function isExcluded(element) {
    if (!element || element.nodeType !== 1) return true;
    if (element.id === HOST_ID || element.hasAttribute('data-uf-host')) return true;
    if (element.closest && element.closest(`#${HOST_ID}`)) return true;
    if (element.closest && element.closest(EXCLUDED_ANCESTOR_SELECTOR)) return true;
    if (element.isContentEditable || (element.closest && element.closest(EDITOR_SELECTOR))) return true;
    if (element.closest && element.closest('[aria-hidden="true"], [role="img"]')) return true;
    if (!marked.has(element) && element.hasAttribute(MARK_ATTRIBUTE)) return true;
    const className = typeof element.className === 'string' ? element.className : '';
    if (/(^|\s)(material-icons|material-symbols|icon|fa[srlb]?|glyph)(\s|$)/i.test(className)) return true;
    return false;
  }

  function directText(element) {
    let text = '';
    for (const node of Array.from(element.childNodes || [])) {
      if (node.nodeType === 3) text += node.nodeValue || '';
    }
    return text;
  }

  function languageHint(element) {
    let current = element;
    while (current && current.nodeType === 1) {
      const hint = current.getAttribute('lang') || current.getAttribute('xml:lang') || current.getAttribute('data-lang');
      if (hint) return hint;
      current = current.parentElement;
    }
    return '';
  }

  function fontForElement(element) {
    const settings = state.effectiveSettings;
    if (!settings.enabled || settings.fontMode === 'original' || isExcluded(element)) return null;
    const text = directText(element);
    if (!shared.hasArabicScript(text)) return null;
    const fontId = shared.detectFontForText(text, languageHint(element), settings.fontMode);
    if (!fontId) return null;
    if (fontId.startsWith('custom-') && !state.customFonts.some((font) => font.id === fontId)) {
      return shared.detectFontForText(text, languageHint(element), 'auto');
    }
    return fontId;
  }

  function originalStyles(element) {
    const computed = root.getComputedStyle ? root.getComputedStyle(element) : null;
    let family = computed && computed.fontFamily ? computed.fontFamily : 'serif';
    let size = computed && parseFloat(computed.fontSize) ? parseFloat(computed.fontSize) : 16;
    const parent = element.parentElement && element.parentElement.closest(`[${MARK_ATTRIBUTE}]`);
    if (parent && marked.has(parent)) {
      const parentOriginalSize = Number(parent.style.getPropertyValue('--uf-original-font-size')) || 16;
      const parentCurrentSize = root.getComputedStyle ? parseFloat(root.getComputedStyle(parent).fontSize) : parentOriginalSize;
      if (parentCurrentSize > 0) size = parentOriginalSize * (size / parentCurrentSize);
      const parentFamily = parent.style.getPropertyValue('--uf-original-font');
      if (parentFamily && /UF (Noto|Vazirmatn|Custom)/.test(family)) family = parentFamily;
    }
    return { family, size: Math.max(1, size) };
  }

  function updateMark(element, fontId) {
    const family = shared.fontFamilyFor(fontId, state.customFonts);
    if (!family) return;
    const settings = state.effectiveSettings;
    const originalSize = Number(element.style.getPropertyValue('--uf-original-font-size')) || 16;
    setInline(element, '--uf-font-family', family);
    setInline(element, '--uf-font-size', `${Math.round(originalSize * settings.fontSize) / 100}px`);
    setInline(element, '--uf-line-height', String(settings.lineHeight));
    setInline(element, '--uf-letter-spacing', `${settings.letterSpacing}em`);
    setInline(element, '--uf-word-spacing', `${settings.wordSpacing}em`);
    element.setAttribute(MARK_ATTRIBUTE, fontId);
    element.setAttribute('data-uf-language', shared.languageFromHint(languageHint(element)) || 'auto');
  }

  function markElement(element, fontId, original) {
    if (marked.has(element)) {
      updateMark(element, fontId);
      return;
    }
    const styles = original || originalStyles(element);
    setInline(element, '--uf-original-font', styles.family);
    setInline(element, '--uf-original-font-size', String(styles.size));
    marked.add(element);
    updateMark(element, fontId);
  }

  function refreshMarks() {
    for (const element of Array.from(marked)) {
      if (!element.isConnected) {
        unmarkElement(element);
        continue;
      }
      const fontId = fontForElement(element);
      if (!fontId) unmarkElement(element);
      else updateMark(element, fontId);
    }
  }

  function observeShadowRoot(rootNode) {
    shadowRoots.add(rootNode);
    if (!observer || observedShadowRoots.has(rootNode)) return;
    observedShadowRoots.add(rootNode);
    observer.observe(rootNode, { childList: true, subtree: true, characterData: true });
  }

  function ensureShadowStyle(rootNode) {
    if (rootNode.host && rootNode.host.id === HOST_ID) return;
    if (rootNode.querySelector('style[data-uf-shadow-style]')) return;
    const style = documentObject().createElement('style');
    style.setAttribute('data-uf-shadow-style', 'true');
    style.textContent = BASE_CSS;
    rootNode.append(style);
  }

  function collectElements(scope) {
    const result = [];
    const visited = new WeakSet();
    const visit = (rootNode) => {
      if (!rootNode || visited.has(rootNode)) return;
      visited.add(rootNode);
      if (rootNode.nodeType === 11) {
        ensureShadowStyle(rootNode);
        observeShadowRoot(rootNode);
      }
      if (rootNode.nodeType === 1) result.push(rootNode);
      if (!documentObject().createTreeWalker) return;
      const walker = documentObject().createTreeWalker(rootNode, 1, null);
      while (walker.nextNode()) {
        const current = walker.currentNode;
        if (current.id === HOST_ID || current.hasAttribute('data-uf-host')) continue;
        result.push(current);
        if (current.shadowRoot) visit(current.shadowRoot);
      }
    };
    visit(scope);
    return result;
  }

  function scan(scope) {
    if (!state.effectiveSettings.enabled || state.effectiveSettings.fontMode === 'original') return;
    const elements = collectElements(scope || documentObject().documentElement);
    const pending = [];
    // Capture original computed styles before any parent in this batch is overridden.
    for (const element of elements) {
      if (marked.has(element) || isExcluded(element)) continue;
      const fontId = fontForElement(element);
      if (fontId) pending.push({ element, fontId, original: originalStyles(element) });
    }
    for (const item of pending) markElement(item.element, item.fontId, item.original);
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = root.setTimeout(() => {
      scanTimer = null;
      if (!state.started) return;
      refreshMarks();
      scan(documentObject().documentElement);
      updatePageTheme();
    }, 120);
  }

  function findPageThemeRoot() {
    const doc = documentObject();
    const selectors = ['article', '#mw-content-text', '.mw-parser-output', 'main', '[role="main"]', '[role="log"]'];
    for (const selector of selectors) {
      const candidate = doc.querySelector(selector);
      if (candidate && (!host || !candidate.contains(host)) && pageThemeElementAllowed(candidate) && candidate.textContent.trim().length > 40) return candidate;
    }
    return doc.body || doc.documentElement;
  }

  function pageThemeHasDirectText(element) {
    return Array.from(element.childNodes || []).some((node) => node.nodeType === 3 && Boolean((node.nodeValue || '').trim()));
  }

  function pageThemeShouldMark(element, themeRoot) {
    const doc = documentObject();
    if (element === doc.body || element === doc.documentElement) return false;
    if (element === themeRoot) return true;
    return pageThemeHasDirectText(element) || element.matches(PAGE_THEME_READING_SELECTOR);
  }

  function pageThemeHasUIAncestor(element) {
    let current = element;
    while (current && current.nodeType === 1) {
      const className = typeof current.className === 'string' ? current.className : '';
      if (PAGE_THEME_UI_CLASS_RE.test(`${current.id} ${className}`) || PAGE_THEME_ICON_RE.test(className)) return true;
      current = current.parentElement;
    }
    return false;
  }

  function pageThemeElementAllowed(element) {
    if (!element || element.nodeType !== 1 || element.id === HOST_ID || element.hasAttribute('data-uf-host')) return false;
    if (element.getRootNode && element.getRootNode() !== documentObject()) return false;
    if (element.closest(PAGE_THEME_EXCLUDED_SELECTOR)) return false;
    if (element.isContentEditable || (element.closest && element.closest(EDITOR_SELECTOR))) return false;
    if (element.closest && element.closest('[aria-hidden="true"], [role="img"]')) return false;
    if (pageThemeHasUIAncestor(element)) return false;
    return true;
  }

  function restorePageThemeElement(element) {
    const originals = pageThemeInlineOriginals.get(element);
    if (originals) {
      for (const [property, original] of originals) {
        if (original.value) element.style.setProperty(property, original.value, original.priority);
        else element.style.removeProperty(property);
      }
      pageThemeInlineOriginals.delete(element);
    }
    element.removeAttribute('data-uf-page-surface');
    element.removeAttribute('data-uf-page-link');
    element.removeAttribute('data-uf-page-text');
    element.removeAttribute('data-uf-page-theme-root');
    element.removeAttribute('data-uf-page-backdrop');
    pageThemeElements.delete(element);
    pageThemeBackdropElements.delete(element);
  }

  function restorePageThemeColor(element) {
    const originals = pageThemeInlineOriginals.get(element);
    const original = originals && originals.get('color');
    if (original) {
      if (original.value) element.style.setProperty('color', original.value, original.priority);
      else element.style.removeProperty('color');
      originals.delete('color');
    }
    element.removeAttribute('data-uf-page-text');
  }

  function setPageThemeStyle(element, property, value) {
    let originals = pageThemeInlineOriginals.get(element);
    if (!originals) {
      originals = new Map();
      pageThemeInlineOriginals.set(element, originals);
    }
    if (!originals.has(property)) {
      originals.set(property, {
        value: element.style.getPropertyValue(property),
        priority: element.style.getPropertyPriority(property)
      });
    }
    // Inline important declarations also override site inline !important rules.
    element.style.setProperty(property, value, 'important');
  }

  function clearPageTheme() {
    const elements = new Set([...pageThemeElements, ...pageThemeBackdropElements]);
    for (const element of elements) restorePageThemeElement(element);
    pageThemeElements.clear();
    pageThemeBackdropElements.clear();
    pageThemeRoot = null;
    pageThemeValue = '';
    const doc = documentObject();
    if (doc && doc.documentElement) doc.documentElement.removeAttribute('data-uf-page-theme');
  }

  function updatePageTheme() {
    const doc = documentObject();
    if (!doc || !doc.documentElement || !state.effectiveSettings.enabled) {
      clearPageTheme();
      return;
    }
    const themeRoot = findPageThemeRoot();
    if (!themeRoot) {
      clearPageTheme();
      return;
    }
    const value = shared.resolveTheme(state.effectiveSettings.theme, state.systemDark);
    if (pageThemeRoot !== themeRoot || pageThemeValue !== value) {
      clearPageTheme();
      pageThemeRoot = themeRoot;
      pageThemeValue = value;
    }
    doc.documentElement.setAttribute('data-uf-page-theme', value);
    const palette = shared.themeDefinition(value, state.systemDark);

    for (const element of Array.from(pageThemeBackdropElements)) {
      if (!element.isConnected || (element !== doc.documentElement && element !== doc.body)) restorePageThemeElement(element);
    }
    for (const element of [doc.documentElement, doc.body].filter(Boolean)) {
      if (pageThemeBackdropElements.has(element)) continue;
      element.setAttribute('data-uf-page-backdrop', 'true');
      setPageThemeStyle(element, 'background-color', palette.background);
      pageThemeBackdropElements.add(element);
    }

    for (const element of Array.from(pageThemeElements)) {
      if (!element.isConnected || !pageThemeElementAllowed(element) || !pageThemeShouldMark(element, themeRoot)) {
        restorePageThemeElement(element);
      }
    }
    for (const element of collectElements(themeRoot)) {
      if (!pageThemeElementAllowed(element) || !pageThemeShouldMark(element, themeRoot)) {
        if (pageThemeElements.has(element)) restorePageThemeElement(element);
        continue;
      }
      const isLink = element.tagName === 'A' || (element.closest && element.closest('a'));
      if (!pageThemeElements.has(element)) {
        element.setAttribute('data-uf-page-surface', 'true');
        if (element === themeRoot) element.setAttribute('data-uf-page-theme-root', 'true');
        setPageThemeStyle(element, 'background-color', palette.background);
        pageThemeElements.add(element);
      }
      if (isLink) element.setAttribute('data-uf-page-link', 'true');
      else element.removeAttribute('data-uf-page-link');
      // Do not change inherited colors for editors or interactive controls.
      if (element.querySelector(PAGE_THEME_EXCLUDED_SELECTOR)) restorePageThemeColor(element);
      else {
        element.setAttribute('data-uf-page-text', 'true');
        setPageThemeStyle(element, 'color', isLink ? palette.link : palette.text);
      }
    }
  }

  function cssUrl(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function fontUrl(file) {
    if (root.chrome && root.chrome.runtime && root.chrome.runtime.getURL) {
      return root.chrome.runtime.getURL(`assets/fonts/${file}`);
    }
    return `assets/fonts/${file}`;
  }

  function fontFaceCss() {
    const faces = shared.FONT_DEFINITIONS.map((font) => `
      @font-face {
        font-family: '${font.family}';
        font-style: normal;
        font-display: swap;
        font-weight: 400;
        src: url("${cssUrl(fontUrl(font.file))}") format('woff2');
        unicode-range: ${ARABIC_UNICODE_RANGE};
      }`).join('\n');
    const customFaces = state.customFonts.map((font) => {
      const format = font.mimeType.includes('woff2') ? 'woff2' :
        font.mimeType.includes('woff') ? 'woff' :
          font.mimeType.includes('otf') ? 'opentype' : 'truetype';
      return `
      @font-face {
        font-family: 'UF Custom ${font.id}';
        font-style: normal;
        font-display: swap;
        src: url("${cssUrl(font.dataUrl)}") format('${format}');
      }`;
    }).join('\n');
    return `${faces}\n${customFaces}`;
  }

  function registerDocumentFonts() {
    const doc = documentObject();
    // Font faces belong to the document font set, including when reader UI uses a shadow root.
    if (!doc.fonts || typeof root.FontFace !== 'function') return;
    const register = (key, family, source) => {
      if (documentFontFaces.has(key)) return;
      try {
        const face = new root.FontFace(family, `url("${cssUrl(source)}")`, { display: 'swap' });
        documentFontFaces.set(key, face);
        face.load().then((loaded) => doc.fonts.add(loaded)).catch(() => {
          documentFontFaces.delete(key);
        });
      } catch (_) {
        documentFontFaces.delete(key);
      }
    };
    for (const font of shared.FONT_DEFINITIONS) {
      register(font.id, font.family, fontUrl(font.file));
    }
    for (const font of state.customFonts) {
      register(font.id, `UF Custom ${font.id}`, font.dataUrl);
    }
  }

  function ensureStyle() {
    const doc = documentObject();
    if (!doc) return;
    styleElement = doc.querySelector(`style[data-uf-style="${STYLE_ID}"]`);
    if (!styleElement) {
      styleElement = doc.createElement('style');
      styleElement.id = STYLE_ID;
      styleElement.setAttribute('data-uf-style', STYLE_ID);
      (doc.head || doc.documentElement).appendChild(styleElement);
    }
    styleElement.textContent = fontFaceCss();
    registerDocumentFonts();
  }

  function applySettings() {
    state.effectiveSettings = currentSettings();
    ensureStyle();
    updatePageTheme();
    if (!state.effectiveSettings.enabled || state.effectiveSettings.fontMode === 'original') clearMarks();
    else {
      refreshMarks();
      scan(documentObject().documentElement);
    }
    if (state.readerOpen) renderReaderBlocks();
    if (state.rulerEnabled) moveRuler(state.rulerY);
    syncUI();
  }

  function saveEffectiveSettings(patch) {
    const key = shared.getSiteKey(currentUrl());
    const hasOverride = Object.prototype.hasOwnProperty.call(state.siteSettings, key);
    if (hasOverride) {
      const effective = currentSettings();
      const siteSettings = {
        ...state.siteSettings,
        [key]: shared.normalizeSettings({ ...effective, ...patch })
      };
      state.siteSettings = siteSettings;
      state.effectiveSettings = currentSettings();
      applySettings();
      return storageSet({ siteSettings }).catch((error) => {
        setStatus(`Could not save: ${error.message}`);
        return loadStorage().then(applySettings);
      });
    }
    const settings = shared.normalizeSettings({ ...state.globalSettings, ...patch });
    state.globalSettings = settings;
    state.effectiveSettings = currentSettings();
    applySettings();
    return storageSet({ settings }).catch((error) => {
      setStatus(`Could not save: ${error.message}`);
      return loadStorage().then(applySettings);
    });
  }

  function element(tag, className, text) {
    const node = documentObject().createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, onClick, className) {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function field(labelText, control) {
    const label = element('label', 'uf-field');
    label.append(element('span', 'uf-field-label', labelText), control);
    return label;
  }

  function rangeField(labelText, key, minimum, maximum, step, suffix) {
    const input = element('input', 'uf-range');
    input.type = 'range';
    input.min = String(minimum);
    input.max = String(maximum);
    input.step = String(step);
    input.setAttribute('aria-label', labelText);
    const output = element('output', 'uf-output');
    const updateOutput = () => { output.textContent = `${input.value}${suffix}`; };
    input.addEventListener('input', () => {
      updateOutput();
      saveEffectiveSettings({ [key]: Number(input.value) });
    });
    const wrapper = element('div', 'uf-range-wrap');
    wrapper.append(input, output);
    updateOutput();
    ui[key] = { input, output, updateOutput };
    return field(labelText, wrapper);
  }

  function makeThemeSelect(labelText = 'Reading theme') {
    const select = element('select', 'uf-select');
    select.setAttribute('aria-label', labelText);
    for (const [value, label] of shared.THEME_OPTIONS) {
      const option = element('option', null, label);
      option.value = value;
      select.append(option);
    }
    select.addEventListener('change', () => saveEffectiveSettings({ theme: select.value }));
    return select;
  }

  function syncFontOptions() {
    if (!ui.fontSelect) return;
    const selected = state.effectiveSettings.fontMode;
    const choices = [
      ['auto', 'Auto · language aware'],
      ['original', 'Original fonts'],
      ...shared.FONT_DEFINITIONS.map((font) => [font.id, font.name]),
      ...state.customFonts.map((font) => [font.id, `${font.name} (custom)`])
    ];
    ui.fontSelect.replaceChildren(...choices.map(([value, label]) => {
      const option = element('option', null, label);
      option.value = value;
      return option;
    }));
    ui.fontSelect.value = choices.some(([value]) => value === selected) ? selected : 'auto';
  }

  const READER_THEME_CSS = Object.entries(shared.THEME_DEFINITIONS).map(([theme, palette]) => `
    .uf-reader[data-theme="${theme}"] {
      --uf-reader-bg: ${palette.background};
      --uf-reader-surface: ${palette.surface};
      --uf-reader-text: ${palette.text};
      --uf-reader-muted: ${palette.muted};
      --uf-reader-accent: ${palette.accent};
      --uf-reader-border: ${palette.border};
      color-scheme: ${palette.colorScheme};
    }`).join('\n');

  const SHADOW_CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button, input, select { font: inherit; }
    button { cursor: pointer; }
    .uf-launcher {
      position: fixed; right: 18px; bottom: 18px; z-index: 2147483647;
      width: 52px; height: 52px; border: 0; border-radius: 16px;
      background: #173f35; color: #fff; font-size: 25px; font-weight: 700;
      box-shadow: 0 8px 28px rgba(0,0,0,.25); pointer-events: auto;
    }
    .uf-launcher:hover, .uf-launcher:focus-visible { background: #245c4d; outline: 3px solid #f4b942; outline-offset: 3px; }
    .uf-panel {
      position: fixed; right: 18px; bottom: 82px; z-index: 2147483647;
      width: min(350px, calc(100vw - 36px)); max-height: min(680px, calc(100vh - 110px));
      overflow: auto; padding: 18px; border: 1px solid #d7e2dc; border-radius: 18px;
      background: #fff; color: #18332c; box-shadow: 0 18px 60px rgba(0,0,0,.28);
      pointer-events: auto; font-family: system-ui, sans-serif; font-size: 14px;
    }
    .uf-panel-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    .uf-panel-header strong { font-size: 17px; }
    .uf-icon-button { border: 0; background: transparent; color: inherit; border-radius: 8px; padding: 7px 10px; font-size: 20px; }
    .uf-icon-button:focus-visible, .uf-button:focus-visible, .uf-launcher:focus-visible { outline: 3px solid #b07500; outline-offset: 2px; }
    .uf-field { display: grid; gap: 6px; margin: 12px 0; font-weight: 600; }
    .uf-field-label { font-size: 13px; }
    .uf-select { width: 100%; min-height: 40px; padding: 8px 10px; border: 1px solid #b9c9c1; border-radius: 9px; background: #fff; color: #18332c; }
    .uf-check { display: flex; align-items: center; gap: 9px; font-weight: 600; }
    .uf-check input { width: 20px; height: 20px; accent-color: #173f35; }
    .uf-range-wrap { display: grid; grid-template-columns: 1fr 58px; align-items: center; gap: 10px; }
    .uf-range { width: 100%; accent-color: #173f35; }
    .uf-output { text-align: right; font-variant-numeric: tabular-nums; font-weight: 500; }
    .uf-button-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
    .uf-button { min-height: 40px; padding: 8px 10px; border: 1px solid #173f35; border-radius: 9px; background: #173f35; color: #fff; font-weight: 650; }
    .uf-button:hover { background: #245c4d; }
    .uf-button.uf-secondary { background: #fff; color: #173f35; }
    .uf-button.uf-secondary:hover { background: #edf5f1; }
    .uf-status { min-height: 20px; margin-top: 12px; color: #52675f; font-size: 12px; line-height: 1.4; }
    .uf-options-link { margin-top: 10px; width: 100%; }
    .uf-ruler { position: fixed; left: 0; right: 0; z-index: 2147483646; pointer-events: none; border-top: 2px solid rgba(173, 113, 0, .75); border-bottom: 2px solid rgba(173, 113, 0, .75); background: rgba(255, 221, 128, .22); }
    .uf-reader { position: fixed; inset: 0; z-index: 2147483647; display: flex; justify-content: center; padding: 24px; background: var(--uf-reader-bg, #f7f4ed); color: var(--uf-reader-text, #29332f); color-scheme: light; pointer-events: auto; font-family: system-ui, sans-serif; }
    ${READER_THEME_CSS}
    .uf-reader-window { display: flex; flex-direction: column; width: min(800px, 100%); height: 100%; overflow: hidden; }
    .uf-reader-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--uf-reader-border, #d8d2c4); }
    .uf-reader-title { margin: 0; font-size: 18px; }
    .uf-reader-controls { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 0; }
    .uf-reader-controls .uf-button { border-color: var(--uf-reader-border, #d8d2c4); background: transparent; color: var(--uf-reader-text, #29332f); }
    .uf-reader-controls .uf-button:hover { background: rgba(127,127,127,.16); }
    .uf-reader .uf-select { border-color: var(--uf-reader-border, #d8d2c4); background: var(--uf-reader-surface, #fffdf8); color: var(--uf-reader-text, #29332f); }
    .uf-reader-content { overflow: auto; padding: 8px 12px 40px 0; font-size: 20px; line-height: 1.8; }
    .uf-reader-block { margin: 0 0 1.1em; }
    .uf-reader-block[data-reader-heading="true"] { margin-top: 1.4em; font-weight: 700; }
    .uf-reader-close { border: 1px solid var(--uf-reader-border, #d8d2c4); background: transparent; color: var(--uf-reader-text, #29332f); border-radius: 8px; padding: 8px 12px; }
    @media (max-width: 600px) { .uf-reader { padding: 12px; } .uf-panel { right: 10px; bottom: 76px; width: calc(100vw - 20px); } .uf-launcher { right: 10px; bottom: 10px; } }
  `;

  function buildPanel() {
    const launcher = button('ع', togglePanel, 'uf-launcher');
    launcher.setAttribute('aria-label', 'Open Urdu Font and Reader controls');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.title = 'Urdu Font & Reader';
    ui.launcher = launcher;

    const panel = element('section', 'uf-panel');
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Urdu Font and Reader controls');
    ui.panel = panel;

    const header = element('div', 'uf-panel-header');
    header.append(element('strong', null, 'Urdu Font & Reader'));
    header.append(button('×', togglePanel, 'uf-icon-button'));
    panel.append(header);

    const enabled = element('input');
    enabled.type = 'checkbox';
    enabled.setAttribute('aria-label', 'Enable reading enhancements');
    enabled.addEventListener('change', () => saveEffectiveSettings({ enabled: enabled.checked }));
    ui.enabled = enabled;
    const enabledLabel = element('label', 'uf-check');
    enabledLabel.append(enabled, element('span', null, 'Enable fonts & page theme'));
    panel.append(enabledLabel);

    const fontSelect = element('select', 'uf-select');
    fontSelect.setAttribute('aria-label', 'Font style');
    fontSelect.addEventListener('change', () => saveEffectiveSettings({ fontMode: fontSelect.value }));
    ui.fontSelect = fontSelect;
    panel.append(field('Font style', fontSelect));
    ui.themeSelect = makeThemeSelect();
    panel.append(field('Reading theme', ui.themeSelect));
    panel.append(rangeField('Text size', 'fontSize', 80, 250, 5, '%'));
    panel.append(rangeField('Line height', 'lineHeight', 1.1, 3, 0.1, '×'));

    const actions = element('div', 'uf-button-row');
    ui.readerButton = button('Reader mode', toggleReader, 'uf-button uf-secondary');
    ui.rulerButton = button('Reading ruler', toggleRuler, 'uf-button uf-secondary');
    ui.speakButton = button('Read aloud', handleSpeakClick, 'uf-button');
    ui.stopButton = button('Stop speech', stopSpeech, 'uf-button uf-secondary');
    actions.append(ui.readerButton, ui.rulerButton, ui.speakButton, ui.stopButton);
    panel.append(actions);
    ui.status = element('div', 'uf-status', state.status);
    ui.status.setAttribute('role', 'status');
    ui.status.setAttribute('aria-live', 'polite');
    panel.append(ui.status);
    panel.append(button('Full settings & custom fonts', () => root.chrome.runtime.openOptionsPage(), 'uf-button uf-secondary uf-options-link'));
  }

  function buildRuler() {
    const ruler = element('div', 'uf-ruler');
    ruler.hidden = true;
    ruler.setAttribute('aria-hidden', 'true');
    ui.ruler = ruler;
  }

  function buildReader() {
    const overlay = element('div', 'uf-reader');
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Reader mode');
    ui.reader = overlay;

    const windowElement = element('div', 'uf-reader-window');
    const header = element('div', 'uf-reader-header');
    ui.readerTitle = element('h2', 'uf-reader-title', 'Reader');
    ui.readerClose = button('Close', closeReader, 'uf-reader-close');
    header.append(ui.readerTitle, ui.readerClose);

    const controls = element('div', 'uf-reader-controls');
    ui.readerSpeak = button('Read aloud', handleSpeakClick, 'uf-button');
    ui.readerStop = button('Stop', stopSpeech, 'uf-button');
    const rate = element('select', 'uf-select');
    rate.setAttribute('aria-label', 'Speech speed');
    for (const value of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
      const option = element('option', null, `${value}×`);
      option.value = String(value);
      rate.append(option);
    }
    rate.addEventListener('change', () => saveEffectiveSettings({ speechRate: Number(rate.value) }));
    ui.readerRate = rate;
    ui.readerTheme = makeThemeSelect('Reader theme');
    controls.append(ui.readerSpeak, ui.readerStop, rate, ui.readerTheme);

    ui.readerContent = element('div', 'uf-reader-content');
    windowElement.append(header, controls, ui.readerContent);
    overlay.append(windowElement);
  }

  function ensureHost() {
    const doc = documentObject();
    if (!doc || !doc.documentElement) return;
    host = doc.querySelector('[data-uf-host]');
    if (!host) {
      host = doc.createElement('div');
      host.id = HOST_ID;
      host.setAttribute('data-uf-host', 'true');
      host.style.cssText = 'all: initial !important; position: fixed !important; left: 0 !important; top: 0 !important; width: 0 !important; height: 0 !important; z-index: 2147483647 !important; pointer-events: none !important;';
      doc.documentElement.appendChild(host);
    }
    shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.replaceChildren();
    const style = element('style', null, SHADOW_CSS);
    shadow.append(style);
    buildRuler();
    buildPanel();
    buildReader();
    shadow.append(ui.ruler, ui.launcher, ui.panel, ui.reader);
    syncFontOptions();
    syncUI();
  }

  function syncUI() {
    if (!ui.panel) return;
    const settings = state.effectiveSettings;
    ui.enabled.checked = settings.enabled;
    syncFontOptions();
    if (Array.from(ui.fontSelect.options).some((option) => option.value === settings.fontMode)) {
      ui.fontSelect.value = settings.fontMode;
    }
    for (const key of ['fontSize', 'lineHeight']) {
      if (!ui[key]) continue;
      ui[key].input.value = String(settings[key]);
      ui[key].updateOutput();
    }
    ui.readerButton.textContent = state.readerOpen ? 'Close reader' : 'Reader mode';
    ui.rulerButton.textContent = state.rulerEnabled ? 'Hide ruler' : 'Reading ruler';
    ui.speakButton.textContent = state.speechPaused ? 'Resume speech' : 'Read aloud';
    if (ui.readerRate) ui.readerRate.value = String(settings.speechRate);
    for (const select of [ui.themeSelect, ui.readerTheme]) {
      if (select) select.value = settings.theme;
    }
    if (ui.reader) {
      ui.reader.dataset.theme = shared.resolveTheme(settings.theme, state.systemDark);
      ui.reader.dataset.themePreference = settings.theme;
    }
    if (ui.status) ui.status.textContent = state.status;
  }

  function setStatus(message) {
    state.status = String(message || '');
    if (ui.status) ui.status.textContent = state.status;
  }

  function togglePanel() {
    state.panelOpen = !state.panelOpen;
    ui.panel.hidden = !state.panelOpen;
    ui.launcher.setAttribute('aria-expanded', String(state.panelOpen));
  }

  function findReaderRoot() {
    const doc = documentObject();
    const selectors = ['article', '#mw-content-text', '.mw-parser-output', 'main', '[role="main"]'];
    for (const selector of selectors) {
      const candidate = doc.querySelector(selector);
      if (candidate && !candidate.contains(host) && candidate.textContent.trim().length > 40) return candidate;
    }
    return doc.body || doc.documentElement;
  }

  function extractReaderBlocks() {
    const source = findReaderRoot();
    if (!source) return [];
    const blocks = [];
    const seen = new Set();
    const nodes = collectElements(source).filter((node) => /^(H[1-6]|P|LI|BLOCKQUOTE)$/.test(node.tagName));
    for (const node of nodes) {
      if (node.contains(host) || isExcluded(node)) continue;
      if (node.tagName === 'LI' && node.parentElement && node.parentElement.closest('li')) continue;
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 2 || seen.has(text)) continue;
      seen.add(text);
      blocks.push({ tag: node.tagName, text, language: languageHint(node) });
      if (blocks.length >= 400) break;
    }
    if (!blocks.length) {
      const text = (source.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ tag: 'P', text, language: languageHint(source) });
    }
    return blocks;
  }

  function renderReaderBlocks() {
    if (!ui.readerContent) return;
    const scrollTop = ui.readerContent.scrollTop;
    const settings = state.effectiveSettings;
    const nodes = state.readerBlocks.map((block) => {
      const tag = /^H[1-6]$/.test(block.tag) ? block.tag.toLowerCase() : 'p';
      const node = element(tag, 'uf-reader-block', block.text);
      node.dir = 'auto';
      if (/^H[1-6]$/.test(block.tag)) node.dataset.readerHeading = 'true';
      const fontId = shared.detectFontForText(block.text, block.language || '', settings.fontMode);
      const family = fontId ? shared.fontFamilyFor(fontId, state.customFonts) : null;
      if (family) node.style.fontFamily = family;
      node.style.fontSize = `${Math.round(20 * settings.fontSize) / 100}px`;
      node.style.lineHeight = String(settings.lineHeight);
      return node;
    });
    ui.readerContent.replaceChildren(...nodes);
    ui.readerContent.scrollTop = scrollTop;
    ui.reader.dataset.theme = shared.resolveTheme(settings.theme, state.systemDark);
    ui.reader.dataset.themePreference = settings.theme;
  }

  function openReader() {
    state.readerBlocks = extractReaderBlocks();
    if (!state.readerBlocks.length) {
      setStatus('No readable text found on this page.');
      syncUI();
      return;
    }
    state.readerOpen = true;
    ui.readerTitle.textContent = documentObject().title || 'Reader';
    renderReaderBlocks();
    ui.reader.hidden = false;
    setStatus(`${state.readerBlocks.length} reading blocks`);
    syncUI();
    ui.readerClose.focus();
  }

  function closeReader() {
    state.readerOpen = false;
    if (ui.reader) ui.reader.hidden = true;
    stopSpeech(false);
    syncUI();
  }

  function toggleReader() {
    if (state.readerOpen) closeReader();
    else openReader();
  }

  function moveRuler(y) {
    if (!ui.ruler) return;
    const settings = state.effectiveSettings;
    const height = root.innerHeight || documentObject().documentElement.clientHeight || 800;
    state.rulerY = shared.clamp(y, 0, height, height / 2);
    ui.ruler.style.top = `${state.rulerY - settings.rulerHeight / 2}px`;
    ui.ruler.style.height = `${settings.rulerHeight}px`;
    ui.ruler.style.boxShadow = settings.rulerDim > 0 ? `0 0 0 9999px rgba(0,0,0,${settings.rulerDim})` : 'none';
  }

  function toggleRuler() {
    state.rulerEnabled = !state.rulerEnabled;
    ui.ruler.hidden = !state.rulerEnabled;
    if (state.rulerEnabled) moveRuler(state.rulerY || (root.innerHeight || 800) / 2);
    setStatus(state.rulerEnabled ? 'Reading ruler on · move the pointer or use Alt + ↑/↓' : 'Reading ruler off');
    syncUI();
  }

  function speechText() {
    const selection = root.getSelection ? root.getSelection().toString().trim() : '';
    if (selection) return selection;
    if (state.readerOpen && state.readerBlocks.length) {
      return state.readerBlocks.map((block) => block.text).join('\n');
    }
    const blocks = extractReaderBlocks();
    if (blocks.length) return blocks.map((block) => block.text).join('\n');
    const source = findReaderRoot();
    return source ? (source.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function stopSpeech(announce) {
    state.speechGeneration += 1;
    state.speechActive = false;
    state.speechPaused = false;
    state.speechQueue = [];
    state.speechIndex = 0;
    if (root.speechSynthesis) root.speechSynthesis.cancel();
    if (announce !== false) setStatus('Speech stopped');
    syncUI();
  }

  function handleSpeakClick() {
    if (state.speechPaused) pauseSpeech();
    else readAloud();
  }

  function speakNext(generation) {
    if (generation !== state.speechGeneration || !state.speechActive || state.speechPaused) return;
    if (state.speechIndex >= state.speechQueue.length) {
      state.speechActive = false;
      setStatus('Finished reading');
      syncUI();
      return;
    }
    const text = state.speechQueue[state.speechIndex];
    const utterance = new root.SpeechSynthesisUtterance(text);
    utterance.rate = state.effectiveSettings.speechRate;
    utterance.onend = () => {
      if (generation !== state.speechGeneration) return;
      state.speechIndex += 1;
      speakNext(generation);
    };
    utterance.onerror = () => {
      if (generation !== state.speechGeneration) return;
      state.speechActive = false;
      setStatus('Speech could not play. Check the installed browser voices.');
      syncUI();
    };
    root.speechSynthesis.speak(utterance);
  }

  function readAloud() {
    if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) {
      setStatus('This browser does not provide text-to-speech.');
      syncUI();
      return;
    }
    stopSpeech(false);
    const chunks = shared.chunkText(speechText(), 180);
    if (!chunks.length) {
      setStatus('Select text or open a page with readable content first.');
      syncUI();
      return;
    }
    state.speechGeneration += 1;
    const generation = state.speechGeneration;
    state.speechQueue = chunks;
    state.speechIndex = 0;
    state.speechActive = true;
    state.speechPaused = false;
    setStatus(`Reading ${chunks.length} section${chunks.length === 1 ? '' : 's'}…`);
    syncUI();
    speakNext(generation);
  }

  function pauseSpeech() {
    if (!state.speechActive || !root.speechSynthesis) return;
    if (state.speechPaused) {
      root.speechSynthesis.resume();
      state.speechPaused = false;
      setStatus('Reading…');
    } else {
      root.speechSynthesis.pause();
      state.speechPaused = true;
      setStatus('Speech paused');
    }
    syncUI();
  }

  function handleMessage(message, sender, sendResponse) {
    if (!message || typeof message.type !== 'string' || !message.type.startsWith('UF_')) return false;
    if (sender && sender.id && root.chrome.runtime.id && sender.id !== root.chrome.runtime.id) return false;
    if (message.type === 'UF_GET_STATE') {
      const key = shared.getSiteKey(currentUrl());
      sendResponse({
        ok: true,
        settings: state.effectiveSettings,
        siteKey: key,
        hasSiteOverride: Object.prototype.hasOwnProperty.call(state.siteSettings, key),
        customFonts: state.customFonts.map(({ id, name, size }) => ({ id, name, size })),
        readerOpen: state.readerOpen,
        rulerEnabled: state.rulerEnabled,
        speechActive: state.speechActive
      });
      return false;
    }
    if (message.type === 'UF_COMMAND') {
      if (message.command === 'toggle-reader') toggleReader();
      if (message.command === 'toggle-ruler') toggleRuler();
      if (message.command === 'read-selection') readAloud();
      if (message.command === 'stop-speech') stopSpeech(false);
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === 'UF_REFRESH') {
      loadStorage().then(() => {
        applySettings();
        sendResponse({ ok: true });
      }).catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    }
    return false;
  }

  function bindSystemTheme() {
    if (systemThemeBound || typeof root.matchMedia !== 'function') return;
    const query = root.matchMedia('(prefers-color-scheme: dark)');
    systemThemeBound = true;
    state.systemDark = Boolean(query.matches);
    const update = () => {
      state.systemDark = Boolean(query.matches);
      syncUI();
      updatePageTheme();
    };
    if (typeof query.addEventListener === 'function') query.addEventListener('change', update);
    else if (typeof query.addListener === 'function') query.addListener(update);
  }

  function bindStorage() {
    if (storageBound || !root.chrome || !root.chrome.storage || !root.chrome.storage.onChanged) return;
    storageBound = true;
    root.chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || (!changes.settings && !changes.siteSettings && !changes.customFonts)) return;
      loadStorage(Boolean(changes.customFonts)).then(applySettings).catch((error) => setStatus(error.message));
    });
  }

  function bindMessages() {
    if (messagesBound || !root.chrome || !root.chrome.runtime || !root.chrome.runtime.onMessage) return;
    messagesBound = true;
    root.chrome.runtime.onMessage.addListener(handleMessage);
  }

  function bindPageEvents() {
    if (pageEventsBound) return;
    pageEventsBound = true;
    documentObject().addEventListener('mousemove', (event) => {
      if (state.rulerEnabled) moveRuler(event.clientY);
    });
    documentObject().addEventListener('keydown', (event) => {
      if (state.readerOpen && event.key === 'Escape') {
        event.preventDefault();
        closeReader();
        return;
      }
      if (!state.rulerEnabled || !event.altKey) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      moveRuler(state.rulerY + (event.key === 'ArrowUp' ? -24 : 24));
    });
  }

  function observe() {
    if (observer || !root.MutationObserver || !documentObject().documentElement) return;
    observer = new root.MutationObserver((mutations) => {
      const relevant = mutations.some((mutation) => {
        const target = mutation.target;
        if (!target || target.nodeType !== 1) return true;
        if (target.id === STYLE_ID || target.id === HOST_ID || target.hasAttribute('data-uf-host') || target.hasAttribute('data-uf-shadow-style')) return false;
        return !(target.closest && target.closest(`#${HOST_ID}`));
      });
      if (relevant) scheduleScan();
    });
    observer.observe(documentObject().documentElement, { childList: true, subtree: true, characterData: true });
    for (const rootNode of shadowRoots) observeShadowRoot(rootNode);
  }

  function start() {
    if (state.started || !root.document || shared.isRestrictedUrl(currentUrl())) return Promise.resolve(false);
    state.started = true;
    bindSystemTheme();
    return loadStorage().then(() => {
      ensureStyle();
      ensureHost();
      bindStorage();
      bindMessages();
      bindPageEvents();
      applySettings();
      observe();
      return true;
    }).catch((error) => {
      state.started = false;
      throw error;
    });
  }

  return {
    start,
    scan,
    applySettings,
    directText,
    isExcluded,
    findReaderRoot,
    extractReaderBlocks,
    toggleReader,
    toggleRuler,
    readAloud,
    stopSpeech
  };
});
