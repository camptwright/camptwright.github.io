// Cache Hit: a memory game. 24 cache lines hold 12 pairs of keys. Flip two;
// a match is a hit and stays warm, anything else is a miss. Clear it in 10 misses
// or fewer for the achievement. Real buttons, so it works with a keyboard.
import { setup } from './kit.js';

const ALL_KEYS = ['adjutant', 'grafana', 'jellyfin', 'kuma', 'ntfy', 'beszel', 'miniflux', 'postgres', 'redis', 'docker', 'tunnel', 'wellthread', 'loki', 'caddy', 'nginx'];
// Per difficulty: the grid, and the misses that still count as a warm cache.
const SIZES = { easy: { cols: 4, rows: 4, warm: 6 }, normal: { cols: 6, rows: 4, warm: 10 }, hard: { cols: 6, rows: 5, warm: 14 } };
let COLS = 6, ROWS = 4;

export function start() {
    const k = setup();
    const board = document.querySelector('[data-g="board"]');
    let S, cells = [], timer = 0;

    function build() {
        ({ cols: COLS, rows: ROWS } = k.tune(SIZES));
        board.style.setProperty('--cols', COLS);
        board.innerHTML = '';
        cells = [];
        for (let y = 0; y < ROWS; y++) {
            const row = document.createElement('div');
            row.setAttribute('role', 'row');
            for (let x = 0; x < COLS; x++) {
                const i = y * COLS + x;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'card';
                b.setAttribute('role', 'gridcell');
                b.tabIndex = -1;
                b.addEventListener('click', () => { focusCell(i); flip(i); });
                row.appendChild(b);
                cells.push(b);
            }
            board.appendChild(row);
        }
    }

    function reset() {
        const KEYS = ALL_KEYS.slice(0, COLS * ROWS / 2);
        const deck = [...KEYS, ...KEYS].sort(() => Math.random() - 0.5);
        S = { mode: 'ready', deck, up: [], done: new Array(deck.length).fill(false), misses: 0, t: 0, lock: false, peek: false, cursor: S?.cursor ?? 0 };
        cells.forEach((_, i) => paint(i));
        hud();
    }

    function paint(i) {
        const b = cells[i], shown = S.done[i] || S.up.includes(i) || S.peek;
        b.classList.toggle('up', shown);
        b.classList.toggle('done', S.done[i]);
        b.textContent = shown ? S.deck[i] : '';
        b.setAttribute('aria-label', `Line ${i + 1}: ${S.done[i] ? `${S.deck[i]}, matched` : shown ? S.deck[i] : 'cold'}`);
        b.tabIndex = i === S.cursor ? 0 : -1;
    }

    function focusCell(i) {
        cells[S.cursor].tabIndex = -1;
        S.cursor = i;
        cells[i].tabIndex = 0;
        cells[i].focus();
    }

    function flip(i) {
        if (S.mode !== 'run' || S.lock || S.done[i] || S.up.includes(i)) return;
        S.up.push(i);
        paint(i);
        k.sfx.move?.();
        k.say(S.deck[i]);
        if (S.up.length < 2) return;
        const [a, b] = S.up;
        if (S.deck[a] === S.deck[b]) {
            S.done[a] = S.done[b] = true;
            S.up = [];
            paint(a); paint(b);
            k.sfx.fixed?.();
            k.say(`Hit: ${S.deck[a]}`);
            if (S.done.every(Boolean)) over();
        } else {
            S.misses++;
            S.lock = true;
            k.say('Miss');
            setTimeout(() => { S.up = []; S.lock = false; paint(a); paint(b); }, 750);
        }
        hud();
    }

    function hud() {
        k.stat('misses', S.misses);
        k.stat('time', `${Math.floor(S.t)}s`);
    }

    function over() {
        S.mode = 'over';
        const t = Math.floor(S.t);
        const warm = k.tune(SIZES).warm;
        if (S.misses <= warm) k.unlock('warmcache');
        if (k.best('cache.best', S.misses, true)) k.stat('best', S.misses);
        k.sfx.trophy?.();
        k.overlay('All keys cached', S.misses <= warm ? 'Warm cache' : 'Cache filled',
            `${S.misses} misses in ${t} s. ${S.misses <= warm ? '' : `${warm} or fewer is a warm cache.`}${k.cheatNote()}`, 'Flush and refill');
    }

    board.addEventListener('keydown', e => {
        const i = S.cursor, x = i % COLS, y = i / COLS | 0;
        const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!m) return;
        e.preventDefault();
        const nx = Math.min(COLS - 1, Math.max(0, x + m[0])), ny = Math.min(ROWS - 1, Math.max(0, y + m[1]));
        focusCell(ny * COLS + nx);
    });

    k.loop(dt => {
        if (S.mode === 'run') { S.t += dt; if ((timer += dt) > 0.25) { timer = 0; hud(); } }
    });

    k.onGo = () => { reset(); S.mode = 'run'; k.hide(); focusCell(S.cursor); k.sfx.select?.(); };
    k.onCheat('Prefetch', () => {
        S.peek = true; cells.forEach((_, i) => paint(i));
        setTimeout(() => { S.peek = false; cells.forEach((_, i) => paint(i)); }, 1800);
    });

    k.difficulty('cache', () => { S.cursor = 0; build(); reset(); k.stat('best', k.bestOf('cache.best')); });
    build();
    reset();
    k.stat('best', k.bestOf('cache.best'));
}
