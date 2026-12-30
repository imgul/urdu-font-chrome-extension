import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'extension/assets/fonts');
mkdirSync(output, { recursive: true });

const packages = [
  ['@fontsource/noto-nastaliq-urdu', 'noto-nastaliq-urdu'],
  ['@fontsource/noto-naskh-arabic', 'noto-naskh-arabic'],
  ['@fontsource/amiri', 'amiri'],
  ['@fontsource/scheherazade-new', 'scheherazade-new'],
  ['@fontsource/lateef', 'lateef'],
  ['@fontsource/noto-sans-arabic', 'noto-sans-arabic'],
  ['@fontsource/noto-kufi-arabic', 'noto-kufi-arabic'],
  ['@fontsource/vazirmatn', 'vazirmatn']
];

for (const [packageName, prefix] of packages) {
  const packageRoot = resolve(root, 'node_modules', packageName);
  const font = `${prefix}-arabic-400-normal.woff2`;
  copyFileSync(resolve(packageRoot, 'files', font), resolve(output, font));
  copyFileSync(resolve(packageRoot, 'LICENSE'), resolve(output, `LICENSE-${prefix}.txt`));
  console.log(`Copied ${font} and its OFL license`);
}
