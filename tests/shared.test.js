'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const shared = require('../extension/shared.js');

test('language hints and Unicode hints select native font styles', () => {
  assert.equal(shared.detectFontForText('اردو متن', 'ur-PK', 'auto'), 'nastaliq');
  assert.equal(shared.detectFontForText('نص عربي', 'ar', 'auto'), 'naskh');
  assert.equal(shared.detectFontForText('متن فارسی', 'fa-IR', 'auto'), 'vazirmatn');
  assert.equal(shared.detectFontForText('ٹیسٹ', '', 'auto'), 'nastaliq');
  assert.equal(shared.detectFontForText('فارسی', '', 'auto'), 'vazirmatn');
  assert.equal(shared.detectFontForText('English only', 'ur', 'auto'), null);
  assert.equal(shared.detectFontForText('عربي', 'ar', 'naskh'), 'naskh');
});

test('font catalog includes Urdu-compatible families and local WOFF2 assets', () => {
  const additionalFonts = ['amiri', 'scheherazade', 'lateef', 'noto-sans-arabic', 'noto-kufi-arabic'];
  assert.equal(shared.FONT_DEFINITIONS.length, 8);
  for (const font of shared.FONT_DEFINITIONS) {
    assert.ok(fs.existsSync(path.join(__dirname, '../extension/assets/fonts', font.file)), font.file);
    assert.match(font.family, /^UF /);
  }
  for (const id of additionalFonts) {
    assert.ok(shared.getFontDefinition(id), id);
    assert.equal(shared.detectFontForText('اردو متن', '', id), id);
  }
});

test('settings normalization clamps values and preserves explicit false', () => {
  const settings = shared.normalizeSettings({
    enabled: false,
    fontSize: 999,
    lineHeight: 0,
    letterSpacing: -4,
    theme: 'not-a-theme',
    speechRate: 9
  });
  assert.equal(settings.enabled, false);
  assert.equal(settings.fontSize, 250);
  assert.equal(settings.lineHeight, 1.1);
  assert.equal(settings.letterSpacing, 0);
  assert.equal(settings.theme, 'system');
  assert.equal(settings.speechRate, 2);
});

test('reading themes support system, soft palettes, and legacy settings', () => {
  assert.equal(shared.DEFAULT_SETTINGS.theme, 'system');
  assert.equal(shared.normalizeSettings({ theme: 'default' }).theme, 'system');
  assert.equal(shared.normalizeSettings({ theme: 'system' }).theme, 'system');
  assert.equal(shared.resolveTheme('system', false), 'light');
  assert.equal(shared.resolveTheme('system', true), 'dark');
  assert.equal(shared.resolveTheme('sepia', true), 'sepia');
  assert.equal(shared.themeDefinition('dark').background, '#202625');
  assert.equal(shared.themeDefinition('light').text, '#29332f');
  assert.ok(shared.THEME_OPTIONS.some(([value]) => value === 'system'));
});

test('site overrides include false values and ignore the www prefix', () => {
  const settings = shared.resolveSettings(
    { enabled: true, fontMode: 'naskh', fontSize: 110 },
    { 'example.com': { enabled: false, fontSize: 140 } },
    'https://www.example.com/article'
  );
  assert.equal(settings.enabled, false);
  assert.equal(settings.fontMode, 'naskh');
  assert.equal(settings.fontSize, 140);
  assert.equal(shared.getSiteKey('https://www.example.com/path'), 'example.com');
});

test('custom fonts accept local font data but reject remote or oversized sources', () => {
  const font = {
    id: 'custom-test-font',
    name: 'Test font',
    dataUrl: 'data:font/woff2;base64,AA==',
    mimeType: 'font/woff2',
    size: 2
  };
  assert.equal(shared.normalizeCustomFonts([font]).length, 1);
  assert.equal(shared.normalizeCustomFonts([{ ...font, dataUrl: 'https://example.com/font.woff2' }]).length, 0);
  assert.equal(shared.normalizeCustomFonts([{ ...font, size: 4 * 1024 * 1024 }]).length, 0);
  assert.match(shared.fontFamilyFor(font.id, [font]), /UF Custom custom-test-font/);
});

test('speech chunks stay bounded and restricted pages are identified', () => {
  const chunks = shared.chunkText('ایک دو تین چار پانچ۔ چھ سات آٹھ نو دس۔ '.repeat(2), 40);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 41));
  assert.equal(shared.isRestrictedUrl('chrome://extensions/'), true);
  assert.equal(shared.isRestrictedUrl('https://example.com/'), false);
});
