// Shared entry for every page: self-hosted fonts, styles, behaviour.
import '@fontsource/vt323/400.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import './site.css';
import './site.js';

// The 3D rack only loads where there is a stage for it.
if (document.querySelector('[data-rack]')) {
    import('./boot.js').then(m => m.boot(document.querySelector('[data-rack]')));
    const load = () => import('./rack.js');
    const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 1500 }) : setTimeout(load, 200));
    document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true });
}

// 3D models on quest pages: the capstone boards and the gyro remote.
const model = document.querySelector('[data-model]');
if (model) {
    const MODELS = { pcb: () => import('./pcb.js'), remote: () => import('./remote.js') };
    MODELS[model.dataset.model]?.().then(m => m.start(model)).catch(err => {
        console.warn('3D model unavailable', err);
        model.querySelector('.rack-fallback')?.removeAttribute('hidden');
    });
}

// Filing Late studio list: opens with its own code (see scripts/filing-late.mjs).
const vault = document.querySelector('[data-vault]');
if (vault) import('./vault.js').then(m => m.start(vault));

const portrait = document.querySelector('[data-portrait]');
if (portrait) import('./portrait.js').then(m => m.pixelate(portrait));

document.querySelector('[data-print]')?.addEventListener('click', () => window.print());

// Arcade: each game page names its game; only that game's code loads.
const GAMES = {
    snake: () => import('./arcade/snake.js').then(m => m.start()),
    stack: () => import('./arcade/stack.js').then(m => m.start()),
    sweep: () => import('./arcade/sweep.js').then(m => m.start()),
    ports: () => import('./arcade/ports.js').then(m => m.start()),
    ping: () => import('./arcade/ping.js').then(m => m.start()),
    cache: () => import('./arcade/cache.js').then(m => m.start()),
    ddos: () => import('./arcade/ddos.js').then(m => m.start()),
    patch: () => import('./arcade/patch.js').then(m => m.start()),
    blink: () => import('./arcade/blink.js').then(m => m.start()),
    runner: () => import('./arcade/runner.js').then(m => m.start()),
    typing: () => import('./arcade/typing.js').then(m => m.start()),
    climb: () => import('./arcade/climb.js').then(m => m.start()),
    swarm: () => import('./arcade/swarm.js').then(m => m.start()),
    hotfix: () => import('./arcade/hotfix.js').then(m => m.start()),
    daemons: () => import('./arcade/daemons.js').then(m => m.start()),
};
const startGame = () => GAMES[document.querySelector('[data-game]')?.dataset.game]?.();
// Locked until the Konami code: site.js fires cw:arcade-open when it is entered here.
if (document.documentElement.classList.contains('arcade-locked')) document.addEventListener('cw:arcade-open', startGame, { once: true });
else startGame();

// Arcade cabinets show saved bests.
document.querySelectorAll('[data-best]').forEach(el => {
    try {
        const v = JSON.parse(localStorage.getItem('cw.' + el.dataset.best));
        if (v != null) el.textContent = (el.dataset.prefix || '') + v + (el.dataset.unit || '');
    } catch {}
});
