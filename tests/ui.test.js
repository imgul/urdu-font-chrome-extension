'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const shared = require('../extension/shared.js');

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const sharedSource = fs.readFileSync(require.resolve('../extension/shared.js'), 'utf8');

function storageChrome(data) {
  return {
    runtime: { lastError: null, openOptionsPage() {} },
    storage: {
      local: {
        get(defaults, callback) { callback({ ...defaults, ...data }); },
        set(values, callback) { Object.assign(data, values); callback(); }
      }
    }
  };
}

test('popup loads preferences, saves a range change, and sends reader commands', async () => {
  const data = {
    settings: shared.normalizeSettings(shared.DEFAULT_SETTINGS),
    siteSettings: {},
    customFonts: []
  };
  const messages = [];
  const dom = new JSDOM(fs.readFileSync(require.resolve('../extension/popup.html'), 'utf8'), {
    url: 'https://extension.test/popup.html', runScripts: 'outside-only'
  });
  const { window } = dom;
  window.chrome = {
    ...storageChrome(data),
    tabs: {
      query(_query, callback) { callback([{ id: 7, url: 'https://example.com/' }]); },
      sendMessage(_id, message, callback) {
        messages.push(message);
        if (message.type === 'UF_GET_STATE') {
          callback({
            ok: true,
            settings: data.settings,
            siteKey: 'example.com',
            hasSiteOverride: false,
            customFonts: [],
            readerOpen: false,
            rulerEnabled: false,
            speechActive: false
          });
        } else callback({ ok: true });
      }
    }
  };
  window.eval(sharedSource);
  window.eval(fs.readFileSync(require.resolve('../extension/popup.js'), 'utf8'));
  await delay(60);
  assert.equal(window.document.getElementById('font-size').value, '110');
  const range = window.document.getElementById('font-size');
  range.value = '125';
  range.dispatchEvent(new window.Event('input', { bubbles: true }));
  await delay(60);
  assert.equal(data.settings.fontSize, 125);
  const theme = window.document.getElementById('theme');
  theme.value = 'dark';
  theme.dispatchEvent(new window.Event('change', { bubbles: true }));
  await delay(60);
  assert.equal(data.settings.theme, 'dark');
  const pageTheme = window.document.getElementById('page-theme');
  pageTheme.checked = true;
  pageTheme.dispatchEvent(new window.Event('change', { bubbles: true }));
  await delay(60);
  assert.equal(data.settings.pageThemeEnabled, true);
  window.document.getElementById('reader').click();
  await delay(60);
  assert.ok(messages.some((message) => message.type === 'UF_COMMAND' && message.command === 'toggle-reader'));
  window.close();
});

test('options page validates, stores, and applies a local custom font', async () => {
  const data = { settings: {}, siteSettings: {}, customFonts: [] };
  const dom = new JSDOM(fs.readFileSync(require.resolve('../extension/options.html'), 'utf8'), {
    url: 'https://extension.test/options.html', runScripts: 'outside-only'
  });
  const { window } = dom;
  window.chrome = storageChrome(data);
  window.eval(sharedSource);
  window.eval(fs.readFileSync(require.resolve('../extension/options.js'), 'utf8'));
  await delay(60);
  const bytes = fs.readFileSync(require.resolve('../extension/assets/fonts/vazirmatn-arabic-400-normal.woff2'));
  const file = new window.File([bytes], 'test-font.woff2', { type: 'font/woff2' });
  const input = window.document.getElementById('font-file');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  window.document.getElementById('font-name').value = 'Test Persian';
  window.document.getElementById('font-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await delay(100);
  assert.equal(data.customFonts.length, 1);
  assert.equal(data.customFonts[0].name, 'Test Persian');
  assert.match(data.customFonts[0].dataUrl, /^data:font\/woff2;base64,/);
  const useButton = Array.from(window.document.querySelectorAll('#custom-font-list button'))
    .find((button) => button.textContent === 'Use font');
  useButton.click();
  await delay(60);
  assert.equal(data.settings.fontMode, data.customFonts[0].id);

  const globalTheme = window.document.getElementById('global-theme');
  globalTheme.value = 'system';
  globalTheme.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(window.document.getElementById('theme-preview').dataset.theme, 'system');
  window.document.getElementById('global-page-theme').checked = true;
  window.document.getElementById('global-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await delay(60);
  assert.equal(data.settings.theme, 'system');
  assert.equal(data.settings.pageThemeEnabled, true);

  window.document.getElementById('site-key').value = 'example.com';
  window.document.getElementById('site-theme').value = 'sepia';
  window.document.getElementById('site-page-theme').checked = true;
  window.document.getElementById('site-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await delay(60);
  assert.equal(data.siteSettings['example.com'].theme, 'sepia');
  assert.equal(data.siteSettings['example.com'].pageThemeEnabled, true);
  window.close();
});
