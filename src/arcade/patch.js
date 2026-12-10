// Patch Panel: a cable-rotation puzzle. The core switch sits on the left; every
// other tile is a run of cable or a server at the end of one. Turn tiles until
// every server is patched back to the switch with no loose ends. Five boards a
// run, each a different room, timed. Boards are random spanning trees, so every
// one has a solution. Later rooms add walls, locked tiles and cable bridges.
import { setup, W, H } from './kit.js';

// Each board is a room with its own shape and rules.
const ROOMS = [
    { name: 'Rack row' },
    { name: 'Two closets', wall: true },
    { name: 'Ring', ring: true, locked: 0.12 },
    { name: 'Crossover', bridges: 3, locked: 0.1 },
    { name: 'Data hall', scatter: 0.12, bridges: 2, locked: 0.12 },
];
const BOARDS = ROOMS.length;
// Per difficulty: grid size.
const SIZES = { easy: { cols: 6, rows: 4 }, normal: { cols: 8, rows: 5 }, hard: { cols: 10, rows: 6 } };
// Directions as bits: N=1, E=2, S=4, W=8.
const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]]; // dx, dy, bit, opposite bit
const cw = m => ((m << 1) | (m >> 3)) & 15;
const ccw = m => ((m >> 1) | ((m & 1) << 3)) & 15;
const pick = a => a[Math.random() * a.length | 0];

export function start() {
    const k = setup();
    const { C, px } = k;
    let S, cols = 8, rows = 5, TILE = 28;
    const ox = () => Math.round((W - cols * TILE) / 2), oy = () => Math.round((H - rows * TILE) / 2) + 6;

    // Bridges only survive when the tree happens to cross them both ways, so retry
    // until the room gets the bridges it promises (keeping the best try).
    function generate(b) {
        let best;
        for (let t = 0; t < 60; t++) {
            const g = attempt(b);
            if (!best || g.bridge.size > best.bridge.size) best = g;
            if (best.bridge.size >= (ROOMS[b].bridges || 0)) break;
        }
        return best;
    }
    // A random depth-first spanning tree from the switch over the room's open cells.
    // A bridge cell carries two cables that cross without joining, so the tree may
    // pass through it once each way.
    function attempt(b) {
        ({ cols, rows } = k.tune(SIZES));
        // Tiles as large as the screen allows, kept even so the cable sits centred.
        TILE = Math.floor(Math.min((W - 40) / cols, (H - 36) / rows) / 2) * 2;
        const room = ROOMS[b], n = cols * rows, src = (rows >> 1) * cols;
        const at = (x, y) => (x >= 0 && y >= 0 && x < cols && y < rows ? y * cols + x : -1);
        const hole = new Array(n).fill(false);
        if (room.wall) { const wx = cols >> 1, door = Math.random() * rows | 0; for (let y = 0; y < rows; y++) if (y !== door) hole[at(wx, y)] = true; }
        if (room.ring) for (let y = 1; y < rows - 1; y++) for (let x = 2; x < cols - 2; x++) hole[at(x, y)] = true;
        if (room.scatter) for (let i = 0; i < n; i++) if (i % cols > 1 && Math.random() < room.scatter) hole[i] = true;
        const bridge = new Set();
        for (let tries = 0; bridge.size < (room.bridges || 0) && tries < 200; tries++) {
            const x = 1 + (Math.random() * (cols - 2) | 0), y = 1 + (Math.random() * (rows - 2) | 0), i = at(x, y);
            const around = DIRS.map(([dx, dy]) => at(x + dx, y + dy));
            if (i === src || hole[i] || around.some(j => hole[j] || bridge.has(j) || j === src)) continue;
            bridge.add(i);
        }

        const sol = new Array(n).fill(0), seen = new Array(n).fill(false), used = {};
        const stack = [src]; seen[src] = true;
        while (stack.length) {
            const i = stack[stack.length - 1], x = i % cols, y = i / cols | 0, next = [];
            for (const d of DIRS) {
                const j = at(x + d[0], y + d[1]);
                if (j < 0 || hole[j]) continue;
                if (bridge.has(j)) {
                    const axis = d[0] ? 'h' : 'v', j2 = at(x + 2 * d[0], y + 2 * d[1]);
                    if (used[j + axis] || j2 < 0 || hole[j2] || bridge.has(j2) || seen[j2]) continue;
                    next.push({ d, j, j2, axis });
                } else if (!seen[j]) next.push({ d, j });
            }
            if (!next.length) { stack.pop(); continue; }
            const { d, j, j2, axis } = pick(next);
            sol[i] |= d[2];
            if (j2 != null) { sol[j] |= d[2] | d[3]; sol[j2] |= d[3]; used[j + axis] = true; seen[j2] = true; stack.push(j2); }
            else { sol[j] |= d[3]; seen[j] = true; stack.push(j); }
        }
        // A bridge crossed only one way becomes a plain straight; anything unreached is a wall.
        for (const i of bridge) if (sol[i] !== 15) { bridge.delete(i); if (!sol[i]) hole[i] = true; }
        for (let i = 0; i < n; i++) if (!seen[i] && !bridge.has(i) && !sol[i]) hole[i] = true;

        const locked = sol.map((m, i) => !!room.locked && i !== src && m && !bridge.has(i) && Math.random() < room.locked);
        const spin = (m, i) => { if (locked[i] || bridge.has(i) || !m) return m; for (let t = Math.random() * 4 | 0; t > 0; t--) m = cw(m); return m; };
        const board = { sol, src, hole, bridge, locked, name: room.name };
        do board.tiles = sol.map(spin);
        while (solved(board, board.tiles));
        return board;
    }

    // Walk from the switch along matched cable. A bridge passes a cable straight
    // through, so it is lit one axis at a time.
    function walk(B, tiles) {
        const lit = new Set([B.src]), axes = new Set(), queue = [[B.src, null]];
        let loose = false;
        while (queue.length) {
            const [i, through] = queue.shift(), x = i % cols, y = i / cols | 0;
            for (const d of through ? [through] : DIRS) {
                const [dx, dy, bit, opp] = d;
                if (!(tiles[i] & bit)) continue;
                const nx = x + dx, ny = y + dy, j = ny * cols + nx;
                if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || B.hole[j] || !(tiles[j] & opp)) { loose = true; continue; }
                if (B.bridge.has(j)) { const key = j + (dx ? 'h' : 'v'); if (!axes.has(key)) { axes.add(key); queue.push([j, d]); } }
                else if (!lit.has(j)) { lit.add(j); queue.push([j, null]); }
            }
        }
        return { lit, axes, loose };
    }
    const cells = B => B.hole.filter(h => !h).length;
    const patched = (B, w) => w.lit.size + [...B.bridge].filter(i => w.axes.has(i + 'h') && w.axes.has(i + 'v')).length;
    const solved = (B, tiles) => { const w = walk(B, tiles); return !w.loose && patched(B, w) === cells(B); };

    function reset() {
        S = { mode: 'ready', board: 0, t: 0, moves: 0, flash: 0, nope: 0 };
        S.B = generate(0); S.cursor = S.B.src;
        hud();
    }
    function next() {
        S.board++;
        if (S.board >= BOARDS) return over();
        S.B = generate(S.board); S.cursor = S.B.src; S.flash = 1.2;
        k.say(`Board ${S.board + 1} of ${BOARDS}: ${S.B.name}`);
        hud();
    }
    function hud() {
        k.stat('board', `${Math.min(S.board + 1, BOARDS)}/${BOARDS}`);
        k.stat('moves', S.moves);
        k.stat('time', `${Math.floor(S.t)}s`);
    }

    function turn(i, back) {
        const B = S.B;
        if (S.mode !== 'run' || S.flash > 0.6 || B.hole[i]) return;
        if (B.locked[i] || B.bridge.has(i)) { S.nope = 0.3; k.sfx.fail?.(); return; }
        // Cheat: a tile snaps straight to how it was wired.
        B.tiles[i] = k.cheat ? B.sol[i] : back ? ccw(B.tiles[i]) : cw(B.tiles[i]);
        S.moves++;
        k.sfx.move?.();
        if (solved(B, B.tiles)) { k.sfx.fixed?.(); next(); }
        hud();
    }

    function over() {
        S.mode = 'over';
        const t = Math.floor(S.t);
        const isBest = k.best('patch.best', t, true);
        if (isBest) k.stat('best', `${t}s`);
        k.sfx.trophy?.();
        k.overlay('Everything patched', t < BOARDS * 20 ? 'Tidy cabling' : 'All servers up',
            `${BOARDS} rooms in ${t} s with ${S.moves} turns.${isBest ? ' New best.' : ''}${k.cheatNote()}`, 'New boards');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        const B = S.B, X = ox(), Y = oy(), w = walk(B, B.tiles);
        for (let i = 0; i < B.tiles.length; i++) {
            const x = X + (i % cols) * TILE, y = Y + (i / cols | 0) * TILE, m = B.tiles[i];
            const cx = x + TILE / 2, cy = y + TILE / 2;
            if (B.hole[i]) { px(cx - 1, cy - 1, 2, 2, C.line); continue; }
            px(x + 1, y + 1, TILE - 2, TILE - 2, C.surface);
            if (B.bridge.has(i)) {
                const v = w.axes.has(i + 'v') ? C.gold : C.text3, h = w.axes.has(i + 'h') ? C.gold : C.text3;
                px(cx - 1, y, 2, TILE, v);
                px(x, cy - 1, TILE, 2, h);
                px(cx - 3, cy - 3, 6, 1, C.surface); px(cx - 3, cy + 2, 6, 1, C.surface);
                px(cx - 1, cy - 2, 2, 4, v);
                continue;
            }
            const on = w.lit.has(i), c = on ? C.gold : C.text3;
            if (m & 1) px(cx - 1, y, 2, TILE / 2, c);
            if (m & 4) px(cx - 1, cy, 2, TILE / 2, c);
            if (m & 8) px(x, cy - 1, TILE / 2, 2, c);
            if (m & 2) px(cx, cy - 1, TILE / 2, 2, c);
            if (i === B.src) { px(cx - 6, cy - 4, 12, 8, C.text); for (let p = 0; p < 4; p++) px(cx - 5 + p * 3, cy - 1, 2, 2, C.bg); }
            else if ([1, 2, 4, 8].includes(m)) { px(cx - 4, cy - 4, 8, 8, on ? C.text : C.surface2); px(cx - 2, cy - 2, 2, 1, on ? C.ok : C.text3); }
            else px(cx - 1, cy - 1, 2, 2, c);
            // Locked tiles get corner brackets: they are already right and do not turn.
            if (B.locked[i]) [[x + 2, y + 2], [x + TILE - 5, y + 2], [x + 2, y + TILE - 3], [x + TILE - 5, y + TILE - 3]].forEach(([a, b2]) => px(a, b2, 3, 1, C.text2));
        }
        if (S.mode === 'run') {
            const x = X + (S.cursor % cols) * TILE, y = Y + (S.cursor / cols | 0) * TILE, c = S.nope > 0 ? C.bad : C.text;
            px(x, y, TILE, 1, c); px(x, y + TILE - 1, TILE, 1, c); px(x, y, 1, TILE, c); px(x + TILE - 1, y, 1, TILE, c);
        }
        k.text(`${Math.min(S.board + 1, BOARDS)}/${BOARDS} ${B.name}`, X, 9, S.flash > 0 ? C.gold : C.text3, 'left');
        k.text(`${patched(B, w)}/${cells(B)} patched`, X + cols * TILE, 9, C.text3, 'right');
    }

    k.loop(dt => {
        if (S.mode === 'run') {
            S.t += dt;
            if (S.flash > 0) S.flash -= dt;
            if (S.nope > 0) S.nope -= dt;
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
