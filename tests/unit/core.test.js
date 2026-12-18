'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../../src/shared/core.js');

test('parseRoute: repo, profil ve ayrılmış yollar', () => {
  assert.deepEqual(Core.parseRoute('/'), { kind: 'other' });
  assert.deepEqual(Core.parseRoute('/settings/profile'), { kind: 'other' });
  assert.deepEqual(Core.parseRoute('/orgs/acme/repositories'), { kind: 'other' });
  assert.deepEqual(Core.parseRoute('/torvalds'), { kind: 'profile', user: 'torvalds' });

  const home = Core.parseRoute('/torvalds/linux');
  assert.equal(home.kind, 'repo');
  assert.equal(home.section, 'home');
  assert.deepEqual(home.rest, []);

  const blob = Core.parseRoute('/a/b/blob/main/src/x%20y.js');
  assert.equal(blob.section, 'blob');
  assert.deepEqual(blob.rest, ['main', 'src', 'x y.js']);

  assert.equal(Core.parseRoute('/a/b/issues/12').section, 'issues');
  assert.equal(Core.parseRoute('/a/b.git').repo, 'b');
});

test('resolveRefPath: eğik çizgili dal adları', () => {
  assert.deepEqual(Core.resolveRefPath(['feature', 'x', 'src', 'a.js'], ['main', 'feature/x']), {
    ref: 'feature/x',
    path: 'src/a.js',
  });
  assert.deepEqual(Core.resolveRefPath(['main'], ['main']), { ref: 'main', path: '' });
  // Bilinmeyen ref → ilk parça ref kabul edilir
  assert.deepEqual(Core.resolveRefPath(['v1.0', 'README.md'], ['main']), { ref: 'v1.0', path: 'README.md' });
});

test('buildTree: klasörler önce, doğal sıralama, ara klasörler oluşturulur', () => {
  const root = Core.buildTree([
    { path: 'README.md', type: 'blob' },
    { path: 'src/file10.js', type: 'blob' },
    { path: 'src/file2.js', type: 'blob' },
    { path: 'src/components', type: 'tree', sha: 'abc' },
    { path: 'src/components/Card.jsx', type: 'blob' },
    { path: 'deep/a/b/c.txt', type: 'blob' }, // ara klasör kayıtları olmadan
    { path: 'vendor/lib', type: 'commit' },
  ]);
  assert.deepEqual(
    root.children.map((c) => c.name),
    ['deep', 'src', 'vendor', 'README.md'],
  );
  const src = root.children[1];
  assert.deepEqual(
    src.children.map((c) => c.name),
    ['components', 'file2.js', 'file10.js'],
  );
  assert.equal(src.children[0].sha, 'abc');
  assert.equal(root.children[0].children[0].children[0].children[0].path, 'deep/a/b/c.txt');
  assert.equal(root.children[2].children[0].type, 'commit');
  assert.deepEqual(Core.flattenFiles(root).sort(), [
    'README.md',
    'deep/a/b/c.txt',
    'src/components/Card.jsx',
    'src/file10.js',
    'src/file2.js',
    'vendor/lib',
  ]);
});

test('childrenFromShallow: tembel klasörler children=null', () => {
  const kids = Core.childrenFromShallow('src', [
    { path: 'b.js', type: 'blob', sha: '1' },
    { path: 'lib', type: 'tree', sha: '2' },
  ]);
  assert.deepEqual(
    kids.map((k) => [k.path, k.type]),
    [
      ['src/lib', 'tree'],
      ['src/b.js', 'blob'],
    ],
  );
  assert.equal(kids[0].children, null);
});

test('searchPaths: dosya adı eşleşmesi yol eşleşmesinden önce gelir', () => {
  const paths = ['src/components/Navbar.jsx', 'docs/navbar-guide.md', 'src/nav/index.js', 'README.md'];
  const hits = Core.searchPaths(paths, 'navbar');
  assert.equal(hits[0], 'src/components/Navbar.jsx');
  assert.ok(hits.includes('docs/navbar-guide.md'));
  assert.ok(!hits.includes('README.md'));
  assert.deepEqual(Core.searchPaths(paths, 'snidx'), ['src/nav/index.js']); // alt dizi
  assert.deepEqual(Core.searchPaths(paths, '   '), []);
});

test('format yardımcıları', () => {
  assert.equal(Core.formatSize(512, 'en'), '512 KB');
  assert.equal(Core.formatSize(48 * 1024 + 205, 'en'), '48 MB');
  assert.equal(Core.formatSize(5 * 1024, 'en'), '5 MB');
  assert.equal(Core.formatSize(3 * 1024 * 1024, 'en'), '3 GB');
  assert.equal(Core.formatCount(12400, 'en'), '12.4K');
  assert.equal(Core.formatCount(37, 'en'), '37');
  const now = Date.parse('2026-12-04T12:00:00Z');
  assert.equal(Core.relativeTime('2026-12-02T12:00:00Z', now, 'en'), '2 days ago');
  assert.equal(Core.relativeTime('2026-12-02T12:00:00Z', now, 'tr'), '2 gün önce');
  assert.equal(Core.relativeTime('invalid', now, 'en'), '—');
});

test('editorUrls: dosya, klasör, PR ve diğer sayfalar', () => {
  const blob = Core.editorUrls(Core.parseRoute('/a/b/blob/main/src/x.js'));
  assert.equal(blob.vscodeDev, 'https://vscode.dev/github/a/b/blob/main/src/x.js');
  assert.equal(blob.githubDev, 'https://github.dev/a/b/blob/main/src/x.js');
  assert.equal(blob.clone, 'vscode://vscode.git/clone?url=https%3A%2F%2Fgithub.com%2Fa%2Fb.git');

  assert.equal(
    Core.editorUrls(Core.parseRoute('/a/b/pull/42/files')).vscodeDev,
    'https://vscode.dev/github/a/b/pull/42',
  );
  assert.equal(Core.editorUrls(Core.parseRoute('/a/b/issues/7')).vscodeDev, 'https://vscode.dev/github/a/b');
  assert.equal(
    Core.editorUrls(Core.parseRoute('/a/b/blob/main/my file.js')).vscodeDev,
    'https://vscode.dev/github/a/b/blob/main/my%20file.js',
  );
});

test('isAllowedApiPath: yalnızca izin verilen API yolları', () => {
  assert.ok(Core.isAllowedApiPath('repos/a/b'));
  assert.ok(Core.isAllowedApiPath('repos/a/b/git/trees/main?recursive=1'));
  assert.ok(Core.isAllowedApiPath('repos/a/b/git/trees/feature%2Fx'));
  assert.ok(Core.isAllowedApiPath('rate_limit'));
  assert.ok(!Core.isAllowedApiPath('user/repos'));
  assert.ok(!Core.isAllowedApiPath('repos/a/b/collaborators'));
  assert.ok(!Core.isAllowedApiPath('repos/a/b/../../user'));
  assert.ok(!Core.isAllowedApiPath('https://evil.example/repos/a/b'));
  assert.ok(!Core.isAllowedApiPath(42));
});

test('fileKind: uzantı ve özel dosya adları', () => {
  assert.equal(Core.fileKind('index.js'), 'js');
  assert.equal(Core.fileKind('App.TSX'), 'react');
  assert.equal(Core.fileKind('package.json'), 'npm');
  assert.equal(Core.fileKind('tsconfig.json'), 'json');
  assert.equal(Core.fileKind('Dockerfile.prod'), 'docker');
  assert.equal(Core.fileKind('LICENSE'), 'license');
  assert.equal(Core.fileKind('.env.local'), 'yaml');
  assert.equal(Core.fileKind('.prettierrc'), 'yaml');
  assert.equal(Core.fileKind('Program.cs'), 'cs');
  assert.equal(Core.fileKind('sources'), 'file');
  assert.equal(Core.fileKind('weird.xyz'), 'file');
});

test('matchRanges: ardışık ve alt dizi vurgusu', () => {
  assert.deepEqual(Core.matchRanges('Navbar.jsx', 'bar'), [[3, 6]]);
  assert.deepEqual(Core.matchRanges('src/nav/index.js', 'snidx'), [
    [0, 1],
    [4, 5],
    [8, 9],
    [10, 11],
    [12, 13],
  ]);
  assert.deepEqual(Core.matchRanges('abc', 'zz'), []);
  assert.deepEqual(Core.matchRanges('abc', ''), []);
});

test('refFromEmbeddedData: GitHub gömülü verisinden ref adı', () => {
  assert.equal(Core.refFromEmbeddedData('{"x":1,"refInfo":{"name":"feature/x","canEdit":false}}'), 'feature/x');
  assert.equal(Core.refFromEmbeddedData('{"refInfo":{"name":"we\\"ird"}}'), 'we"ird');
  assert.equal(Core.refFromEmbeddedData('{"nothing":true}'), '');
});

test('formatBytes ve dosya boyutu ağaca taşınır', () => {
  assert.equal(Core.formatBytes(512, 'en'), '512 B');
  assert.equal(Core.formatBytes(4300, 'en'), '4.2 KB');
  assert.equal(Core.formatBytes(250 * 1024, 'en'), '250 KB');
  assert.equal(Core.formatBytes(3 * 1024 * 1024, 'en'), '3 MB');
  assert.equal(Core.formatBytes(undefined, 'en'), '');
  const root = Core.buildTree([
    { path: 'a.js', type: 'blob', size: 10 },
    { path: 'b.js', type: 'blob' },
  ]);
  assert.equal(root.children[0].size, 10);
  assert.equal('size' in root.children[1], false);
  assert.equal(Core.childrenFromShallow('', [{ path: 'x', type: 'blob', size: 7 }])[0].size, 7);
});

test('formatCount Türkçede uzun biçim, sumTree ve permalink', () => {
  assert.equal(Core.formatCount(15000, 'tr'), '15 bin');
  assert.equal(Core.formatCount(1100, 'tr'), '1,1 bin');
  const root = Core.sumTree(
    Core.buildTree([
      { path: 'src', type: 'tree' },
      { path: 'src/a.js', type: 'blob', size: 100 },
      { path: 'src/lib/b.js', type: 'blob', size: 50 },
      { path: 'readme.md', type: 'blob', size: 10 },
    ]),
  );
  assert.equal(root.files, 3);
  assert.equal(root.bytes, 160);
  const src = root.children.find((c) => c.name === 'src');
  assert.deepEqual([src.files, src.bytes], [2, 150]);
  assert.equal(Core.permalink('o', 'r', 'abc123', 'docs/a b.md'), 'https://github.com/o/r/blob/abc123/docs/a%20b.md');
  assert.ok(Core.isAllowedApiPath('repos/o/r/commits/main'));
  assert.ok(!Core.isAllowedApiPath('repos/o/r/commits/main?per_page=100'));
});

test('oidFromEmbeddedData yalnızca aynı ref için SHA döner', () => {
  const sha = '4167819633e1f340d1279e35a9996676dcbbc35f';
  const json = `{"x":1,"refInfo":{"name":"main","canEdit":false,"currentOid":"${sha}"},"y":2}`;
  assert.equal(Core.oidFromEmbeddedData(json, 'main'), sha);
  assert.equal(Core.oidFromEmbeddedData(json, 'dev'), '');
  assert.equal(Core.oidFromEmbeddedData('{}', 'main'), '');
});
