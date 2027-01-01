import assert from 'node:assert/strict';
import { access, cp, mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { build } from '../scripts/build.js';
import { importExport } from '../scripts/import.js';
import { fakeExport, fbPost, photo, tempDir } from './helpers.js';

const long = (title) => `${title} <script>alert(1)</script>\n\n${'nội dung '.repeat(60)}`;

async function project(posts) {
  const root = await tempDir();
  for (const dir of ['templates', 'assets', 'content/pages', 'content/site.json']) await cp(dir, path.join(root, dir), { recursive: true });
  await mkdir(path.join(root, 'content/posts'));
  if (posts.length) await importExport(await fakeExport(posts), path.join(root, 'content/posts'));
  return { root, outDir: path.join(root, 'site') };
}

test('builds pages, sitemap and only resolvable internal links', async () => {
  const many = Array.from({ length: 30 }, (_, i) => fbPost(1700000000 + i, `Lời chào số ${i}`));
  const { root, outDir } = await project([...many, fbPost(1710000000, long('Bài dài'), { data: [photo] })]);
  const result = await build({ root, outDir, siteUrl: 'https://vsc.test' });
  assert.deepEqual([result.posts, result.articles], [31, 1]);

  const files = (await readdir(outDir, { recursive: true })).filter((f) => f.endsWith('.html'));
  assert.ok(files.includes('bai-viet/trang/2/index.html'));
  for (const file of files) {
    const html = await readFile(path.join(outDir, file), 'utf8');
    assert.ok(!html.includes('<script>alert'), file);
    assert.ok(!/\{\{/.test(html), file);
    for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"#]*)"/g)) {
      await access(path.join(outDir, decodeURIComponent(href), href.endsWith('/') ? 'index.html' : ''));
    }
    JSON.parse(html.match(/ld\+json">(.*?)<\/script>/s)[1]);
  }
  const sitemap = await readFile(path.join(outDir, 'sitemap.xml'), 'utf8');
  assert.equal(sitemap.match(/<loc>/g).length, result.indexed);
  assert.ok(!sitemap.includes('404'));
  assert.ok(!sitemap.includes('loi-chao'));
});

test('does not repeat the title in the article body', async () => {
  const { root, outDir } = await project([fbPost(1, `Tiêu đề bài\n\n${'nội dung '.repeat(60)}`)]);
  await build({ root, outDir, siteUrl: 'https://vsc.test' });
  const html = await readFile(path.join(outDir, 'bai-viet/tieu-de-bai/index.html'), 'utf8');
  assert.ok(html.includes('<h1>Tiêu đề bài</h1>'));
  assert.ok(!html.includes('<p>Tiêu đề bài'));
});

test('builds with no posts', async () => {
  const { root, outDir } = await project([]);
  assert.equal((await build({ root, outDir, siteUrl: 'https://vsc.test' })).posts, 0);
});

test('refuses to build without a site address', async () => {
  const { root, outDir } = await project([]);
  await assert.rejects(build({ root, outDir }), /content\/site.json/);
});
