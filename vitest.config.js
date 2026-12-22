import { defineConfig } from 'vitest/config';

// Separate from vite.config.js, which regenerates the devlog in the working tree on load.
export default defineConfig({
    test: {
        include: ['test/**/*.test.js'],
        // Unit coverage is the build scripts; the pages and games are covered by e2e/. Floors sit just under today's numbers: raise them as tests grow, never lower them
        coverage: {
            provider: 'v8',
            include: ['scripts/**'],
            reporter: ['text-summary', 'html'],
            thresholds: { lines: 12, statements: 11, functions: 14, branches: 11 },
        },
    },
});
