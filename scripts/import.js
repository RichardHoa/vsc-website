import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { deservesPage, guessTopic } from './lib/classify.js';
import { locateMedia, readExport } from './lib/facebook.js';
import { readPosts } from './lib/posts.js';
import { displayDate, draftTitle, isoDay, slugify } from './lib/text.js';

async function saveImages(exportDir, post, folder, title, warnings) {
  const saved = [];
  for (const [i, image] of post.images.entries()) {
    const source = await locateMedia(exportDir, post, image.uri);
    if (!source) {
      warnings.push(`missing image ${image.uri}`);
      continue;
    }
    const name = String(i + 1).padStart(2, '0');
    try {
      const resize = (width, file) =>
        sharp(source)
          .rotate()
          .resize({ width, height: width, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toFile(path.join(folder, 'images', file));
      const large = await resize(1600, `${name}.webp`);
      const small = await resize(640, `${name}-small.webp`);
      const alt = image.description && image.description !== post.text ? draftTitle(image.description) : `${title} – ảnh ${i + 1}`;
      saved.push({
        file: `${name}.webp`,
        width: large.width,
        height: large.height,
        small: `${name}-small.webp`,
        smallWidth: small.width,
        alt,
      });
    } catch (error) {
      warnings.push(`unreadable image ${image.uri}: ${error.message}`);
    }
  }
  return saved;
}

export async function importExport(exportDir, outDir) {
  const exported = await readExport(exportDir);
  const existing = await readPosts(outDir);
  const ids = new Set(existing.map((p) => p.id));
  const slugs = new Set(existing.map((p) => p.slug));
  const seen = new Map();
  const report = { added: 0, existing: 0, reshares: 0, empty: 0, duplicates: 0, warnings: [] };

  for (const post of exported) {
    if (post.isReshare) {
      report.reshares++;
      continue;
    }
    if (!post.text && post.images.length === 0) {
      report.empty++;
      continue;
    }
    const sameSecond = seen.get(post.timestamp) ?? [];
    if (sameSecond.includes(post.text)) {
      report.duplicates++;
      continue;
    }
    seen.set(post.timestamp, [...sameSecond, post.text]);
    const id = sameSecond.length ? `${post.timestamp}-${sameSecond.length + 1}` : String(post.timestamp);
    if (ids.has(id)) {
      report.existing++;
      continue;
    }

    const date = new Date(post.timestamp * 1000).toISOString();
    const title = draftTitle(post.text) || `Ảnh ngày ${displayDate(date)}`;
    const baseSlug = slugify(title) || `bai-viet-${id}`;
    const slug = slugs.has(baseSlug) ? `${baseSlug}-${id}` : baseSlug;
    slugs.add(slug);

    const folder = path.join(outDir, `${isoDay(date)}-${slug}`);
    await rm(folder, { recursive: true, force: true });
    await mkdir(path.join(folder, 'images'), { recursive: true });
    const warnings = [];
    const images = await saveImages(exportDir, post, folder, title, warnings);
    if (post.hasVideo) warnings.push('has a video: add its Facebook link as "facebookUrl"');
    const topic = guessTopic(post.text);

    await writeFile(path.join(folder, 'text.txt'), `${post.text}\n`);
    // post.json marks a post as imported, so it goes last: an interrupted import is redone on the next run.
    await writeFile(
      path.join(folder, 'post.json'),
      `${JSON.stringify({ id, date, slug, title, description: '', topic, page: deservesPage(post.text, topic), hidden: false, hasVideo: post.hasVideo, facebookUrl: '', links: post.links.filter((l) => !post.text.includes(l)), images }, null, 2)}\n`,
    );
    report.added++;
    report.warnings.push(...warnings.map((w) => `${path.basename(folder)}: ${w}`));
  }
  return report;
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: 'content/posts' } } });
  if (positionals.length !== 1) {
    console.error('Usage: npm run import -- <unzipped-export-folder>');
    process.exit(1);
  }
  const { warnings, ...counts } = await importExport(positionals[0], values.out);
  console.table(counts);
  for (const warning of warnings) console.warn(`! ${warning}`);
}
