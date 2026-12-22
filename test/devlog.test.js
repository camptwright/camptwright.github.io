import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { buildDevlog } from '../scripts/devlog.mjs';

let root;
const post = (slug, meta, body = 'Body text') =>
    writeFileSync(
        join(root, 'devlog/posts', `${slug}.md`),
        `---\n${Object.entries(meta)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')}\n---\n${body}\n`
    );

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'devlog-'));
    for (const d of ['devlog/posts', 'partials', 'public']) mkdirSync(join(root, d), { recursive: true });
});

test('published posts get a page and a feed entry; drafts and planned posts do not', () => {
    post('old', { title: 'Old', tag: 'Build', state: 'published', date: '2026-01-02', summary: 'First' });
    post('new', { title: 'A <b> & "c"', tag: 'Bug', state: 'published', date: '2026-03-04', summary: 'Second' });
    post('wip', { title: 'Wip', tag: 'Build', state: 'draft', summary: 'Soon' });
    post('idea', { title: 'Idea', tag: 'Build', state: 'planned', summary: 'Later' });

    expect(buildDevlog(root).map(p => p.slug)).toEqual(['new', 'old', 'wip', 'idea']);
    expect(existsSync(join(root, 'devlog/new.html'))).toBe(true);
    expect(existsSync(join(root, 'devlog/wip.html'))).toBe(false);

    const feed = readFileSync(join(root, 'public/feed.xml'), 'utf8');
    expect(feed).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot;</title>');
    expect(feed).not.toContain('Wip');
    const list = readFileSync(join(root, 'partials/devlog-list.html'), 'utf8');
    expect(list).toContain('<h3>Wip</h3>');
    expect(list).not.toContain('href="/devlog/wip.html"');
});

test('dev mode gives drafts a page, and a later build removes it', () => {
    post('wip', { title: 'Wip', tag: 'Build', state: 'draft', summary: 'Soon' });
    buildDevlog(root, { drafts: true });
    expect(existsSync(join(root, 'devlog/wip.html'))).toBe(true);
    buildDevlog(root);
    expect(existsSync(join(root, 'devlog/wip.html'))).toBe(false);
});

test('a published post without a date is rejected', () => {
    post('bad', { title: 'Bad', tag: 'Bug', state: 'published', summary: 'No date' });
    expect(() => buildDevlog(root)).toThrow(/need date/);
});
