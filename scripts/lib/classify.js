import { wordCount } from './text.js';

export const MIN_PAGE_WORDS = 100;

const KEYWORDS = {
  'su-kien': ['sự kiện', 'hội thảo', 'tọa đàm', 'toạ đàm', 'workshop', 'talkshow', 'đăng ký tham dự', 'đăng ký tham gia', 'diễn giả', 'triển lãm', 'seminar', 'chiếu phim'],
  'nghien-cuu': ['nghiên cứu sinh', 'công trình', 'ấn phẩm', 'học giả', 'tạp chí', 'luận án', 'xuất bản', 'kỷ yếu', 'học thuật', 'bài nghiên cứu', 'dự án nghiên cứu'],
  'van-hoa': ['văn hóa', 'văn hoá', 'lịch sử', 'văn học', 'nghệ thuật', 'truyền thống', 'di sản', 'lễ hội', 'phong tục', 'âm nhạc'],
};

const ANNOUNCEMENT = /đăng ký|(thời gian|địa điểm)\s*:/u;

// The center's own name contains "nghiên cứu", so counting it would file nearly every post under research.
const normalize = (text) =>
  text.normalize('NFC').toLowerCase().replaceAll('trung tâm nghiên cứu việt nam', '');

export function guessTopic(text) {
  const haystack = normalize(text);
  let best = { slug: 'tin-tuc', score: 0 };
  for (const [slug, words] of Object.entries(KEYWORDS)) {
    const hashtag = haystack.includes(`#${slug.replace('-', '')}`) ? 3 : 0;
    const score = hashtag + words.reduce((n, w) => n + haystack.split(w).length - 1, 0);
    if (score > best.score) best = { slug, score };
  }
  return best.slug;
}

export const deservesPage = (text, topic) =>
  wordCount(text) >= MIN_PAGE_WORDS || (topic === 'su-kien' && ANNOUNCEMENT.test(normalize(text)));
