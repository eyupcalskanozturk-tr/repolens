/**
 * Hızlı statik kontroller (bağımlılıksız):
 *  - tüm JS dosyaları sözdizimi açısından geçerli
 *  - manifest ve dil dosyaları geçerli JSON, manifest'teki dosyalar mevcut
 *  - en/tr dil anahtarları birebir aynı, koddaki her anahtar tanımlı
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const walk = (dir) =>
  fs
    .readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));

// 1) JS sözdizimi
for (const f of [...walk('src'), ...walk('scripts'), ...walk('tests')].filter((f) => /\.m?js$/.test(f))) {
  try {
    execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' });
  } catch (e) {
    problems.push(`Sözdizimi: ${f}\n${e.stderr}`);
  }
}

// 2) Manifest
const manifest = JSON.parse(read('manifest.json'));
const pkgVersion = JSON.parse(read('package.json')).version;
if (pkgVersion !== manifest.version) problems.push(`Sürüm: package.json ${pkgVersion}, manifest ${manifest.version}`);
const referenced = [
  ...Object.values(manifest.icons),
  manifest.background.service_worker,
  manifest.action.default_popup,
  manifest.options_ui.page,
  ...manifest.content_scripts.flatMap((c) => [...(c.js || []), ...(c.css || [])]),
];
for (const f of referenced)
  if (!fs.existsSync(path.join(root, f))) problems.push(`Manifest'te olup bulunmayan dosya: ${f}`);

// 3) i18n
const en = JSON.parse(read('_locales/en/messages.json'));
const tr = JSON.parse(read('_locales/tr/messages.json'));
for (const k of Object.keys(en)) if (!tr[k]) problems.push(`tr eksik: ${k}`);
for (const k of Object.keys(tr)) if (!en[k]) problems.push(`en eksik: ${k}`);

const source = [
  ...walk('src')
    .filter((f) => /\.(js|html)$/.test(f))
    .map(read),
  read('manifest.json'),
].join('\n');
const used = new Set([
  ...[...source.matchAll(/\bt\('([A-Za-z]\w*)'/g)].map((m) => m[1]),
  ...[...source.matchAll(/data-i18n="(\w+)"/g)].map((m) => m[1]),
  ...[...source.matchAll(/__MSG_(\w+)__/g)].map((m) => m[1]),
  ...['badges', 'tree', 'vscode', 'gold'].flatMap((k) => [`feat_${k}`, `feat_${k}_desc`]),
]);
for (const k of used) if (!en[k]) problems.push(`Tanımsız dil anahtarı: ${k}`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`✔ check: ${referenced.length} manifest dosyası, ${used.size} dil anahtarı, sözdizimi temiz`);
