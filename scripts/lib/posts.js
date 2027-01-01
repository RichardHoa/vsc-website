import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export async function readPosts(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const posts = [];
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const folder = path.join(dir, entry.name);
    const json = await readFile(path.join(folder, 'post.json'), 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (json === null) continue;
    let meta;
    try {
      meta = JSON.parse(json);
    } catch (error) {
      throw new Error(`${folder}/post.json is not valid JSON: ${error.message}`);
    }
    posts.push({ ...meta, text: await readFile(path.join(folder, 'text.txt'), 'utf8'), folder, key: entry.name });
  }
  return posts;
}
