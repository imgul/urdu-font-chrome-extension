(function () {
  'use strict';

  const shared = globalThis.UFShared;
  const $ = (id) => document.getElementById(id);
  const MAX_FONT_SIZE = 3 * 1024 * 1024;
  const state = {
    globalSettings: { ...shared.DEFAULT_SETTINGS },
    siteSettings: {},
    customFonts: []
  };

  function storageGet(defaults) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.get(defaults, (items) => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve(items || defaults);
      });
    });
  }

  function storageSet(values) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(values, () => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve();
      });
    });
  }

  function setStatus(message) {
    $('status').textContent = message;
  }

  function fontChoices() {
    return [
      ['auto', 'Auto · language aware'],
      ['original', 'Original fonts'],
      ...shared.FONT_DEFINITIONS.map((font) => [font.id, font.name]),
      ...state.customFonts.map((font) => [font.id, `${font.name} (custom)`])
    ];
  }

  function fillFontSelect(select, selected) {
    const choices = fontChoices();
    select.replaceChildren(...choices.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    select.value = choices.some(([value]) => value === selected) ? selected : 'auto';
  }

  function fillThemeSelect(select, selected) {
    select.replaceChildren(...shared.THEME_OPTIONS.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    select.value = shared.normalizeTheme(selected);
  }

  function renderThemePreview(theme) {
    $('theme-preview').dataset.theme = shared.normalizeTheme(theme);
  }

  function fillGlobalForm() {
    const settings = state.globalSettings;
    fillFontSelect($('global-font'), settings.fontMode);
    fillThemeSelect($('global-theme'), settings.theme);
    renderThemePreview(settings.theme);
    $('global-size').value = String(settings.fontSize);
    $('global-leading').value = String(settings.lineHeight);
    $('global-letter').value = String(settings.letterSpacing);
    $('global-word').value = String(settings.wordSpacing);
    $('global-rate').value = String(settings.speechRate);
    if (!$('global-rate').value) {
      const option = document.createElement('option');
      option.value = String(settings.speechRate);
      option.textContent = `${settings.speechRate}×`;
      $('global-rate').append(option);
      $('global-rate').value = option.value;
    }
    $('global-ruler-height').value = String(settings.rulerHeight);
    $('global-ruler-dim').value = String(settings.rulerDim);
    $('global-enabled').checked = settings.enabled;
  }

  function siteKeyFromInput(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const key = shared.getSiteKey(raw.includes('://') ? raw : `https://${raw}`);
    return key && /^[a-z0-9.-]+$/.test(key) ? key : '';
  }

  function fillSiteForm(key) {
    const normalizedKey = key || siteKeyFromInput($('site-key').value);
    const existing = normalizedKey && state.siteSettings[normalizedKey] ? state.siteSettings[normalizedKey] : {};
    const settings = shared.normalizeSettings({ ...state.globalSettings, ...existing });
    $('site-key').value = normalizedKey || '';
    fillFontSelect($('site-font'), settings.fontMode);
    fillThemeSelect($('site-theme'), settings.theme);
    $('site-size').value = String(settings.fontSize);
    $('site-leading').value = String(settings.lineHeight);
    $('site-enabled').checked = settings.enabled !== false;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function makeButton(label, className, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  function renderBundledFonts() {
    const list = $('bundled-font-list');
    if (!list) return;
    list.replaceChildren(...shared.FONT_DEFINITIONS.map((font) => {
      const card = document.createElement('article');
      card.className = 'bundled-font';
      const sample = document.createElement('p');
      sample.className = 'bundled-font-sample';
      sample.lang = 'ur';
      sample.dir = 'rtl';
      sample.textContent = 'اردو زبان';
      sample.style.fontFamily = shared.fontFamilyFor(font.id, []);
      const details = document.createElement('div');
      details.className = 'bundled-font-details';
      const name = document.createElement('h3');
      name.textContent = font.name;
      const description = document.createElement('p');
      description.textContent = font.description;
      details.append(name, description, makeButton('Use font', 'button small secondary', () => useFont({ id: font.id, name: font.name })));
      card.append(sample, details);
      return card;
    }));
  }

  function renderCustomFonts() {
    const list = $('custom-font-list');
    if (!state.customFonts.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No custom fonts yet. Bundled Nastaliq, Naskh and Vazirmatn fonts are always available.';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...state.customFonts.map((font) => {
      const item = document.createElement('div');
      item.className = 'list-item';
      const info = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = font.name;
      const details = document.createElement('small');
      details.textContent = `${formatBytes(font.size)} · stored locally`;
      info.append(name, details);
      const actions = document.createElement('div');
      actions.className = 'list-actions';
      actions.append(
        makeButton('Use font', 'button secondary small', () => useFont(font)),
        makeButton('Remove', 'button secondary small', () => removeFont(font))
      );
      item.append(info, actions);
      return item;
    }));
  }

  function renderSiteList() {
    const keys = Object.keys(state.siteSettings).sort();
    const list = $('site-list');
    if (!keys.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No site overrides yet.';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...keys.map((key) => {
      const settings = shared.normalizeSettings(state.siteSettings[key]);
      const item = document.createElement('div');
      item.className = 'list-item';
      const info = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = key;
      const details = document.createElement('small');
      details.textContent = `${settings.enabled ? 'On' : 'Off'} · ${settings.fontMode} · ${settings.fontSize}% · ${settings.theme}`;
      info.append(name, details);
      const actions = document.createElement('div');
      actions.className = 'list-actions';
      actions.append(
        makeButton('Edit', 'button secondary small', () => {
          fillSiteForm(key);
          $('site-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }),
        makeButton('Remove', 'button secondary small', () => removeSite(key))
      );
      item.append(info, actions);
      return item;
    }));
  }

  async function useFont(font) {
    const settings = shared.normalizeSettings({ ...state.globalSettings, fontMode: font.id });
    state.globalSettings = settings;
    try {
      await storageSet({ settings });
      fillGlobalForm();
      setStatus(`${font.name} is now the global font.`);
    } catch (error) {
      setStatus(`Could not save: ${error.message}`);
    }
  }

  async function removeFont(font) {
    const customFonts = state.customFonts.filter((item) => item.id !== font.id);
    const settings = state.globalSettings.fontMode === font.id
      ? shared.normalizeSettings({ ...state.globalSettings, fontMode: 'auto' })
      : state.globalSettings;
    const siteSettings = { ...state.siteSettings };
    for (const [key, value] of Object.entries(siteSettings)) {
      if (value && value.fontMode === font.id) siteSettings[key] = { ...value, fontMode: 'auto' };
    }
    state.customFonts = customFonts;
    state.globalSettings = settings;
    state.siteSettings = siteSettings;
    try {
      await storageSet({ customFonts, settings, siteSettings });
      renderCustomFonts();
      renderSiteList();
      fillGlobalForm();
      fillSiteForm();
      setStatus(`${font.name} removed.`);
    } catch (error) {
      setStatus(`Could not remove: ${error.message}`);
    }
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('The font file could not be read.'));
      reader.readAsDataURL(file);
    });
  }

  function mimeForFile(file) {
    const extension = file.name.split('.').pop().toLowerCase();
    return {
      woff2: 'font/woff2',
      woff: 'font/woff',
      ttf: 'font/ttf',
      otf: 'font/otf'
    }[extension] || '';
  }

  async function addFont(event) {
    event.preventDefault();
    const file = $('font-file').files && $('font-file').files[0];
    if (!file) return setStatus('Choose a font file first.');
    const mimeType = mimeForFile(file);
    if (!mimeType) return setStatus('Choose a TTF, OTF, WOFF or WOFF2 file.');
    if (file.size <= 0 || file.size > MAX_FONT_SIZE) return setStatus('Font files must be between 1 byte and 3 MB.');
    try {
      const dataUrl = await readFile(file);
      const base64 = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : '';
      if (!base64) throw new Error('The font file is empty or unreadable.');
      const fallbackName = file.name.replace(/\.[^.]+$/, '') || 'Custom font';
      const name = ($('font-name').value.trim() || fallbackName).slice(0, 80);
      const font = {
        id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        dataUrl: `data:${mimeType};base64,${base64}`,
        mimeType,
        size: file.size,
        createdAt: Date.now()
      };
      const customFonts = shared.normalizeCustomFonts([...state.customFonts, font]);
      if (customFonts.length !== state.customFonts.length + 1) throw new Error('The font data could not be validated.');
      await storageSet({ customFonts });
      state.customFonts = customFonts;
      $('font-form').reset();
      renderCustomFonts();
      fillGlobalForm();
      fillSiteForm();
      setStatus(`${name} added. Use it from the font menu or the popup.`);
    } catch (error) {
      setStatus(`Could not add font: ${error.message}`);
    }
  }

  async function saveGlobal(event) {
    event.preventDefault();
    const settings = shared.normalizeSettings({
      enabled: $('global-enabled').checked,
      fontMode: $('global-font').value,
      fontSize: Number($('global-size').value),
      lineHeight: Number($('global-leading').value),
      letterSpacing: Number($('global-letter').value),
      wordSpacing: Number($('global-word').value),
      theme: $('global-theme').value,
      speechRate: Number($('global-rate').value),
      rulerHeight: Number($('global-ruler-height').value),
      rulerDim: Number($('global-ruler-dim').value)
    });
    state.globalSettings = settings;
    try {
      await storageSet({ settings });
      fillGlobalForm();
      setStatus('Global preferences saved.');
    } catch (error) {
      setStatus(`Could not save: ${error.message}`);
    }
  }

  async function resetGlobal() {
    state.globalSettings = shared.normalizeSettings(shared.DEFAULT_SETTINGS);
    try {
      await storageSet({ settings: state.globalSettings });
      fillGlobalForm();
      setStatus('Default preferences restored.');
    } catch (error) {
      setStatus(`Could not reset: ${error.message}`);
    }
  }

  async function saveSite(event) {
    event.preventDefault();
    const key = siteKeyFromInput($('site-key').value);
    if (!key) return setStatus('Enter a valid hostname, such as example.com.');
    const existing = state.siteSettings[key] || {};
    const siteSettings = {
      ...state.siteSettings,
      [key]: shared.normalizeSettings({
        ...existing,
        enabled: $('site-enabled').checked,
        fontMode: $('site-font').value,
        fontSize: Number($('site-size').value),
        lineHeight: Number($('site-leading').value),
        theme: $('site-theme').value
      })
    };
    state.siteSettings = siteSettings;
    try {
      await storageSet({ siteSettings });
      renderSiteList();
      fillSiteForm(key);
      setStatus(`Settings saved for ${key}.`);
    } catch (error) {
      setStatus(`Could not save: ${error.message}`);
    }
  }

  async function removeSite(key) {
    const normalizedKey = key || siteKeyFromInput($('site-key').value);
    if (!normalizedKey || !state.siteSettings[normalizedKey]) return setStatus('There is no override for that site.');
    const siteSettings = { ...state.siteSettings };
    delete siteSettings[normalizedKey];
    state.siteSettings = siteSettings;
    try {
      await storageSet({ siteSettings });
      renderSiteList();
      fillSiteForm();
      setStatus(`Override removed for ${normalizedKey}.`);
    } catch (error) {
      setStatus(`Could not remove: ${error.message}`);
    }
  }

  $('global-form').addEventListener('submit', saveGlobal);
  $('reset-global').addEventListener('click', resetGlobal);
  $('font-form').addEventListener('submit', addFont);
  $('site-form').addEventListener('submit', saveSite);
  $('remove-site').addEventListener('click', () => removeSite());
  $('global-theme').addEventListener('change', (event) => renderThemePreview(event.target.value));

  async function init() {
    try {
      const items = await storageGet({ settings: shared.DEFAULT_SETTINGS, siteSettings: {}, customFonts: [] });
      state.globalSettings = shared.normalizeSettings(items.settings);
      state.siteSettings = items.siteSettings && typeof items.siteSettings === 'object' ? items.siteSettings : {};
      state.customFonts = shared.normalizeCustomFonts(items.customFonts);
      fillGlobalForm();
      fillSiteForm();
      renderBundledFonts();
      renderCustomFonts();
      renderSiteList();
      setStatus('Settings loaded. Changes are stored only in this browser.');
    } catch (error) {
      setStatus(`Could not load settings: ${error.message}`);
    }
  }

  init();
})();
