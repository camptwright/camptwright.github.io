// Patch Panel: a cable-rotation puzzle. The core switch sits on the left; every
// other tile is a run of cable or a server at the end of one. Turn tiles until
// every server is patched back to the switch with no loose ends. Five boards a
// run, timed. Boards are random spanning trees, so every one has a solution.
import { setup, W, H } from './kit.js';

const BOARDS = 5;
// Per difficulty: grid size.
const SIZES = { easy: { cols: 6, rows: 4 }, normal: { cols: 8, rows: 5 }, hard: { cols: 10, rows: 6 } };
// Directions as bits: N=1, E=2, S=4, W=8.
const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]]; // dx, dy, bit, opposite bit
const cw = m => ((m << 1) | (m >> 3)) & 15;
const ccw = m => ((m >> 1) | ((m & 1) << 3)) & 15;

export function start() {
    const k = setup();
    const { C, px } = k;
    let S, cols = 8, rows = 5, TILE = 28;
    const ox = () => Math.round((W - cols * TILE) / 2), oy = () => Math.round((H - rows * TILE) / 2) + 6;

    // Random depth-first spanning tree from the switch: a solvable board.
    function generate() {
        ({ cols, rows } = k.tune(SIZES));
        // Tiles as large as the screen allows, kept even so the cable sits centred.
        TILE = Math.floor(Math.min((W - 40) / cols, (H - 36) / rows) / 2) * 2;
        const n = cols * rows, sol = new Array(n).fill(0), seen = new Array(n).fill(false);
        const src = (rows >> 1) * cols;
        const stack = [src]; seen[src] = true;
        while (stack.length) {
            const i = stack[stack.length - 1], x = i % cols, y = i / cols | 0;
            const next = DIRS.map(d => [x + d[0], y + d[1], d]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx]);
            if (!next.length) { stack.pop(); continue; }
            const [nx, ny, d] = next[Math.random() * next.length | 0], j = ny * cols + nx;
            sol[i] |= d[2]; sol[j] |= d[3]; seen[j] = true; stack.push(j);
        }
        let tiles;
        do tiles = sol.map(m => { let r = m; for (let t = Math.random() * 4 | 0; t > 0; t--) r = cw(r); return r; });
        while (solved(tiles, src));
        return { sol, tiles, src };
    }

    // Walk from the switch along matched cable. Solved when it reaches every tile with no loose end.
    function walk(tiles, src) {
        const lit = new Set([src]), queue = [src];
        let loose = false;
        while (queue.length) {
            const i = queue.shift(), x = i % cols, y = i / cols | 0;
            for (const [dx, dy, bit, opp] of DIRS) {
                if (!(tiles[i] & bit)) continue;
                const nx = x + dx, ny = y + dy, j = ny * cols + nx;
                if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || !(tiles[j] & opp)) { loose = true; continue; }
                if (!lit.has(j)) { lit.add(j); queue.push(j); }
            }
        }
        return { lit, loose };
    }
    const solved = (tiles, src) => { const w = walk(tiles, src); return !w.loose && w.lit.size === tiles.length; };

    function reset() {
        S = { mode: 'ready', board: 0, t: 0, moves: 0, cursor: 0, flash: 0, ...generate() };
        S.cursor = S.src;
        hud();
    }
    function next() {
        S.board++;
        if (S.board >= BOARDS) return over();
        Object.assign(S, generate(), { flash: 1.2 });
        S.cursor = S.src;
        k.say(`Board ${S.board + 1} of ${BOARDS}`);
        hud();
    }
    function hud() {
        k.stat('board', `${Math.min(S.board + 1, BOARDS)}/${BOARDS}`);
        k.stat('moves', S.moves);
        k.stat('time', `${Math.floor(S.t)}s`);
    }

    function turn(i, back) {
        if (S.mode !== 'run' || S.flash > 0.6) return;
        // Cheat: a tile snaps straight to how it was wired.
        S.tiles[i] = k.cheat ? S.sol[i] : back ? ccw(S.tiles[i]) : cw(S.tiles[i]);
        S.moves++;
        k.sfx.move?.();
        if (solved(S.tiles, S.src)) { k.sfx.fixed?.(); next(); }
        hud();
    }

    function over() {
        S.mode = 'over';
        const t = Math.floor(S.t);
        const isBest = k.best('patch.best', t, true);
        if (isBest) k.stat('best', `${t}s`);
        k.sfx.trophy?.();
        k.overlay('Everything patched', t < BOARDS * 20 ? 'Tidy cabling' : 'All servers up',
            `${BOARDS} boards in ${t} s with ${S.moves} turns.${isBest ? ' New best.' : ''}${k.cheatNote()}`, 'New boards');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        const X = ox(), Y = oy(), { lit } = walk(S.tiles, S.src);
        for (let i = 0; i < S.tiles.length; i++) {
            const x = X + (i % cols) * TILE, y = Y + (i / cols | 0) * TILE, m = S.tiles[i];
            const on = lit.has(i), c = on ? C.gold : C.text3, cx = x + TILE / 2, cy = y + TILE / 2;
            px(x + 1, y + 1, TILE - 2, TILE - 2, C.surface);
            if (m & 1) px(cx - 1, y, 2, TILE / 2, c);
            if (m & 4) px(cx - 1, cy, 2, TILE / 2, c);
            if (m & 8) px(x, cy - 1, TILE / 2, 2, c);
            if (m & 2) px(cx, cy - 1, TILE / 2, 2, c);
            if (i === S.src) { px(cx - 6, cy - 4, 12, 8, C.text); for (let p = 0; p < 4; p++) px(cx - 5 + p * 3, cy - 1, 2, 2, C.bg); }
            else if ([1, 2, 4, 8].includes(m)) { px(cx - 4, cy - 4, 8, 8, on ? C.text : C.surface2); px(cx - 2, cy - 2, 2, 1, on ? C.ok : C.text3); }
            else px(cx - 1, cy - 1, 2, 2, c);
        }
        if (S.mode === 'run') {
            const x = X + (S.cursor % cols) * TILE, y = Y + (S.cursor / cols | 0) * TILE;
            px(x, y, TILE, 1, C.text); px(x, y + TILE - 1, TILE, 1, C.text); px(x, y, 1, TILE, C.text); px(x + TILE - 1, y, 1, TILE, C.text);
        }
        k.text(`Board ${Math.min(S.board + 1, BOARDS)} of ${BOARDS}`, X, 9, S.flash > 0 ? C.gold : C.text3, 'left');
        k.text(`${lit.size}/${S.tiles.length} patched`, X + cols * TILE, 9, C.text3, 'right');
    }

    k.loop(dt => {
        if (S.mode === 'run') {
            S.t += dt;
            if (S.flash > 0) S.flash -= dt;
            k.stat('time', `${Math.floor(S.t)}s`);
        }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The cables can wait.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Wiring diagram', () => k.say('Cheat on: each tile snaps to its right turn'));

    const MOVE = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const m = MOVE[e.key];
        if (m && S.mode === 'run') {
            e.preventDefault();
            const x = Math.max(0, Math.min(cols - 1, S.cursor % cols + m[0])), y = Math.max(0, Math.min(rows - 1, (S.cursor / cols | 0) + m[1]));
            S.cursor = y * cols + x;
        } else if ((e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'q') && S.mode === 'run') {
            e.preventDefault(); turn(S.cursor, e.shiftKey || e.key === 'q');
        } else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    const tileAt = e => {
        const r = k.cv.getBoundingClientRect();
        const x = Math.floor(((e.clientX - r.left) / r.width * W - ox()) / TILE), y = Math.floor(((e.clientY - r.top) / r.height * H - oy()) / TILE);
        return x >= 0 && y >= 0 && x < cols && y < rows ? y * cols + x : -1;
    };
    k.cv.addEventListener('pointerdown', e => { const i = tileAt(e); if (i < 0) return; S.cursor = i; turn(i, e.button === 2); });
    k.cv.addEventListener('contextmenu', e => e.preventDefault());

    k.difficulty('patch', () => { reset(); const b = k.bestOf('patch.best', null); k.stat('best', b == null ? '–' : `${b}s`); });
    reset();
    const b = k.bestOf('patch.best', null);
    k.stat('best', b == null ? '–' : `${b}s`);
}
