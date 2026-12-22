import { readdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Every built page, found the way vite.config.js finds them, so a new page is tested without editing this list.
const inDir = d =>
    readdirSync(d)
        .filter(f => f.endsWith('.html'))
        .map(f => `/${d}/${f}`);
const pages = ['/', '/projects.html', '/resume.html', '/contact.html', '/arcade.html', '/404.html', ...inDir('quests'), ...inDir('games')];

// Same clock, same "random" sequence and the arcade already unlocked, so pages screenshot identically.
test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));
    await page.addInitScript(() => {
        let seed = 42;
        Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
        localStorage.setItem('cw.ach', JSON.stringify(['konami']));
    });
});

for (const path of pages) {
    test(`${path} renders, passes axe and matches its screenshot`, async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(path);
        await expect(page.locator('body')).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.length}`)).toEqual(
            []
        );
        // Canvases (three.js, the games) animate on their own clock, so they are masked out
        await expect(page).toHaveScreenshot(
            `${
                path === '/'
                    ? 'home'
                    : path
                          .slice(1)
                          .replace(/\.html$/, '')
                          .replace(/\W+/g, '-')
            }.png`,
            {
                fullPage: true,
                mask: [page.locator('canvas')],
            }
        );
        expect(errors).toEqual([]);
    });
}
