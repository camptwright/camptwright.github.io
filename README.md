# Campbell Wright - Portfolio Website

Live at [camptwright.github.io](https://camptwright.github.io). Built with Vite, plain HTML/CSS/JS and three.js.

## Develop

```sh
npm install
npm run dev       # http://localhost:5173
npm run build     # writes dist/
npm run preview   # serves dist/
```

Pushing to `main` builds and deploys through `.github/workflows/deploy.yml` (GitHub Pages).

## Layout

| Path | What |
|---|---|
| `index.html` | Home: title screen, file select, quest log, skill tree, devlog, contact |
| `resume.html` | Résumé as a printable character sheet |
| `quests/*.html` | One page per main project |
| `404.html` | "Connection lost" |
| `projects.html`, `contact.html` | Redirects to the home page sections (old URLs) |
| `partials/nav.html` | Shared nav, inserted with `<!--#include nav-->` at build time |
| `arcade.html`, `games/*.html` | The arcade: fifteen games, each with Easy, Normal and Hard (`src/arcade/`; `kit.js` holds the shared plumbing and the touch pad). Locked until the Konami code is entered on any page; not in the sitemap and marked noindex |
| `devlog/posts/` | Devlog posts in Markdown (see below) |
| `scripts/devlog.mjs` | Builds devlog pages, list and RSS feed |
| `scripts/pcb.mjs` | Turns a KiCad `.kicad_pcb` into `public/models/*.json` for the 3D board viewer: `node scripts/pcb.mjs board.kicad_pcb public/models/name.json` |
| `scripts/filing-late.mjs` | Builds the encrypted Filing Late asset list behind the studio code on `quests/filing-late.html`. Pull the game repo, then `FL_CODE='the code' node scripts/filing-late.mjs ../filing-late`. Only the ciphertext (`public/vault/filing-late.json`) is committed; the code is never stored. |
| `src/vault.js` | Decrypts and shows that list in the browser (PBKDF2 + AES-GCM), with a filter. |
| `src/` | `main.js` (entry), `site.css`, `site.js` (achievements, skins, sound, Konami), `rack.js` (3D rack), `boot.js` (rack boot screen), `viewer.js` + `pcb.js` + `remote.js` (3D models on quest pages), `portrait.js`, `arcade/` (kit + games) |
| `public/` | Copied as-is: `models/` (board JSON), PDF, headshot, favicon, `og.png`, robots, sitemap |
| `tools/og.html` | Dev-only generator for `public/og.png` (open it under `npm run dev`, click Save) |
| `tools/boot.html` | Dev-only preview of the rack boot screen, with replay and skin picker |

New pages: add the `.html` file anywhere (outside `partials/` and `tools/`) and it becomes a build entry.

## Devlog

Posts live in `devlog/posts/*.md`. Front matter:

```
---
title: The tunnel that only returned 502s
tag: Incident
state: draft          # planned | draft | published
date: 2026-12-10      # required once published
summary: One sentence for the list and the feed.
---
```

`planned` and `draft` posts show on the home page without a link. Drafts get a page (with a banner)
only under `npm run dev`. Set `state: published` and a `date` to publish: the build writes
`devlog/<slug>.html`, the home-page list and `public/feed.xml` (all generated, not committed).
Add published posts to `public/sitemap.xml` by hand.

## Contact

- **Email**: camptwright@gmail.com
- **LinkedIn**: [https://www.linkedin.com/in/campbell-wright/](https://www.linkedin.com/in/campbell-wright/)
- **GitHub**: [https://github.com/camptwright](https://github.com/camptwright)
