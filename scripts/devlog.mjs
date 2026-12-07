// Devlog generator: devlog/posts/*.md -> devlog/<slug>.html, the home-page list
// (partials/devlog-list.html) and public/feed.xml. Run by vite.config.js before
// pages are collected, so generated posts become build entries.
//
// Front matter (between --- lines):
//   title:   The tunnel that only returned 502s
//   tag:     Incident | Build | Bug
//   state:   planned | draft | published
//   date:    2026-12-10            (shown once published)
//   summary: One sentence for the list and the feed.
//
// planned and draft posts are listed on the home page without a link.
// Draft posts also get a page in `npm run dev` (with a banner), never in the build.

import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { marked } from 'marked';

const SITE = 'https://camptwright.github.io';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function parse(file) {
    const raw = readFileSync(file, 'utf8');
    const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!m) throw new Error(`${file}: missing front matter`);
    const meta = Object.fromEntries(m[1].split('\n').filter(l => l.includes(':')).map(l => {
        const i = l.indexOf(':');
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }));
    for (const k of ['title', 'tag', 'state', 'summary']) if (!meta[k]) throw new Error(`${file}: missing ${k}`);
    if (meta.state === 'published' && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date || '')) throw new Error(`${file}: published posts need date: YYYY-MM-DD`);
    return { ...meta, slug: basename(file, '.md'), body: m[2] };
}

const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function page(p, isDraft) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(p.title)} | Devlog | Campbell Wright</title>
    <meta name="description" content="${esc(p.summary)}">
    <link rel="canonical" href="${SITE}/devlog/${p.slug}.html">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${esc(p.title)}">
    <meta property="og:description" content="${esc(p.summary)}">
    <meta property="og:image" content="${SITE}/og.png">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="alternate" type="application/rss+xml" title="Campbell Wright devlog" href="/feed.xml">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <meta name="theme-color" content="#0c0d0b">${isDraft ? '\n    <meta name="robots" content="noindex">' : ''}
</head>
<body>
    <a class="skip-link" href="#main">Skip to content</a>

    <!--#include nav-->

    <main id="main" class="quest-page post-page">
        <a class="crumb" href="/#devlog">◂ Devlog</a>
        ${isDraft ? '<p class="draft-banner">Draft, only visible in npm run dev</p>' : ''}
        <header class="post-head">
            <p class="quest-kind"><span>${esc(p.tag)}</span>${p.date ? `<time datetime="${p.date}">${fmtDate(p.date)}</time>` : ''}</p>
            <h1>${esc(p.title)}</h1>
            <p class="lede">${esc(p.summary)}</p>
        </header>
        <article class="post">
${marked.parse(p.body)}
        </article>
        <p class="crumb" data-quest-end>End of entry. <a href="/#devlog">Back to the devlog ▸</a></p>
    </main>

    <script type="module" src="/src/main.js"></script>
</body>
</html>
`;
}

export function buildDevlog(root, { drafts = false } = {}) {
    const dir = resolve(root, 'devlog/posts');
    mkdirSync(dir, { recursive: true });
    // Clear pages from earlier runs, so a draft page from dev never reaches a build.
    for (const f of readdirSync(resolve(root, 'devlog'))) if (f.endsWith('.html')) rmSync(resolve(root, 'devlog', f));

    const posts = readdirSync(dir).filter(f => f.endsWith('.md')).map(f => parse(resolve(dir, f)));

    // Newest published first, then drafts, then planned.
    const rank = { published: 0, draft: 1, planned: 2 };
    posts.sort((a, b) => (rank[a.state] - rank[b.state]) || (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title));

    for (const p of posts) {
        const show = p.state === 'published' || (drafts && p.state === 'draft');
        if (show) writeFileSync(resolve(root, `devlog/${p.slug}.html`), page(p, p.state !== 'published'));
    }

    const items = posts.map(p => {
        const linked = p.state === 'published' || (drafts && p.state === 'draft');
        const title = linked ? `<a href="/devlog/${p.slug}.html">${esc(p.title)}</a>` : esc(p.title);
        const state = p.state === 'published' ? `<time datetime="${p.date}">${fmtDate(p.date)}</time>` : (p.state === 'draft' ? 'Drafting' : 'Planned');
        return `                <li><span class="tag">${esc(p.tag)}</span><div><h3>${title}</h3><p>${esc(p.summary)}</p></div><span class="state">${state}</span></li>`;
    });
    writeFileSync(resolve(root, 'partials/devlog-list.html'), `<ul class="devlog">\n${items.join('\n')}\n            </ul>\n`);

    const published = posts.filter(p => p.state === 'published');
    const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>Campbell Wright devlog</title>
  <link>${SITE}/#devlog</link>
  <description>Builds, bugs and incidents from my projects and homelab.</description>
${published.map(p => `  <item>
    <title>${esc(p.title)}</title>
    <link>${SITE}/devlog/${p.slug}.html</link>
    <guid>${SITE}/devlog/${p.slug}.html</guid>
    <pubDate>${new Date(p.date + 'T12:00:00Z').toUTCString()}</pubDate>
    <description>${esc(p.summary)}</description>
  </item>`).join('\n')}
</channel>
</rss>
`;
    writeFileSync(resolve(root, 'public/feed.xml'), feed);
    return posts;
}
