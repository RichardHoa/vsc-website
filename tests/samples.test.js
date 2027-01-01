import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { readPosts } from '../scripts/lib/posts.js';
import { replaceSamples } from '../scripts/samples.js';
import { tempDir } from './helpers.js';

test('replaces samples and only downloads images from Facebook', async () => {
  const dir = await tempDir();
  const file = path.join(dir, 'vsc-posts.json');
  const url = 'https://www.facebook.com/x/posts/1';
  await writeFile(file, JSON.stringify([
    { text: 'Bài thứ nhất', facebookUrl: url, images: ['https://scontent.fsgn1.fna.fbcdn.net/a.jpg', 'https://evil.test/b.jpg'] },
    { text: 'Bài thứ hai', facebookUrl: '', images: [] },
  ]));
  const jpeg = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#ffad1c' } }).jpeg().toBuffer();
  const requested = [];
  const fetchImage = async (src) => (requested.push(src), new Response(jpeg));
  const out = path.join(dir, 'posts');
  await replaceSamples(file, out, fetchImage);
  const { added, warnings } = await replaceSamples(file, out, fetchImage);
  const posts = (await readPosts(out)).sort((a, b) => b.date.localeCompare(a.date));
  assert.equal(added, 2);
  assert.equal(warnings.length, 1);
  assert.ok(requested.every((src) => src.includes('.fbcdn.net/')));
  assert.deepEqual(posts.map((p) => p.title), ['Bài thứ nhất', 'Bài thứ hai']);
  assert.equal(posts[0].facebookUrl, url);
  assert.equal(posts[0].images.length, 1);
});
