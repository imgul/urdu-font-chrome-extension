import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageDirectory = resolve(root, 'dist/urdu-font-reader');
const manifest = JSON.parse(readFileSync(resolve(root, 'extension/manifest.json'), 'utf8'));
const archive = resolve(root, `dist/urdu-font-reader-${manifest.version}.zip`);

if (!existsSync(resolve(packageDirectory, 'manifest.json'))) {
  throw new Error('Run npm run package before creating the store archive.');
}

rmSync(archive, { force: true });
execFileSync('zip', ['-q', '-r', archive, '.'], { cwd: packageDirectory, stdio: 'inherit' });
const entries = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' })
  .split('\n').map((entry) => entry.trim()).filter(Boolean);
const required = ['manifest.json', 'background.js', 'content.js', 'shared.js', 'popup.html', 'options.html'];
for (const entry of required) {
  if (!entries.includes(entry)) throw new Error(`Store archive is missing ${entry}`);
}
if (entries.some((entry) => entry.startsWith('/') || entry.includes('../'))) {
  throw new Error('Store archive contains an unsafe path.');
}
const forbidden = entries.find((entry) => /(^|\/)(node_modules|\.git|tests|dist)(\/|$)/.test(entry));
if (forbidden) throw new Error(`Store archive contains a development directory: ${forbidden}`);

console.log(`Chrome Web Store package created: ${archive}`);
console.log(`Archive size: ${statSync(archive).size} bytes; manifest.json is at the ZIP root.`);
