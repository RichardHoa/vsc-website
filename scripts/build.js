import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { readPosts } from './lib/posts.js';
import { loadTemplates, render } from './lib/render.js';
import { displayDate, escapeHtml, textToHtml, truncate } from './lib/text.js';

const PER_PAGE = 24;

const safeJson = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const mediaUrl = (post, file) => `/media/${encodeURIComponent(post.key)}/${encodeURIComponent(file)}`;
const withoutTitle = (post) => {
  const [first, ...rest] = post.text.trim().split('\n');
  return first.trim() === post.title ? rest.join('\n').trim() : post.text.trim();
};
const postUrl = (post) => `/bai-viet/${post.slug}/`;

function validate(posts, topics) {
  const slugs = new Map();
  for (const post of posts) {
    const fail = (message) => {
      throw new Error(`${post.folder}/post.json: ${message}`);
    };
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(post.slug ?? '')) fail(`invalid slug "${post.slug}"`);
    if (slugs.has(post.slug)) fail(`slug "${post.slug}" is already used by ${slugs.get(post.slug)}`);
    if (!topics.has(post.topic)) fail(`unknown topic "${post.topic}" (use ${[...topics.keys()].join(', ')})`);
    if (!post.title) fail('title is empty');
    if (Number.isNaN(Date.parse(post.date))) fail(`invalid date "${post.date}"`);
    if (post.facebookUrl && !/^https:\/\//.test(post.facebookUrl)) fail('facebookUrl must start with https://');
    slugs.set(post.slug, post.folder);
  }
}

export async function build({ root = process.cwd(), outDir, samples = false, siteUrl } = {}) {
  const site = JSON.parse(await readFile(path.join(root, 'content/site.json'), 'utf8'));
  const url = (siteUrl || site.url).replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+$/.test(url)) {
    throw new Error('Set "url" in content/site.json to the site address, e.g. "https://example.edu.vn". Search engines need it.');
  }
  const templates = await loadTemplates(path.join(root, 'templates'));
  const topics = new Map(site.topics.map((t) => [t.slug, t]));
  const posts = [
    ...(await readPosts(path.join(root, 'content/posts'))),
    ...(samples ? await readPosts(path.join(root, 'samples/posts')) : []),
  ]
    .filter((p) => !p.hidden)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  validate(posts, topics);

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await cp(path.join(root, 'assets'), path.join(outDir, 'assets'), { recursive: true });

  const sitemap = [];
  const write = async (pathname, content) => {
    const file = path.join(outDir, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  };

  const organization = {
    '@type': 'Organization',
    '@id': `${url}/#organization`,
    name: site.name,
    alternateName: site.alternateName,
    url: `${url}/`,
    logo: `${url}/assets/images/logo.webp`,
    email: site.email,
    telephone: site.phone,
    address: site.address,
    sameAs: [site.facebook],
    parentOrganization: { '@type': 'CollegeOrUniversity', name: site.organization },
  };
  const navLinks = [
    ['/gioi-thieu/', 'Giới thiệu'],
    ['/bai-viet/', 'Bài viết'],
    ['/lien-he/', 'Liên hệ'],
  ];

  async function writePage(pathname, { title, description, content, image, type = 'website', jsonLd, lastmod, index = true }) {
    const indexable = index && !samples;
    if (indexable) sitemap.push({ loc: `${url}${pathname}`, lastmod });
    const nav = navLinks
      .map(([href, label]) => `<a href="${href}"${pathname === href ? ' aria-current="page"' : ''}>${label}</a>`)
      .join('');
    await write(
      pathname,
      render(templates.layout, {
        ...site,
        siteName: site.name,
        phoneHref: site.phone.replace(/[^+\d]/g, ''),
        title,
        pageTitle: title === site.name ? `${site.name} – ${site.organization}` : `${title} | ${site.name}`,
        description,
        canonical: `${url}${pathname}`,
        robots: indexable ? '' : '<meta name="robots" content="noindex">',
        ogType: type,
        ogImage: `${url}${image ?? '/assets/images/social-card.png'}`,
        jsonLd: safeJson({ '@context': 'https://schema.org', ...(jsonLd ?? organization) }),
        nav,
        content,
      }),
    );
  }

  const gallery = (post) =>
    post.images.length === 0
      ? ''
      : `<ul class="gallery" data-gallery>${post.images
          .map(
            (img) =>
              `<li><a href="${mediaUrl(post, img.file)}"><img src="${mediaUrl(post, img.small)}" srcset="${mediaUrl(post, img.small)} ${img.smallWidth}w, ${mediaUrl(post, img.file)} ${img.width}w" sizes="(min-width: 48rem) 24rem, 100vw" width="${img.width}" height="${img.height}" alt="${escapeHtml(img.alt)}" loading="lazy"></a></li>`,
          )
          .join('')}</ul>`;
  const source = (post) =>
    post.facebookUrl
      ? `<a href="${escapeHtml(post.facebookUrl)}" rel="noopener">${post.hasVideo ? 'Xem video và bài gốc' : 'Xem bài gốc'} trên Facebook</a>`
      : `<a href="${escapeHtml(site.facebook)}" rel="noopener">Theo dõi Trung tâm trên Facebook</a>`;
  const body = (post) => textToHtml([post.page ? withoutTitle(post) : post.text.trim(), ...(post.links ?? [])].filter(Boolean).join('\n\n'));
  const excerpt = (post, max) => post.description || truncate(withoutTitle(post), max) || post.title;
  const shared = (post) => ({
    anchor: `bai-${post.id}`,
    slug: post.slug,
    title: post.title,
    topicSlug: post.topic,
    topicName: topics.get(post.topic).name,
    date: post.date,
    displayDate: displayDate(post.date),
  });
  const card = (post) => {
    if (!post.page) return render(templates.note, { ...shared(post), body: body(post), gallery: gallery(post), source: source(post) });
    const [cover] = post.images;
    return render(templates.card, {
      ...shared(post),
      excerpt: excerpt(post, 160),
      // The title link already names the card, so the cover is decorative here.
      image: cover
        ? `<img class="card__image" src="${mediaUrl(post, cover.small)}" width="${cover.width}" height="${cover.height}" alt="" loading="lazy">`
        : '',
    });
  };

  for (const post of posts) {
    for (const img of post.images) {
      for (const file of [img.file, img.small]) {
        await cp(path.join(post.folder, 'images', file), path.join(outDir, 'media', post.key, file));
      }
    }
  }

  const articles = posts.filter((p) => p.page);
  for (const post of articles) {
    const related = articles.filter((p) => p !== post && p.topic === post.topic).slice(0, 3);
    const description = excerpt(post, 155);
    const image = post.images[0] && mediaUrl(post, post.images[0].file);
    await writePage(postUrl(post), {
      title: post.title,
      description,
      image,
      type: 'article',
      lastmod: post.date,
      jsonLd: {
        '@type': 'Article',
        headline: post.title,
        description,
        datePublished: post.date,
        inLanguage: 'vi',
        mainEntityOfPage: `${url}${postUrl(post)}`,
        image: post.images.map((img) => `${url}${mediaUrl(post, img.file)}`),
        author: organization,
        publisher: organization,
      },
      content: render(templates.post, {
        ...shared(post),
        body: body(post),
        gallery: gallery(post),
        source: source(post),
        related: related.length
          ? `<section class="section"><h2>Bài viết liên quan</h2><ul class="card-grid">${related.map(card).join('')}</ul></section>`
          : '',
      }),
    });
  }

  const usedTopics = site.topics.filter((t) => posts.some((p) => p.topic === t.slug));
  async function writeList(base, { heading, intro, items }) {
    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    const pageUrl = (n) => (n === 1 ? base : `${base}trang/${n}/`);
    const chips = [{ href: '/bai-viet/', name: 'Tất cả' }, ...usedTopics.map((t) => ({ href: `/chu-de/${t.slug}/`, name: t.name }))]
      .map(({ href, name }) => `<a href="${href}"${href === base ? ' aria-current="page"' : ''}>${escapeHtml(name)}</a>`)
      .join('');
    for (let n = 1; n <= pages; n++) {
      const link = (to, label) => (to >= 1 && to <= pages ? `<a class="button" href="${pageUrl(to)}">${label}</a>` : '');
      await writePage(pageUrl(n), {
        title: n === 1 ? heading : `${heading} – trang ${n}`,
        description: intro,
        content: render(templates.list, {
          heading,
          intro,
          topics: chips,
          posts: items.slice((n - 1) * PER_PAGE, n * PER_PAGE).map(card).join(''),
          pagination:
            pages > 1
              ? `<nav class="pagination" aria-label="Phân trang">${link(n - 1, 'Trang trước')}<span>Trang ${n}/${pages}</span>${link(n + 1, 'Trang sau')}</nav>`
              : '',
        }),
      });
    }
  }
  await writeList('/bai-viet/', { heading: 'Bài viết', intro: `Tất cả bài viết của ${site.name}.`, items: posts });
  for (const topic of usedTopics) {
    await writeList(`/chu-de/${topic.slug}/`, {
      heading: topic.name,
      intro: topic.description,
      items: posts.filter((p) => p.topic === topic.slug),
    });
  }

  await writePage('/', {
    title: site.name,
    description: site.description,
    content: render(templates.home, {
      siteName: site.name,
      organization: site.organization,
      topics: usedTopics
        .map((t) => `<li><a href="/chu-de/${t.slug}/"><strong>${escapeHtml(t.name)}</strong><span>${escapeHtml(t.description)}</span></a></li>`)
        .join(''),
      posts: (articles.length ? articles : posts).slice(0, 6).map(card).join(''),
    }),
  });
  await writePage('/gioi-thieu/', {
    title: 'Giới thiệu',
    description: `Giới thiệu về ${site.name}, ${site.organization}.`,
    content: render(templates.page, {
      title: 'Giới thiệu',
      body: await readFile(path.join(root, 'content/pages/gioi-thieu.html'), 'utf8'),
    }),
  });
  await writePage('/lien-he/', {
    title: 'Liên hệ',
    description: `Địa chỉ, điện thoại và email của ${site.name}.`,
    content: render(templates.page, {
      title: 'Liên hệ',
      body: `<dl><dt>Địa chỉ</dt><dd>${escapeHtml(site.address)}</dd><dt>Điện thoại</dt><dd>${escapeHtml(site.phone)}</dd><dt>Email</dt><dd><a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a></dd><dt>Facebook</dt><dd><a href="${escapeHtml(site.facebook)}" rel="noopener">${escapeHtml(site.facebook)}</a></dd></dl>`,
    }),
  });
  await writePage('/404.html', {
    title: 'Không tìm thấy trang',
    description: 'Trang bạn tìm không tồn tại.',
    index: false,
    content: render(templates.page, { title: 'Không tìm thấy trang', body: '<p><a href="/bai-viet/">Xem tất cả bài viết</a></p>' }),
  });

  await write(
    '/sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
      .map(({ loc, lastmod }) => `<url><loc>${escapeHtml(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`)
      .join('\n')}\n</urlset>\n`,
  );
  await write('/robots.txt', samples ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`);
  return { posts: posts.length, articles: articles.length, indexed: sitemap.length };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { samples: { type: 'boolean', default: false } } });
  const outDir = values.samples ? '.preview' : 'site';
  try {
    const result = await build({
      outDir,
      samples: values.samples,
      siteUrl: values.samples ? 'http://localhost:4173' : process.env.SITE_URL,
    });
    console.log(`Built ${outDir}/`, result);
  } catch (error) {
    console.error(`Build failed: ${error.message}`);
    process.exit(1);
  }
}
