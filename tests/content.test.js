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

async function loadExtension({ html, data = {} } = {}) {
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
