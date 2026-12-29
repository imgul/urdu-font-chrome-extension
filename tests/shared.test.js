'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
  assert.equal(settings.theme, 'light');
  assert.equal(settings.pageThemeEnabled, false);
  assert.equal(settings.speechRate, 2);
});

test('reading themes support system, soft palettes, and legacy settings', () => {
  assert.equal(shared.normalizeSettings({ theme: 'default' }).theme, 'light');
  assert.equal(shared.normalizeSettings({ theme: 'system' }).theme, 'system');
  assert.equal(shared.resolveTheme('system', false), 'light');
  assert.equal(shared.resolveTheme('system', true), 'dark');
  assert.equal(shared.resolveTheme('sepia', true), 'sepia');
  assert.equal(shared.themeDefinition('dark').background, '#202625');
  assert.equal(shared.themeDefinition('light').text, '#29332f');
  assert.equal(shared.normalizeSettings({ pageThemeEnabled: true }).pageThemeEnabled, true);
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
