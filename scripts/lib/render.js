import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { escapeHtml } from './text.js';

/** `{{name}}` is HTML-escaped, `{{{name}}}` is inserted as is. Unknown names throw, so typos fail the build. */
export function render(template, values) {
  return template.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g, (_, raw, escaped) => {
    const name = raw ?? escaped;
    if (!(name in values)) throw new Error(`Template value "${name}" is missing`);
    return raw ? values[name] : escapeHtml(values[name]);
  });
}

export async function loadTemplates(dir) {
  const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.html'));
  const entries = await Promise.all(
    files.map(async (f) => [path.basename(f, '.html'), await readFile(path.join(dir, f), 'utf8')]),
  );
  return Object.fromEntries(entries);
}
