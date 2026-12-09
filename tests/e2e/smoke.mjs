/**
 * Uçtan uca duman testi: eklentiyi gerçek Chromium'a yükler, canlı github.com üzerinde 4 özelliği doğrular.
 *   npm run test:e2e            (headless)
 *   HEADED=1 npm run test:e2e   (pencereyi göster)
 * Not: Token'sız GitHub API limiti saatte 60 istektir; bu test ~4 istek kullanır.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shots = path.join(root, '.scratch', 'shots');
fs.mkdirSync(shots, { recursive: true });

const REPO = process.env.REPO || 'sindresorhus/got';
const USER = REPO.split('/')[0];

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'repolens-e2e-'));
const context = await chromium.launchPersistentContext(userData, {
  channel: 'chromium',
  headless: !process.env.HEADED,
  viewport: { width: 1440, height: 900 },
  locale: 'tr-TR',
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--lang=tr'],
});

const errors = [];
try {
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = sw.url().split('/')[2];
  check('Service worker yüklendi', !!extId, extId);

  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && /RepoLens|rl-/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));

  // ① + ② + ③ repo ana sayfası
  await page.goto(`https://github.com/${REPO}`, { waitUntil: 'domcontentloaded' });
  // GitHub "About" bölümünü dar ve geniş düzen için iki kez çizer; biri gizlidir → "attached" bekle.
  const badges = await page.waitForSelector('.rl-badges .rl-badge', { state: 'attached', timeout: 20000 }).catch(() => null);
  const badgeTexts = await page.$$eval('.rl-badges', (boxes) => {
    const box = boxes.find((b) => b.getClientRects().length) || boxes[0];
    return box ? [...box.querySelectorAll('.rl-badge')].map((x) => x.textContent.trim()) : [];
  });
  check('① Rozetler eklendi', !!badges && badgeTexts.length >= 5, badgeTexts.slice(0, 6).join(' | '));
  const visibleBadges = await page.$$eval('.rl-badges', (n) => n.filter((x) => x.getClientRects().length).length);
  check('① Rozetler görünür', visibleBadges >= 1, `${visibleBadges} görünür kutu`);

  const tree = await page.waitForSelector('#rl-tree .rl-tree__group .rl-row', { timeout: 20000 }).catch(() => null);
  const status = await page.textContent('#rl-tree .rl-tree__status').catch(() => '');
  check('② Dosya ağacı yüklendi', !!tree, status);
  const bodyMargin = await page.evaluate(() => getComputedStyle(document.body).marginLeft);
  check('② Sayfa içeriği panel kadar sağa kaydı', parseInt(bodyMargin, 10) >= 200, bodyMargin);

  const vsHref = await page.getAttribute('#rl-vscode .rl-vscode__main', 'href');
  check('③ VS Code butonu', vsHref === `https://vscode.dev/github/${REPO}`, vsHref);
  await page.screenshot({ path: path.join(shots, '1-repo-home.png') });

  // ② klasör aç + dosyaya tıkla (SPA geçişi)
  const dir = await page.$('#rl-tree details.rl-dir > summary');
  if (dir) {
    await dir.click();
    await page.waitForTimeout(300);
  }
  const file = await page.$('#rl-tree a.rl-file');
  const filePath = await file.getAttribute('data-path');
  await file.click();
  await page.waitForURL(/\/blob\//, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const current = await page.$eval('#rl-tree [aria-current="page"]', (n) => n.dataset.path).catch(() => null);
  check('② Dosyaya git + vurgu', current === filePath, `${filePath} → ${page.url().replace('https://github.com', '')}`);
  const vsHref2 = await page.getAttribute('#rl-vscode .rl-vscode__main', 'href');
  check('③ Buton açık dosyayı izliyor', vsHref2?.includes(`/blob/`) && vsHref2.endsWith(filePath), vsHref2);
  const badgesGone = await page.$$eval('.rl-badges', (n) => n.length);
  check('① Rozetler sadece ana sayfada', badgesGone === 0, `${badgesGone} kalan`);
  await page.screenshot({ path: path.join(shots, '2-blob.png') });

  // ② arama
  await page.fill('#rl-tree .rl-tree__search', 'package');
  await page.waitForTimeout(300);
  const hits = await page.$$eval('#rl-tree .rl-result', (n) => n.map((x) => x.title));
  check('② Dosya arama', hits.length > 0 && /package/i.test(hits[0]), hits.slice(0, 3).join(', '));
  await page.screenshot({ path: path.join(shots, '3-search.png') });
  await page.fill('#rl-tree .rl-tree__search', '');

  // ③ menü
  await page.click('#rl-vscode .rl-vscode__caret');
  const menuItems = await page.$$eval('#rl-vscode .rl-vscode__item', (n) => n.map((x) => x.href));
  check('③ Menü: vscode.dev / github.dev / klon', menuItems.length === 3 && menuItems[2].startsWith('vscode://'), menuItems.map((h) => h.split('/')[2] || h.slice(0, 20)).join(', '));
  await page.screenshot({ path: path.join(shots, '4-vscode-menu.png') });
  await page.keyboard.press('Escape');

  // Paneli gizle / göster
  await page.click('#rl-tree .rl-tree__iconbtn[aria-label]:last-of-type');
  const hidden = await page.$eval('#rl-tree', (n) => n.hidden);
  const toggleVisible = await page.$eval('.rl-tree-toggle', (n) => !n.hidden);
  check('② Panel gizlenebiliyor', hidden && toggleVisible);
  await page.click('.rl-tree-toggle');
  check('② Panel geri açılıyor', !(await page.$eval('#rl-tree', (n) => n.hidden)));

  // ④ profil
  await page.goto(`https://github.com/${USER}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ContributionCalendar-day[data-level="4"], .ContributionCalendar-day[data-level="3"]', { timeout: 20000 });
  const colors = await page.evaluate(() =>
    [1, 2, 3, 4].map((l) => {
      const d = document.querySelector(`.ContributionCalendar-day[data-level="${l}"]`);
      return d ? getComputedStyle(d).backgroundColor : null;
    }),
  );
  const gold = colors.filter(Boolean).every((c) => {
    const [r, g, b] = c.match(/\d+/g).map(Number);
    return r > g && g > b; // altın tonları: R > G > B (yeşilde G baskındır)
  });
  check('④ Katkı grafiği altın', gold, colors.join(' '));
  const cal = await page.$('.ContributionCalendar, .js-calendar-graph');
  await (cal || page).screenshot({ path: path.join(shots, '5-gold-graph.png') });
  const treeOnProfile = await page.$('#rl-tree');
  check('② Profil sayfasında panel yok', !treeOnProfile);

  // Popup
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/src/popup/popup.html`);
  await popup.waitForSelector('#features li');
  await popup.waitForFunction(() => document.getElementById('rate-text').textContent !== '—', null, { timeout: 10000 }).catch(() => {});
  const feats = await popup.$$eval('#features li', (n) => n.length);
  const rate = await popup.textContent('#rate-text');
  check('Popup: 4 özellik anahtarı + API limiti', feats === 4 && /\d/.test(rate), rate);
  await popup.setViewportSize({ width: 360, height: 640 });
  await popup.screenshot({ path: path.join(shots, '6-popup.png'), fullPage: true });

  // Ayardan altın temayı kapat → anında yeşile dönmeli
  await popup.click('label[for="feat-gold"]');
  await page.bringToFront();
  await page.waitForTimeout(500);
  const offClass = await page.evaluate(() => document.documentElement.classList.contains('rl-gold-off'));
  check('Ayar değişikliği canlı uygulanıyor', offClass);
  await popup.click('label[for="feat-gold"]');

  check('Konsol hatası yok', errors.length === 0, errors.slice(0, 3).join(' / '));
} catch (err) {
  check('Beklenmeyen hata', false, String(err?.stack || err));
} finally {
  await context.close();
  fs.rmSync(userData, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} kontrol geçti. Ekran görüntüleri: ${shots}`);
process.exit(failed ? 1 : 0);
