// Paste into the browser console on the center's Facebook Page, scroll by hand, then press the button it adds.
// Facebook removes posts from the page once they scroll away, so they are collected while you scroll.
(() => {
  const MAX_POSTS = 10;
  const MESSAGE = '[data-ad-rendering-role="story_message"], [data-ad-comet-preview="message"], [data-ad-preview="message"]';
  const PERMALINK = 'a[href*="/posts/"], a[href*="/permalink"], a[href*="/videos/"], a[href*="/reel/"]';
  const SEE_MORE = /^(Xem thêm|See more)$/;
  const posts = new Map();
  const expanded = new WeakSet();

  const isOuterMessage = (el) => !el.parentElement.closest(MESSAGE);
  const messagesIn = (el) => [...el.querySelectorAll(MESSAGE)].filter(isOuterMessage);

  function textOf(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.tagName === 'BR') return '\n';
    if (node.tagName === 'IMG') return node.alt;
    if (node.getAttribute('role') === 'button') return '';
    const inner = [...node.childNodes].map(textOf).join('');
    return node.tagName === 'DIV' || node.tagName === 'P' ? `${inner}\n` : inner;
  }

  function containerOf(message) {
    let box = message;
    while (box.parentElement && !box.matches('[role="article"], [aria-posinset]')) {
      const parent = box.parentElement;
      if (parent.matches('[role="main"], [role="feed"], body') || messagesIn(parent).length > 1) break;
      box = parent;
    }
    return box;
  }

  function permalinkOf(box) {
    const link = box.querySelector(PERMALINK);
    if (!link) return '';
    const url = new URL(link.href);
    for (const name of [...url.searchParams.keys()]) {
      if (!['story_fbid', 'id'].includes(name)) url.searchParams.delete(name);
    }
    url.hash = '';
    return url.href;
  }

  function collect() {
    for (const message of messagesIn(document)) {
      const more = [...message.querySelectorAll('[role="button"]')].find((b) => SEE_MORE.test(b.textContent.trim()));
      if (more && !expanded.has(more)) {
        expanded.add(more);
        more.click();
        // Resume on the next tick, so later posts cannot use up the limit before this one expands.
        break;
      }
      const text = textOf(message).replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) continue;
      const key = text.slice(0, 60);
      if (!posts.has(key) && posts.size >= MAX_POSTS) continue;

      const box = containerOf(message);
      const post = posts.get(key) ?? { text: '', facebookUrl: '', images: [] };
      if (text.length > post.text.length) post.text = text;
      post.facebookUrl ||= permalinkOf(box);
      for (const img of box.querySelectorAll('img')) {
        const large = img.naturalWidth >= 200 && img.naturalHeight >= 200;
        if (large && img.src.includes('.fbcdn.net/') && !message.contains(img) && !post.images.includes(img.src)) {
          post.images.push(img.src);
        }
      }
      posts.set(key, post);
    }
    button.textContent = `Save ${posts.size}/${MAX_POSTS} posts`;
  }

  const button = document.createElement('button');
  button.style.cssText =
    'position:fixed;right:24px;bottom:24px;z-index:99999;padding:14px 20px;border:0;border-radius:10px;background:#01196f;color:#fff;font:600 16px sans-serif;cursor:pointer';
  const timer = setInterval(collect, 1000);
  button.addEventListener('click', () => {
    collect();
    clearInterval(timer);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify([...posts.values()], null, 2)], { type: 'application/json' }));
    link.download = 'vsc-posts.json';
    link.click();
    button.remove();
  });
  document.body.append(button);
  collect();
})();
