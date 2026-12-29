(function () {
  'use strict';

  const shared = globalThis.UFShared;
  const $ = (id) => document.getElementById(id);
  const state = {
    tab: null,
    globalSettings: { ...shared.DEFAULT_SETTINGS },
    siteSettings: {},
    customFonts: [],
    settings: { ...shared.DEFAULT_SETTINGS },
    siteKey: '',
    hasSiteOverride: false,
    readerOpen: false,
    rulerEnabled: false,
    speechActive: false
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

  function getActiveTab() {
    return new Promise((resolve) => {
      if (!chrome.tabs || !chrome.tabs.query) return resolve(null);
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (chrome.runtime.lastError) return resolve(null);
        resolve(tabs && tabs[0] ? tabs[0] : null);
      });
    });
  }

  function sendToTab(message) {
    if (!state.tab || typeof state.tab.id !== 'number') return Promise.resolve(null);
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(state.tab.id, message, (response) => {
        if (chrome.runtime.lastError) return resolve(null);
        resolve(response || null);
      });
    });
  }

  function pageUrl() {
    return state.tab && state.tab.url ? state.tab.url : 'https://localhost/';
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

  function renderFontOptions() {
    const choices = fontChoices();
    $('font-mode').replaceChildren(...choices.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    $('font-mode').value = choices.some(([value]) => value === state.settings.fontMode) ? state.settings.fontMode : 'auto';
  }

  function renderThemeOptions() {
    $('theme').replaceChildren(...shared.THEME_OPTIONS.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
    $('theme').value = state.settings.theme;
    $('theme-preview').dataset.theme = state.settings.theme;
    $('page-theme').checked = state.settings.pageThemeEnabled;
  }

  function renderRange(key, property, suffix) {
    const value = state.settings[property];
    $(key).value = String(value);
    const formatted = `${value}${suffix}`;
    $(`${key}-value`).textContent = formatted;
  }

  function render() {
    $('enabled').checked = state.settings.enabled;
    renderFontOptions();
    renderThemeOptions();
    renderRange('font-size', 'fontSize', '%');
    renderRange('line-height', 'lineHeight', '×');
    $('site-name').textContent = state.siteKey || (state.tab && state.tab.url ? 'Current site' : 'Open a web page');
    $('reader').textContent = state.readerOpen ? 'Close reader' : 'Reader mode';
    $('ruler').textContent = state.rulerEnabled ? 'Hide ruler' : 'Reading ruler';
    $('speak').textContent = state.speechActive ? 'Restart speech' : 'Read aloud';
  }

  async function refreshFromTab(announce) {
    const response = await sendToTab({ type: 'UF_GET_STATE' });
    if (response && response.ok) {
      state.settings = shared.normalizeSettings(response.settings);
      state.siteKey = response.siteKey || shared.getSiteKey(pageUrl());
      state.hasSiteOverride = Boolean(response.hasSiteOverride);
      state.customFonts = response.customFonts || state.customFonts;
      state.readerOpen = Boolean(response.readerOpen);
      state.rulerEnabled = Boolean(response.rulerEnabled);
      state.speechActive = Boolean(response.speechActive);
    } else {
      state.settings = shared.resolveSettings(state.globalSettings, state.siteSettings, pageUrl());
      state.siteKey = shared.getSiteKey(pageUrl());
      state.hasSiteOverride = Object.prototype.hasOwnProperty.call(state.siteSettings, state.siteKey);
    }
    render();
    if (announce !== false) {
      if (response && response.ok) setStatus('Ready · changes apply instantly');
      else if (state.tab && /^https?:/i.test(state.tab.url || '')) setStatus('Reload this page to enable on-page controls. Preferences are still saved.');
      else setStatus('Open a normal web page to use the reading tools.');
    }
  }

  async function savePatch(patch) {
    let values;
    if (state.hasSiteOverride && state.siteKey) {
      const effective = shared.resolveSettings(state.globalSettings, state.siteSettings, pageUrl());
      const siteSettings = {
        ...state.siteSettings,
        [state.siteKey]: shared.normalizeSettings({ ...effective, ...patch })
      };
      state.siteSettings = siteSettings;
      values = { siteSettings };
    } else {
      const settings = shared.normalizeSettings({ ...state.globalSettings, ...patch });
      state.globalSettings = settings;
      values = { settings };
    }
    state.settings = shared.resolveSettings(state.globalSettings, state.siteSettings, pageUrl());
    render();
    try {
      await storageSet(values);
    } catch (error) {
      setStatus(`Could not save: ${error.message}`);
      return;
    }
    await refreshFromTab(false);
    setStatus(state.hasSiteOverride ? 'Saved for this site' : 'Saved globally');
  }

  async function sendCommand(command) {
    const response = await sendToTab({ type: 'UF_COMMAND', command });
    if (!response) {
      setStatus('Reload this page to use the on-page reading tools.');
      return;
    }
    await refreshFromTab(false);
    const messages = {
      'toggle-reader': state.readerOpen ? 'Reader mode opened' : 'Reader mode closed',
      'toggle-ruler': state.rulerEnabled ? 'Reading ruler on' : 'Reading ruler off',
      'read-selection': 'Reading started · select text first for a shorter clip',
      'stop-speech': 'Speech stopped'
    };
    setStatus(messages[command] || 'Done');
  }

  $('enabled').addEventListener('change', (event) => savePatch({ enabled: event.target.checked }));
  $('font-mode').addEventListener('change', (event) => savePatch({ fontMode: event.target.value }));
  $('theme').addEventListener('change', (event) => savePatch({ theme: event.target.value }));
  $('page-theme').addEventListener('change', (event) => savePatch({ pageThemeEnabled: event.target.checked }));
  $('font-size').addEventListener('input', (event) => savePatch({ fontSize: Number(event.target.value) }));
  $('line-height').addEventListener('input', (event) => savePatch({ lineHeight: Number(event.target.value) }));
  $('reader').addEventListener('click', () => sendCommand('toggle-reader'));
  $('ruler').addEventListener('click', () => sendCommand('toggle-ruler'));
  $('speak').addEventListener('click', () => sendCommand('read-selection'));
  $('stop').addEventListener('click', () => sendCommand('stop-speech'));
  $('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('site-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());

  async function init() {
    try {
      const [items, tab] = await Promise.all([
        storageGet({ settings: shared.DEFAULT_SETTINGS, siteSettings: {}, customFonts: [] }),
        getActiveTab()
      ]);
      state.tab = tab;
      state.globalSettings = shared.normalizeSettings(items.settings);
      state.siteSettings = items.siteSettings && typeof items.siteSettings === 'object' ? items.siteSettings : {};
      state.customFonts = shared.normalizeCustomFonts(items.customFonts);
      state.settings = shared.resolveSettings(state.globalSettings, state.siteSettings, pageUrl());
      render();
      await refreshFromTab();
    } catch (error) {
      setStatus(`Could not load settings: ${error.message}`);
    }
  }

  init();
})();
