import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const RESHARE =
  /shared (an?|the|their|his|her) (post|photo|video|reel|event|album|memory)|shared [^.]*'s (post|photo|video|reel|event|album)|đã chia sẻ (một |1 )?(bài viết|ảnh|video|thước phim|sự kiện|album|kỷ niệm)/iu;
const IMAGE = /\.(jpe?g|png|webp|gif|heic)$/i;

// Facebook's JSON export writes each UTF-8 byte as its own \u00XX character, which garbles Vietnamese.
export function fixEncoding(text) {
  if (!/[\u0080-\u00ff]/.test(text) || /[^\u0000-\u00ff]/.test(text)) return text.normalize('NFC');
  const decoded = Buffer.from(text, 'latin1').toString('utf8');
  return (decoded.includes('\ufffd') ? text : decoded).normalize('NFC');
}

const isPost = (item) =>
  Number.isFinite(item?.timestamp) && (Array.isArray(item.data) || Array.isArray(item.attachments));

export function parsePost(item) {
  const text = (item.data ?? [])
    .map((d) => d?.post)
    .filter((t) => typeof t === 'string')
    .map(fixEncoding)
    .join('\n\n')
    .trim();
  const attachments = (item.attachments ?? []).flatMap((a) => a?.data ?? []);
  const media = attachments.map((d) => d?.media).filter((m) => typeof m?.uri === 'string');
  const links = attachments.map((d) => d?.external_context?.url).filter((u) => /^https?:\/\//.test(u ?? ''));
  const images = media
    .filter((m) => IMAGE.test(m.uri))
    .map((m) => ({ uri: m.uri, description: fixEncoding(m.description ?? '').trim() }));

  return {
    timestamp: item.timestamp,
    text: text || images.find((i) => i.description)?.description || '',
    images: images.filter((image, i) => images.findIndex((other) => other.uri === image.uri) === i),
    links: [...new Set(links)],
    hasVideo: media.some((m) => !IMAGE.test(m.uri)),
    isReshare: RESHARE.test(fixEncoding(item.title ?? '')),
  };
}

export async function readExport(root) {
  if (!(await stat(root).catch(() => null))?.isDirectory()) {
    throw new Error(`Export folder not found: ${root} (unzip the download first)`);
  }
  const files = (await readdir(root, { recursive: true })).filter(
    (f) => f.endsWith('.json') && /posts?/i.test(f),
  );
  const posts = [];
  for (const file of files) {
    const json = JSON.parse(await readFile(path.join(root, file), 'utf8'));
    const items = Array.isArray(json) ? json : Object.values(json).filter(Array.isArray).flat();
    for (const item of items.filter(isPost)) posts.push({ ...parsePost(item), sourceFile: file });
  }
  if (posts.length === 0) {
    throw new Error(`No posts found in ${root}. Check that the export was requested in JSON format and includes posts.`);
  }
  return posts.sort((a, b) => a.timestamp - b.timestamp);
}

// Exports differ on whether media paths start at the zip root or at a subfolder, so try each parent of the JSON file.
export async function locateMedia(root, post, uri) {
  const base = path.resolve(root);
  for (let dir = path.dirname(post.sourceFile); ; dir = path.dirname(dir)) {
    const candidate = path.resolve(base, dir, uri);
    if (candidate.startsWith(base + path.sep) && (await stat(candidate).catch(() => null))?.isFile()) return candidate;
    if (dir === '.') return null;
  }
}
