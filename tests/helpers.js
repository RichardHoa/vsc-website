import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

export const tempDir = () => mkdtemp(path.join(os.tmpdir(), 'vsc-'));
export const garble = (text) => Buffer.from(text, 'utf8').toString('latin1');

export async function fakeExport(posts) {
  const root = await tempDir();
  const dir = path.join(root, "this_profile's_activity_across_facebook/posts");
  await mkdir(path.join(dir, 'media'), { recursive: true });
  await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#01196f' } }).jpeg().toFile(path.join(dir, 'media/a.jpg'));
  await writeFile(path.join(dir, 'profile_posts_1.json'), JSON.stringify(posts));
  return root;
}

export const photo = { media: { uri: "this_profile's_activity_across_facebook/posts/media/a.jpg" } };
export const fbPost = (timestamp, text, { title, data = [] } = {}) => ({
  timestamp,
  title: title && garble(title),
  data: [{ post: garble(text) }],
  attachments: [{ data }],
});
