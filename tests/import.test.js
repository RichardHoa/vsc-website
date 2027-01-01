import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { importExport } from '../scripts/import.js';
import { deservesPage, guessTopic } from '../scripts/lib/classify.js';
import { readPosts } from '../scripts/lib/posts.js';
import { draftTitle, slugify, textToHtml } from '../scripts/lib/text.js';
import { fakeExport, fbPost, photo, tempDir } from './helpers.js';

test('imports Vietnamese text and resized images', async () => {
  const root = await fakeExport([fbPost(1700000000, 'Đời sống người Việt\nDòng hai', { data: [photo] })]);
  const out = await tempDir();
  const report = await importExport(root, out);
  const [post] = await readPosts(out);
  assert.equal(report.added, 1);
  assert.deepEqual(report.warnings, []);
  assert.equal(post.title, 'Đời sống người Việt');
  assert.equal(post.slug, 'doi-song-nguoi-viet');
  assert.equal(post.text, 'Đời sống người Việt\nDòng hai\n');
  assert.deepEqual([post.images[0].width, post.images[0].height, post.images[0].smallWidth], [1600, 800, 640]);
});

test('re-importing keeps manual edits and adds only new posts', async () => {
  const first = fbPost(1700000000, 'Bài cũ');
  const out = await tempDir();
  await importExport(await fakeExport([first]), out);
  const [post] = await readPosts(out);
  const file = path.join(post.folder, 'post.json');
  await writeFile(file, (await readFile(file, 'utf8')).replace('Bài cũ', 'Tiêu đề đã sửa'));
  const report = await importExport(await fakeExport([first, fbPost(1700000500, 'Bài mới')]), out);
  assert.deepEqual([report.added, report.existing], [1, 1]);
  assert.deepEqual((await readPosts(out)).map((p) => p.title).sort(), ['Bài mới', 'Tiêu đề đã sửa']);
});

test('skips reshares, empty posts and duplicates; keeps posts sharing a title', async () => {
  const root = await fakeExport([
    fbPost(1, 'Bài của người khác', { title: 'Trung tâm đã chia sẻ một bài viết.' }),
    fbPost(2, ''),
    fbPost(3, 'Chúc mừng năm mới'),
    fbPost(3, 'Chúc mừng năm mới'),
    fbPost(4, 'Chúc mừng năm mới'),
  ]);
  const out = await tempDir();
  const report = await importExport(root, out);
  assert.deepEqual([report.added, report.reshares, report.empty, report.duplicates], [2, 1, 1, 1]);
  assert.equal(new Set((await readPosts(out)).map((p) => p.slug)).size, 2);
});

test('warns about missing images and ignores paths outside the export', async () => {
  const root = await fakeExport([fbPost(1, 'Ảnh', { data: [{ media: { uri: '../../../../etc/x.jpg' } }, { media: { uri: 'gone.jpg' } }] })]);
  const report = await importExport(root, await tempDir());
  assert.equal(report.warnings.length, 2);
});

test('classifies posts', () => {
  assert.equal(guessTopic('Trung tâm Nghiên cứu Việt Nam chúc mừng năm mới'), 'tin-tuc');
  assert.equal(guessTopic('Mời bạn tham dự tọa đàm'), 'su-kien');
  assert.equal(deservesPage('Tọa đàm. Thời gian: 9h', 'su-kien'), true);
  assert.equal(deservesPage('Hình ảnh buổi tọa đàm', 'su-kien'), false);
  assert.equal(deservesPage('từ '.repeat(100), 'tin-tuc'), true);
});

test('formats text safely', () => {
  assert.equal(textToHtml('<b> https://a.vn/x?a=1&b=2.'), '<p>&lt;b&gt; <a href="https://a.vn/x?a=1&amp;b=2" rel="noopener">https://a.vn/x?a=1&amp;b=2</a>.</p>');
  assert.equal(draftTitle('🎉🎉\n🎉 Xin chào'), 'Xin chào');
  assert.ok(slugify('đường '.repeat(40)).length <= 70);
});
