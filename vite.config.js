import { defineConfig } from 'vite';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDevlog } from './scripts/devlog.mjs';

const root = import.meta.dirname;

// <!--#include name--> pulls in partials/name.html (shared nav, generated devlog list).
const includes = {
    name: 'html-includes',
    transformIndexHtml: html => html
        .replace(/<!--#include ([\w-]+)-->/g, (_, name) => readFileSync(resolve(root, 'partials', `${name}.html`), 'utf8'))
        // Apply the saved skin before first paint, so there is no flash of the default palette,
        // and keep the arcade's pages hidden until the code has been entered.
        .replace('</head>', `    <script>try{var d=document.documentElement,k=JSON.parse(localStorage.getItem('cw.skin'));if(k&&k!=='default')d.classList.add('skin-'+k);var a=JSON.parse(localStorage.getItem('cw.ach'))||[];if(a.indexOf('konami')<0)d.classList.add('arcade-locked')}catch(e){document.documentElement.classList.add('arcade-locked')}</script>\n</head>`),
};

// Dev only: regenerate the devlog when a post changes, then reload.
const devlogWatch = {
    name: 'devlog-watch',
    apply: 'serve',
    configureServer(server) {
        // Regenerate on every devlog request, so draft pages exist even after a build cleared them.
        server.middlewares.use((req, res, next) => {
            if (/^\/(devlog\/|index\.html|$|\?)/.test(req.url)) {
                try { buildDevlog(root, { drafts: true }); } catch (e) { console.error(e.message); }
            }
            next();
        });
        server.watcher.add(resolve(root, 'devlog/posts'));
        server.watcher.on('all', (_, file) => {
            if (!file.endsWith('.md') || !file.includes('devlog/posts')) return;
            try { buildDevlog(root, { drafts: true }); } catch (e) { console.error(e.message); }
            server.ws.send({ type: 'full-reload' });
        });
    },
};

// Dev only: tools/og.html POSTs its canvas here to write public/og.png.
const saveOg = {
    name: 'save-og',
    apply: 'serve',
    configureServer(server) {
        server.middlewares.use('/__save-og', (req, res) => {
            if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
            const chunks = [];
            req.on('data', c => chunks.push(c));
            req.on('end', () => {
                writeFileSync(resolve(root, 'public/og.png'), Buffer.concat(chunks));
                res.end('saved');
            });
        });
    },
};

export default defineConfig(({ command }) => {
    buildDevlog(root, { drafts: command === 'serve' });

    // Every .html page (outside node_modules, dist, partials, tools) is a build entry.
    const pages = globSync('**/*.html', {
        exclude: f => ['node_modules', 'dist', 'partials', 'tools'].includes(f),
    });

    return {
        plugins: [includes, devlogWatch, saveOg],
        build: {
            chunkSizeWarningLimit: 600, // three.js, loaded lazily on the home page only
            rolldownOptions: {
                input: Object.fromEntries(pages.map(p => [p.replace(/\.html$/, ''), resolve(root, p)])),
            },
        },
    };
});
