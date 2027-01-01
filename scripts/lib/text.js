const TITLE_MAX = 80;

export function slugify(text, max = 70) {
  const slug = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max + 1);
  return cut.includes('-') ? cut.slice(0, cut.lastIndexOf('-')) : slug.slice(0, max);
}

export function truncate(text, max) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

export function draftTitle(text) {
  const line = text.split('\n').find((l) => /[\p{L}\p{N}]/u.test(l)) ?? '';
  const clean = line.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= TITLE_MAX) return clean;
  const sentence = clean.match(/^.{15,}?[.!?](?=\s)/u)?.[0];
  return sentence && sentence.length <= TITLE_MAX ? sentence : truncate(clean, TITLE_MAX);
}

export const wordCount = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function linkify(text) {
  return text
    .split(/(https?:\/\/[^\s<>"]+)/)
    .map((part, i) => {
      if (i % 2 === 0) return escapeHtml(part);
      const url = part.replace(/[.,;:!?)\]]+$/, '');
      return `<a href="${escapeHtml(url)}" rel="noopener">${escapeHtml(url)}</a>${escapeHtml(part.slice(url.length))}`;
    })
    .join('');
}

export const textToHtml = (text) =>
  text
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p) => `<p>${p.trim().split('\n').map(linkify).join('<br>')}</p>`)
    .join('\n');

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
export const isoDay = (date) => dayFormat.format(new Date(date));
export const displayDate = (date) => isoDay(date).split('-').reverse().join('/');
