'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const sharedSource = fs.readFileSync(require.resolve('../extension/shared.js'), 'utf8');
const contentSource = fs.readFileSync(require.resolve('../extension/content.js'), 'utf8');
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function chromeMock(data) {
  const messageListeners = [];
  const changeListeners = [];
  return {
    messageListeners,
    changeListeners,
    data,
    api: {
      runtime: {
        id: 'test-extension',
        lastError: null,
        getURL: (path) => `chrome-extension://test/${path}`,
        openOptionsPage() {},
        onMessage: { addListener: (listener) => messageListeners.push(listener) }
      },
      storage: {
        local: {
          get(defaults, callback) { callback({ ...defaults, ...data }); },
          set(values, callback) { Object.assign(data, values); callback(); }
        },
        onChanged: { addListener: (listener) => changeListeners.push(listener) }
      }
    }
  };
}

async function loadExtension({ html, data = {}, matchMedia } = {}) {
  const dom = new JSDOM(html || `<!doctype html><html lang="ur"><head></head><body><article>
    <p id="urdu" lang="ur">اردو متن</p>
    <p id="english">Hello world</p>
    <div id="editor" contenteditable="true">اردو</div>
    <pre><span id="code-text">اردو</span></pre>
    <button><span id="button-text">اردو</span></button>
  </article></body></html>`, {
    url: 'https://example.com/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const mock = chromeMock(data);
  dom.window.chrome = mock.api;
  if (matchMedia) dom.window.matchMedia = matchMedia;
  dom.window.eval(sharedSource);
  dom.window.eval(contentSource);
  await delay(80);
  return { dom, window: dom.window, mock };
}

test('content script detects native scripts, protects editors, and handles dynamic messages', async () => {
  const { window } = await loadExtension();
  const document = window.document;
  assert.equal(document.querySelector('#urdu').getAttribute('data-uf-font'), 'nastaliq');
  assert.equal(document.querySelector('#english').hasAttribute('data-uf-font'), false);
  assert.equal(document.querySelector('#editor').hasAttribute('data-uf-font'), false);
  assert.equal(document.querySelector('#code-text').hasAttribute('data-uf-font'), false);
  assert.equal(document.querySelector('#button-text').hasAttribute('data-uf-font'), false);
  assert.ok(document.querySelector('[data-uf-host]'));

  const persian = document.createElement('p');
  persian.id = 'persian';
  persian.lang = 'fa';
  persian.textContent = 'متن فارسی';
  document.querySelector('article').append(persian);
  await delay(240);
  assert.equal(persian.getAttribute('data-uf-font'), 'vazirmatn');

  const shadowHost = document.createElement('div');
  const openShadow = shadowHost.attachShadow({ mode: 'open' });
  const shadowMessage = document.createElement('p');
  shadowMessage.lang = 'ur';
  shadowMessage.textContent = 'اردو';
  openShadow.append(shadowMessage);
  document.body.append(shadowHost);
  await delay(240);
  assert.equal(shadowMessage.getAttribute('data-uf-font'), 'nastaliq');
  assert.ok(openShadow.querySelector('style[data-uf-shadow-style]'));

  window.UFContent.toggleReader();
  const shadow = document.querySelector('[data-uf-host]').shadowRoot;
  assert.equal(shadow.querySelector('.uf-reader').hidden, false);
  assert.ok(shadow.querySelectorAll('.uf-reader-block').length >= 2);
  assert.equal(document.querySelector('#editor').hasAttribute('data-uf-font'), false);
  window.close();
});

test('a per-site disabled override prevents font marks', async () => {
  const { window } = await loadExtension({
    data: { siteSettings: { 'example.com': { enabled: false } } }
  });
  assert.equal(window.document.querySelectorAll('[data-uf-font]').length, 0);
  assert.ok(window.document.querySelector('[data-uf-host]'));
  window.close();
});

test('reader mode honors a manually selected font', async () => {
  const { window } = await loadExtension({ data: { settings: { fontMode: 'vazirmatn' } } });
  window.UFContent.toggleReader();
  const shadow = window.document.querySelector('[data-uf-host]').shadowRoot;
  const urduBlock = Array.from(shadow.querySelectorAll('.uf-reader-block'))
    .find((block) => block.textContent.includes('اردو'));
  assert.ok(urduBlock);
  assert.match(urduBlock.style.fontFamily, /UF Vazirmatn/);
  window.close();
});

test('editing a partial site override preserves the effective global font choices', async () => {
  const { window, mock } = await loadExtension({
    data: {
      settings: { fontMode: 'naskh', fontSize: 120 },
      siteSettings: { 'example.com': { enabled: false } }
    }
  });
  const range = window.document.querySelector('[data-uf-host]').shadowRoot.querySelector('input[aria-label="Text size"]');
  range.value = '135';
  range.dispatchEvent(new window.Event('input', { bubbles: true }));
  await delay(40);
  assert.equal(mock.data.siteSettings['example.com'].enabled, false);
  assert.equal(mock.data.siteSettings['example.com'].fontMode, 'naskh');
  assert.equal(mock.data.siteSettings['example.com'].fontSize, 135);
  window.close();
});

test('read aloud leaves voice selection to Chrome and preserves speed and stop controls', async () => {
  const { window } = await loadExtension({ data: { settings: { speechRate: 1.5 } } });
  const spoken = [];
  let cancellations = 0;
  class Utterance {
    constructor(text) { this.text = text; }
  }
  window.SpeechSynthesisUtterance = Utterance;
  window.speechSynthesis = {
    cancel() { cancellations += 1; },
    speak(utterance) { spoken.push(utterance); }
  };

  window.UFContent.readAloud();
  assert.equal(spoken.length, 1);
  assert.match(spoken[0].text, /اردو متن/);
  assert.equal(spoken[0].rate, 1.5);
  assert.equal(Object.hasOwn(spoken[0], 'lang'), false);
  assert.equal(Object.hasOwn(spoken[0], 'voice'), false);

  window.UFContent.stopSpeech();
  assert.equal(cancellations, 2);
  assert.equal(window.document.querySelector('[data-uf-host]').shadowRoot.querySelector('.uf-status').textContent, 'Speech stopped');
  window.close();
});

test('reader and page themes follow System and use soft palettes', async () => {
  let systemChanged;
  const query = {
    matches: true,
    addEventListener(_type, callback) { systemChanged = callback; }
  };
  const { window } = await loadExtension({
    matchMedia: () => query
  });
  window.UFContent.toggleReader();
  const shadow = window.document.querySelector('[data-uf-host]').shadowRoot;
  const reader = shadow.querySelector('.uf-reader');
  assert.equal(reader.dataset.theme, 'dark');
  assert.equal(reader.dataset.themePreference, 'system');
  assert.equal(window.document.documentElement.getAttribute('data-uf-page-theme'), 'dark');
  assert.match(shadow.querySelector('style').textContent, /#202625/);
  assert.match(shadow.querySelector('style').textContent, /#f7f4ed/);

  query.matches = false;
  systemChanged();
  assert.equal(reader.dataset.theme, 'light');
  assert.equal(window.document.documentElement.getAttribute('data-uf-page-theme'), 'light');
  window.close();
});

test('overlay panel exposes theme and keyboard states and Reader has labelled controls', async () => {
  const { window } = await loadExtension({ data: { settings: { theme: 'light' } } });
  const document = window.document;
  const shadow = document.querySelector('[data-uf-host]').shadowRoot;
  const launcher = shadow.querySelector('.uf-launcher');
  const panel = shadow.querySelector('.uf-panel');
  launcher.click();
  assert.equal(panel.hidden, false);
  assert.equal(panel.dataset.theme, 'light');
  assert.equal(launcher.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.querySelector('.uf-icon-button').getAttribute('aria-label'), 'Close reading controls');
  assert.ok(panel.querySelector('.uf-panel-brand'));

  const theme = panel.querySelector('select[aria-label="Reading theme"]');
  theme.value = 'dark';
  theme.dispatchEvent(new window.Event('change', { bubbles: true }));
  await delay(60);
  assert.equal(panel.dataset.theme, 'dark');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(panel.hidden, true);
  assert.equal(launcher.getAttribute('aria-expanded'), 'false');

  window.UFContent.toggleReader();
  const reader = shadow.querySelector('.uf-reader');
  assert.equal(reader.hidden, false);
  assert.equal(reader.getAttribute('aria-labelledby'), 'uf-reader-title');
  assert.ok(reader.querySelector('.uf-reader-control-group'));
  assert.equal(reader.querySelector('.uf-reader-content').tabIndex, 0);
  window.close();
});

test('manual light theme overrides dark shadow text and restores it safely', async () => {
  const { window } = await loadExtension({
    html: '<!doctype html><html><body style="background-color: rgb(20, 20, 20)"><article><div id="site-shadow-host"></div></article></body></html>',
    data: { settings: { theme: 'light' } }
  });
  const document = window.document;
  const host = document.getElementById('site-shadow-host');
  const shadow = host.attachShadow({ mode: 'open' });
  const paragraph = document.createElement('p');
  paragraph.style.color = 'rgb(255, 255, 255)';
  paragraph.style.backgroundColor = 'rgb(20, 20, 20)';
  paragraph.textContent = 'Dark page text should become readable in Soft light.';
  const control = document.createElement('button');
  control.style.color = 'rgb(1, 2, 3)';
  control.textContent = 'Keep this control';
  shadow.append(paragraph, control);
  window.UFContent.applySettings();
  await delay(180);

  assert.equal(paragraph.getAttribute('data-uf-page-text'), 'true');
  assert.equal(paragraph.style.getPropertyPriority('color'), 'important');
  assert.notEqual(paragraph.style.color, 'rgb(255, 255, 255)');
  assert.notEqual(paragraph.style.backgroundColor, 'rgb(20, 20, 20)');
  assert.equal(control.hasAttribute('data-uf-page-text'), false);
  assert.equal(control.style.color, 'rgb(1, 2, 3)');

  const toggle = document.querySelector('[data-uf-host]').shadowRoot.querySelector('input[aria-label="Enable reading enhancements"]');
  toggle.checked = false;
  toggle.dispatchEvent(new window.Event('change', { bubbles: true }));
  await delay(60);
  assert.equal(paragraph.style.color, 'rgb(255, 255, 255)');
  assert.equal(paragraph.style.backgroundColor, 'rgb(20, 20, 20)');
  assert.equal(paragraph.hasAttribute('data-uf-page-text'), false);
  window.close();
});

test('page theme preserves UI regions and background images and restores styles', async () => {
  const html = `<!doctype html><html><body style="background-color: rgb(30, 30, 30)"><nav id="sidebar" style="background-color: rgb(20, 21, 22); background-image: url('sidebar.png'); color: rgb(230, 230, 230)">Navigation</nav><div class="chat-sidebar" style="background-image: url('chat-sidebar.png')"><p>Sidebar text</p></div><article style="background-color: rgb(1, 2, 3); color: rgb(4, 5, 6)">
    <h1>A readable article</h1><p lang="ur" style="color: rgb(9, 9, 9); background-color: rgb(10, 10, 10)">اردو متن برائے مطالعہ</p>
    <p>English reading text with enough length for a reading surface.</p>
    <button>Keep this control unchanged</button><div id="editor-wrapper"><div contenteditable="true">Editor text stays unchanged</div></div>
  </article></body></html>`;
  const { window } = await loadExtension({ html, data: { settings: { theme: 'dark' } } });
  const document = window.document;
  const article = document.querySelector('article');
  const navigation = document.querySelector('nav');
  const paragraph = article.querySelector('p');
  assert.equal(document.documentElement.getAttribute('data-uf-page-theme'), 'dark');
  assert.equal(document.body.getAttribute('data-uf-page-backdrop'), 'true');
  assert.equal(document.body.style.getPropertyPriority('background-color'), 'important');
  assert.notEqual(document.body.style.getPropertyValue('background-color'), 'rgb(30, 30, 30)');
  assert.equal(document.body.hasAttribute('data-uf-page-surface'), false);
  assert.equal(navigation.hasAttribute('data-uf-page-surface'), false);
  assert.equal(navigation.style.getPropertyValue('background-color'), 'rgb(20, 21, 22)');
  assert.match(navigation.style.backgroundImage, /sidebar\.png/);
  assert.equal(navigation.style.color, 'rgb(230, 230, 230)');
  const sidebar = document.querySelector('.chat-sidebar');
  const nestedSidebarText = sidebar.querySelector('p');
  assert.equal(nestedSidebarText.hasAttribute('data-uf-page-surface'), false);
  assert.equal(nestedSidebarText.style.color, '');
  assert.match(sidebar.style.backgroundImage, /chat-sidebar\.png/);
  assert.equal(article.hasAttribute('data-uf-page-surface'), true);
  assert.equal(article.style.getPropertyPriority('background-color'), 'important');
  assert.notEqual(article.style.getPropertyValue('background-color'), 'rgb(1, 2, 3)');
  assert.equal(paragraph.hasAttribute('data-uf-page-surface'), true);
  assert.equal(paragraph.style.getPropertyPriority('color'), 'important');
  assert.notEqual(paragraph.style.color, 'rgb(9, 9, 9)');
  assert.equal(article.style.color, 'rgb(4, 5, 6)');
  assert.equal(article.querySelector('button').hasAttribute('data-uf-page-surface'), false);
  assert.equal(article.querySelector('[contenteditable]').hasAttribute('data-uf-page-surface'), false);
  const dynamicMessage = document.createElement('p');
  dynamicMessage.textContent = 'A newly rendered chat message should also be themed.';
  article.append(dynamicMessage);
  await delay(240);
  assert.equal(dynamicMessage.hasAttribute('data-uf-page-surface'), true);

  const toggle = document.querySelector('[data-uf-host]').shadowRoot.querySelector('input[aria-label="Enable reading enhancements"]');
  toggle.checked = false;
  toggle.dispatchEvent(new window.Event('change', { bubbles: true }));
  await delay(60);
  assert.equal(document.documentElement.hasAttribute('data-uf-page-theme'), false);
  assert.equal(document.body.hasAttribute('data-uf-page-backdrop'), false);
  assert.equal(document.body.style.getPropertyValue('background-color'), 'rgb(30, 30, 30)');
  assert.equal(navigation.style.getPropertyValue('background-color'), 'rgb(20, 21, 22)');
  assert.match(navigation.style.backgroundImage, /sidebar\.png/);
  assert.equal(article.hasAttribute('data-uf-page-surface'), false);
  assert.equal(article.style.getPropertyValue('background-color'), 'rgb(1, 2, 3)');
  assert.equal(article.style.getPropertyValue('color'), 'rgb(4, 5, 6)');
  assert.equal(paragraph.style.getPropertyValue('color'), 'rgb(9, 9, 9)');
  assert.equal(paragraph.style.getPropertyValue('background-color'), 'rgb(10, 10, 10)');
  window.close();
});
