import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const extension = resolve(root, 'extension');
const manifest = JSON.parse(readFileSync(resolve(extension, 'manifest.json'), 'utf8'));
const failures = [];

function requireFile(relativePath) {
  const path = resolve(extension, relativePath);
  if (!existsSync(path) || statSync(path).size === 0) failures.push(`Missing or empty: ${relativePath}`);
}

if (manifest.manifest_version !== 3) failures.push('Manifest V3 is required');
if (typeof manifest.description !== 'string' || manifest.description.length > 132) {
  failures.push('Manifest description must be a string of at most 132 characters');
}
if (typeof manifest.name !== 'string' || manifest.name.length > 45) {
  failures.push('Manifest name must be a string of at most 45 characters');
}
for (const file of ['background.js', 'shared.js', 'content.js', 'content.css', 'popup.html', 'popup.js', 'options.html', 'options.js']) requireFile(file);
for (const script of manifest.content_scripts || []) {
  for (const file of [...(script.js || []), ...(script.css || [])]) requireFile(file);
}
for (const font of ['noto-nastaliq-urdu', 'noto-naskh-arabic', 'amiri', 'scheherazade-new', 'lateef', 'noto-sans-arabic', 'noto-kufi-arabic', 'vazirmatn']) {
  requireFile(`assets/fonts/${font}-arabic-400-normal.woff2`);
  requireFile(`assets/fonts/LICENSE-${font}.txt`);
}
for (const size of [16, 32, 48, 128]) requireFile(`assets/icons/icon${size}.png`);

const productionFiles = ['background.js', 'shared.js', 'content.js', 'popup.js', 'options.js'];
for (const file of productionFiles) {
  const source = readFileSync(resolve(extension, file), 'utf8');
  for (const pattern of [/\beval\s*\(/, /\bnew\s+Function\s*\(/, /\.innerHTML\s*=/, /\.outerHTML\s*=/]) {
    if (pattern.test(source)) failures.push(`${file} contains unsafe pattern ${pattern}`);
  }
}

for (const htmlFile of ['popup.html', 'options.html']) {
  const html = readFileSync(resolve(extension, htmlFile), 'utf8');
  for (const match of html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)) {
    if (/^https?:/i.test(match[1])) failures.push(`${htmlFile} references remote script ${match[1]}`);
    else requireFile(match[1]);
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Extension validation passed: Manifest V3, local assets, and no unsafe script patterns.`);
