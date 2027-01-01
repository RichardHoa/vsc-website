# vsc-website

Website of the Vietnam Studies Center, Fulbright University Vietnam. Plain HTML, CSS and JavaScript, generated from the center's Facebook posts by small Node.js scripts.

## Structure

```
content/          what you edit
  site.json       site address, contact details, topics
  pages/          text of fixed pages
  posts/          one folder per post: post.json, text.txt, images/
templates/        HTML templates
assets/           CSS, JS, fonts, logo
scripts/          import, build and preview scripts
samples/posts/    placeholder posts, used only in the preview
tests/
site/             generated website (not in Git, never edit by hand)
```

## Commands

Requires Node.js 22 or newer. Run `npm install` once.

| Command | Purpose |
|---|---|
| `npm run dev` | Preview with sample posts at http://localhost:4173. Run again after each change. |
| `npm run import -- <folder>` | Import an unzipped Facebook Page export (JSON format) |
| `npm run samples -- <file>` | Replace the preview's sample posts (see below) |
| `npm run build` | Generate `site/` |
| `npm test` | Run the tests |

Before the first `npm run build`, set `url` in `content/site.json`.

## Adding posts

1. Ask someone with full control of the Facebook Page to download its information: **JSON** format, high photo quality, full date range.
2. Unzip it into `export/` (ignored by Git) and run `npm run import -- export`.
3. Review the new folders in `content/posts/`. Importing a newer export later adds new posts and never changes existing ones.

Fields to review in `post.json`:

| Field | Meaning |
|---|---|
| `title`, `description` | Shown in search results. The title is drafted from the first line; an empty description uses the start of the text. |
| `slug` | Page address. Don't change it after publishing. |
| `topic` | `su-kien`, `nghien-cuu`, `van-hoa` or `tin-tuc` |
| `page` | `true` gives the post its own page, `false` shows it only in the archive |
| `hidden` | `true` removes the post from the site. Use this instead of deleting the folder, or the next import adds it again. |
| `facebookUrl` | Link to the original post |
| `images[].alt` | Description of the image for screen readers and search engines |

## Realistic sample posts

To preview the design with a few real posts before the export arrives, paste `scripts/browser/collect-visible-posts.js` into the browser console on the Facebook Page, scroll by hand, and press the button it adds. Then run `npm run samples -- ~/Downloads/vsc-posts.json` soon after, because the image links expire. Sample dates are invented, and samples are never published.

## Publishing on Cloudflare Pages

Connect the GitHub repo and set the build command to `npm run build` and the output directory to `site`.
