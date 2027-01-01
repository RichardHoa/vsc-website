import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { importExport } from './import.js';
import { readPosts } from './lib/posts.js';

const DAY = 24 * 60 * 60;

/** Replaces the preview's sample posts with those saved by scripts/browser/collect-visible-posts.js. */
export async function replaceSamples(file, outDir, fetchImage = fetch) {
  const collected = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(collected) || collected.length === 0) throw new Error(`No posts in ${file}`);

  const temp = await mkdtemp(path.join(os.tmpdir(), 'vsc-samples-'));
  try {
    const exportDir = path.join(temp, 'export');
    await mkdir(path.join(exportDir, 'posts'), { recursive: true });
    const now = Math.floor(Date.now() / 1000);
    const failures = [];
    const items = [];
    for (const [i, post] of collected.entries()) {
      const media = [];
      for (const [n, src] of post.images.entries()) {
        const { protocol, hostname } = new URL(src);
        if (protocol !== 'https:' || !hostname.endsWith('.fbcdn.net')) {
          failures.push(`skipped image from ${hostname}`);
          continue;
        }
        const response = await fetchImage(src);
        if (!response.ok) {
          failures.push(`image ${n + 1} of post ${i + 1}: HTTP ${response.status}`);
          continue;
        }
        const uri = `posts/${i}-${n}.jpg`;
        await writeFile(path.join(exportDir, uri), Buffer.from(await response.arrayBuffer()));
        media.push({ media: { uri } });
      }
      // Facebook scrambles dates on the page, so samples get invented ones that keep the page's order.
      items.push({ timestamp: now - i * DAY, data: [{ post: post.text }], attachments: [{ data: media }] });
    }
    await writeFile(path.join(exportDir, 'posts/profile_posts_1.json'), JSON.stringify(items));

    const imported = path.join(temp, 'posts');
    const report = await importExport(exportDir, imported);
    const urls = new Map(collected.map((post, i) => [String(now - i * DAY), post.facebookUrl]));
    for (const { folder, id } of await readPosts(imported)) {
      const json = path.join(folder, 'post.json');
      const meta = JSON.parse(await readFile(json, 'utf8'));
      await writeFile(json, `${JSON.stringify({ ...meta, facebookUrl: urls.get(id) ?? '' }, null, 2)}\n`);
    }
    await rm(outDir, { recursive: true, force: true });
    await cp(imported, outDir, { recursive: true });
    return { added: report.added, warnings: [...failures, ...report.warnings] };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: npm run samples -- <vsc-posts.json>');
    process.exit(1);
  }
  const { added, warnings } = await replaceSamples(file, 'samples/posts');
  console.log(`Replaced samples/posts with ${added} posts`);
  for (const warning of warnings) console.warn(`! ${warning}`);
}
