// Hotfix: a side-scrolling platformer in three worlds of four levels. Run, jump and stomp
// through frontends, backends, clouds and the legacy core; grab coffee to grow, the linter
// to throw lint, root access for a few invincible seconds. Pipes lead to bonus rooms, a
// warp zone hides above 1-2, and each world ends on a bridge with the monolith on it.
import { setup, W, H } from './kit.js';
import { music, blip, crunch } from './chip.js';
import { LEVELS, ROOMS, assemble } from './hotfix-levels.js';
import { art } from './hotfix-art.js';

const TILE = 10, ROWS = 18;
const SOLID = new Set('#B?CSMXu[]{}ve>-TtYFQ_c');
// Per difficulty: lives, enemy speed, clock.
const TUNE = { easy: { lives: 5, foe: 0.8, time: 1.3 }, normal: { lives: 3, foe: 1, time: 1 }, hard: { lives: 2, foe: 1.2, time: 0.8 } };
// Pixels per second. Hold run for the higher top speed; hold jump to go higher.
const WALK = 62, RUN = 100, ACC = 300, SKID = 700, FRIC = 260, AIR = 220, GH = 450, GL = 1000, FALL = 300, GRAV = 900;
const CHAIN = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000];
const SIZE = { bug: [10, 8], worm: [10, 12], seg: [10, 10], reviewer: [10, 14], bubble: [8, 8], boss: [20, 22] };
const SPEED = { bug: 26, worm: 24, seg: 22, reviewer: 0, bubble: 0, boss: 0 };

const SONGS = {
    over: { bpm: 150, root: 60, scale: 'major', prog: [0, 5, 3, 4], seed: 11, bass: 'drive', arp: 1, drums: 'rock' },
    under: { bpm: 116, root: 57, scale: 'dorian', prog: [0, 0, 3, 4], seed: 5, bass: 'walk', drums: 'hat' },
    sky: { bpm: 136, root: 62, scale: 'mixo', prog: [0, 6, 3, 4], seed: 23, bass: 'march', arp: 1, drums: 'rock' },
    castle: { bpm: 104, root: 52, scale: 'phryg', prog: [0, 1, 0, 6], seed: 31, bass: 'drive' },
    star: { bpm: 200, root: 65, scale: 'major', prog: [0, 4, 0, 4], seed: 7, bass: 'drive', arp: 1, drums: 'rock' },
    die: { bpm: 160, notes: 'E5 2 C5 2 A4 2 F4 4 - 2 E4 2 D4 2 C4 8' },
    clear: { bpm: 170, notes: 'C5 2 E5 2 G5 2 C6 4 - 2 A5 2 B5 2 C6 8', bass: 'C3 4 G3 4 F3 4 C3 8' },
    world: { bpm: 150, notes: 'G4 2 C5 2 E5 2 G5 4 E5 2 G5 6 - 2 A5 2 G5 2 F5 2 E5 2 D5 2 C5 8', bass: 'C3 8 G2 8 F2 8 C3 8' },
    gameover: { bpm: 120, notes: 'A4 4 E4 4 C4 4 B3 2 C4 2 A3 12' },
};
const SFX = {
    jump: big => blip([[big ? 55 : 62, 0.14, 12]], 'square', 0.07),
    coin: () => blip([[83, 0.05], [88, 0.22]], 'square', 0.07),
    stomp: () => blip([[64, 0.05, -12], [57, 0.07, -12]], 'square', 0.1),
    bump: () => blip([[40, 0.08, -4]], 'triangle', 0.3),
    brk: () => { crunch(0.2, 0.35); blip([[45, 0.08, -10]], 'triangle', 0.25); },
    sprout: () => blip([[60, 0.04], [67, 0.04], [64, 0.04], [72, 0.04], [67, 0.04], [76, 0.06]], 'square', 0.06),
    power: () => blip([[60, 0.05], [64, 0.05], [67, 0.05], [72, 0.05], [76, 0.05], [79, 0.05], [84, 0.1]], 'square', 0.07),
    shot: () => blip([[84, 0.05, -18]], 'square', 0.06),
    kick: () => blip([[72, 0.05, -24]], 'square', 0.1),
    pipe: () => blip([[52, 0.08, -6], [52, 0.08, -6], [52, 0.08, -6]], 'square', 0.08),
    up: () => blip([[76, 0.08], [79, 0.08], [88, 0.08], [84, 0.08], [86, 0.08], [91, 0.14]], 'square', 0.07),
    flag: () => blip([[88, 0.8, -36]], 'square', 0.06),
    boom: () => crunch(0.2, 0.3),
    tick: () => blip([[96, 0.02]], 'square', 0.04),
};
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// Tiles to a level: spawns come out of the map into a list, the rest stays as tiles.
function build(rows, spec) {
    const m = rows.map(r => [...r]), w = m[0].length;
    const L = { m, w, spec, theme: spec.theme, world: spec.world || 1, ents: [], bridge: [], vs: [], es: [], multi: {}, pole: null, hut: null, npc: null };
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < w; x++) {
        const c = m[y][x];
        const kind = { b: 'bug', w: 'worm', f: 'worm', s: 'seg', r: 'reviewer', K: 'boss', j: 'bubble' }[c];
        if (kind) {
            const [ew, eh] = SIZE[kind];
            const e = { type: kind, x: x * TILE + (TILE - ew) / 2, y: (y + 1) * TILE - eh, w: ew, h: eh, vx: -SPEED[kind], vy: 0, t: Math.random() * 3,
                face: -1, wing: c === 'f', hp: spec.boss?.hp || 1, jt: 2, tt: 1.5, bt: 2 };
            if (kind === 'bubble') Object.assign(e, { y: 16 * TILE + 2, base: 16 * TILE + 2, wait: Math.random() * 2 });
            L.ents.push(e); m[y][x] = ' ';
        } else if (c === 'p') { L.ents.push({ type: 'cron', x: x * TILE + 5, y: (y + 1) * TILE, base: (y + 1) * TILE, w: 10, h: 0, t: Math.random() * 2 }); m[y][x] = ' '; }
        else if ('@%&'.includes(c)) { L.ents.push({ type: 'plat', kind: c, x: x * TILE, y: y * TILE, x0: x * TILE, y0: y * TILE, w: 30, h: 4, t: 0, dx: 0, dy: 0, phase: (x % 4) * 1.6 }); m[y][x] = ' '; }
        else if (c === 'T') L.ents.push({ type: 'cannon', tx: x, ty: y, x: x * TILE, y: y * TILE, w: 10, h: 10, cd: 1 + Math.random() * 2 });
        else if (c === 'F' || c === 'Q') L.ents.push({ type: 'bar', cx: x * TILE + 5, cy: y * TILE + 5, x: x * TILE - 25, y: y * TILE - 25, w: 60, h: 60, a: Math.random() * 6, dir: c === 'F' ? 1 : -1 });
        else if (c === 'Y') L.pole = { x: x * TILE + 4, top: (y - 9) * TILE, bottom: y * TILE };
        else if (c === 'H') { L.hut = { x: x * TILE, y: (y + 1) * TILE - 30 }; m[y][x] = ' '; }
        else if (c === 'N') { L.npc = { x: x * TILE, y: (y + 1) * TILE - 12 }; m[y][x] = ' '; }
        else if (c === '_') L.bridge.push([x, y]);
        else if (c === 'v') L.vs.push([x, y]);
        else if (c === 'e') L.es.push([x, y]);
    }
    L.vs.sort((a, b) => a[0] - b[0]); L.es.sort((a, b) => a[0] - b[0]); L.bridge.sort((a, b) => b[0] - a[0]);
    return L;
}

export function start() {
    const k = setup();
    const { g, px } = k;
    let S, L, A;
    const T = () => k.tune(TUNE);

    const tile = (tx, ty) => (tx >= 0 && tx < L.w && ty >= 0 && ty < ROWS ? L.m[ty][tx] : ' ');
    const solid = (tx, ty) => tx < 0 || tx >= L.w || (ty >= 0 && ty < ROWS && SOLID.has(L.m[ty][tx]));

    // Moves in small steps so nothing tunnels through a tile. One-way girders hold from
    // above only; hidden blocks only stop the player's head.
    function move(o, dx, dy) {
        let hitX = false, hitY = null;
        const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3) || 1;
        for (let i = 0; i < n; i++) {
            if (!hitX && dx) {
                o.x += dx / n;
                const y0 = Math.floor(o.y / TILE), y1 = Math.floor((o.y + o.h - 1) / TILE);
                const tx = Math.floor((dx > 0 ? o.x + o.w - 1 : o.x) / TILE);
                for (let ty = y0; ty <= y1; ty++) if (solid(tx, ty)) { o.x = dx > 0 ? tx * TILE - o.w : (tx + 1) * TILE; hitX = true; break; }
            }
            if (!hitY && dy) {
                const before = o.y + o.h;
                o.y += dy / n;
                const ty = Math.floor((dy > 0 ? o.y + o.h : o.y) / TILE);   // a body resting on a tile touches it
                const xs = [Math.floor((o.x + o.w / 2) / TILE), Math.floor(o.x / TILE), Math.floor((o.x + o.w - 1) / TILE)];
                for (const tx of xs) {
                    const c = tile(tx, ty);
                    if (solid(tx, ty) || (dy < 0 && c === 'U' && o === S.p) || (dy > 0 && c === '=' && before <= ty * TILE + 0.5)) {
                        o.y = dy > 0 ? ty * TILE - o.h : (ty + 1) * TILE; hitY = { tx, ty, down: dy > 0 }; break;
                    }
                }
            }
        }
        return { hitX, hitY };
    }
    // Gravity and a walk; turns at walls, and at ledges if asked.
    function walker(e, dt, ledges) {
        e.vy = Math.min(FALL, e.vy + GRAV * dt);
        if (ledges && e.ground) {
            const ax = Math.floor((e.vx > 0 ? e.x + e.w + 1 : e.x - 1) / TILE), ty = Math.floor((e.y + e.h + 2) / TILE);
            if (!solid(ax, ty) && tile(ax, ty) !== '=') e.vx = -e.vx;
        }
        const h = move(e, e.vx * dt, e.vy * dt);
        if (h.hitX) e.vx = -e.vx;
        e.ground = !!h.hitY?.down;
        if (h.hitY) e.vy = 0;
        if (e.vx) e.face = Math.sign(e.vx);
        if (e.y > H + 20) e.gone = true;
    }

    // ---- game state
    function fresh(lvl = 0) {
        S = { mode: 'ready', phase: 'play', lvl, lives: T().lives, score: 0, coins: 0, pow: 0, star: 0, inv: 0, t: 0, chain: 0, pops: [], parts: [], bumps: [], jbuf: 0, kick: 0 };
        load(lvl);
    }
    function load(i, mid = false) {
        const spec = LEVELS[i];
        S.lvl = i; S.inRoom = false; S.main = null; S.mid = mid; S.hurried = false; S.hidden = false; S.flagY = null;
        L = build(assemble(spec), spec); A = art(spec.theme, spec.world);
        S.time = Math.round(spec.time * T().time); S.star = 0; S.inv = 0; S.pops = []; S.parts = []; S.bumps = [];
        S.midCol = Math.floor(L.w / 2);
        place(spawnCol(mid ? S.midCol : 2));
        S.cam = Math.max(0, Math.min(S.p.x - 60, L.w * TILE - W));
        k.stat('level', spec.id);
    }
    // The lowest floor in a column with room to stand on it.
    function spawnCol(col) {
        for (let x = col; x < L.w; x++) for (let y = 17; y > 2; y--)
            if (solid(x, y) && !solid(x, y - 1) && !solid(x, y - 2) && tile(x, y) !== '~') return { x: x * TILE + 1, y: y * TILE };
        return { x: col * TILE, y: 150 };
    }
    function place({ x, y }) {
        const h = S.pow > 0 ? 18 : 10;
        S.p = { x, y: y - h, w: 8, h, vx: 0, vy: 0, ground: true, face: 1, step: 0, on: null, coyote: 0 };
    }
    const card = () => { S.phase = 'card'; S.pt = 2.4; music.stop(); };
    function theme() {
        if (S.mode !== 'run') return;
        if (S.star > 0) return music.play('star', SONGS.star);
        const t = L.theme, hurry = S.time < 100;
        music.play(t + (hurry ? '!' : ''), hurry ? { ...SONGS[t], bpm: SONGS[t].bpm * 1.35 } : SONGS[t]);
    }

    // ---- scoring
    const pop = (x, y, txt) => S.pops.push({ x, y, txt: String(txt), t: 0 });
    function award(x, y, pts) {
        if (pts === '1UP') return oneUp(x, y);
        S.score += pts; pop(x, y, pts);
    }
    function oneUp(x, y) { S.lives++; pop(x, y, '1UP'); SFX.up(); k.say(`Extra life: ${S.lives}`); }
    const chainPts = n => n < CHAIN.length ? CHAIN[n] : '1UP';
    function coin(x, y) {
        S.coins++; S.score += 200; SFX.coin();
        if (S.coins >= 100) { S.coins -= 100; oneUp(x, y); }
    }

    function resize(big) {
        const p = S.p;
        if (big && p.h !== 18) { p.y -= 8; p.h = 18; }
        if (!big && p.h === 18) { p.y += 8; p.h = 10; }
    }
    function hurt() {
        if (S.inv > 0 || S.star > 0 || S.phase !== 'play') return;
        if (S.pow > 0) { S.pow = 0; S.phase = 'shrink'; S.pt = 0.8; S.inv = 2; resize(false); SFX.pipe(); k.say('Coffee wore off'); return; }
        die();
    }
    function die() {
        if (S.phase === 'die') return;
        S.phase = 'die'; S.pt = 3.2; S.p.vy = 0; S.p.dieT = 0; S.p.up = false; S.pow = 0; S.star = 0;
        music.stop(); music.jingle('die', SONGS.die);
        k.say('Crashed');
    }
    function power(e) {
        if (e.kind === 'backup') return oneUp(e.x, e.y);
        award(e.x, e.y, 1000);
        if (e.kind === 'root') { S.star = 10; SFX.power(); theme(); k.say('Root access: nothing can touch you for ten seconds'); return; }
        if (e.kind === 'coffee' && S.pow > 0) return SFX.power();
        const grow = S.pow === 0;
        S.pow = e.kind === 'lint' ? 2 : 1;
        SFX.power();
        if (grow) { S.phase = 'grow'; S.pt = 0.8; resize(true); }
        k.say(S.pow === 2 ? 'Linter: press X to throw lint' : 'Coffee: one extra hit, and bricks break');
    }

    // ---- blocks
    function sprout(kind, tx, ty) {
        L.ents.push({ type: 'item', kind, x: tx * TILE + 1, y: ty * TILE, w: 8, h: 8, vx: 0, vy: 0, sprout: 0.6, ty, active: true });
        SFX.sprout();
    }
    function bump(tx, ty) {
        const c = L.m[ty][tx], cx = tx * TILE + 5;
        let broke = false;
        if (c === '?') { L.m[ty][tx] = 'u'; S.parts.push({ kind: 'coin', x: cx, y: ty * TILE - 6, vy: -220, t: 0 }); coin(cx, ty * TILE); }
        else if (c === 'C') { L.m[ty][tx] = 'u'; sprout(S.pow ? 'lint' : 'coffee', tx, ty); }
        else if (c === 'S') { L.m[ty][tx] = 'u'; sprout('root', tx, ty); }
        else if (c === 'U') { L.m[ty][tx] = 'u'; sprout('backup', tx, ty); }
        else if (c === 'M') {
            // Pays out for a few seconds from the first hit.
            const key = tx + ',' + ty, m = (L.multi[key] ||= { t: S.t, n: 0 });
            S.parts.push({ kind: 'coin', x: cx, y: ty * TILE - 6, vy: -220, t: 0 }); coin(cx, ty * TILE);
            if (++m.n >= 10 || S.t - m.t > 4) L.m[ty][tx] = 'u';
        } else if (c === 'B' && S.pow > 0) {
            L.m[ty][tx] = ' '; S.score += 50; SFX.brk(); broke = true;
            for (let i = 0; i < 4; i++) S.parts.push({ kind: 'brick', x: cx + (i % 2 ? 2 : -2), y: ty * TILE + (i > 1 ? 2 : 7), vx: i % 2 ? 50 : -50, vy: i > 1 ? -240 : -160, t: 0 });
        } else if (c === 'B') SFX.bump();
        else return SFX.bump();
        if (!broke) S.bumps.push({ tx, ty, t: 0.15 });
        // Whatever stands on the block gets knocked: enemies flip, items hop.
        for (const e of L.ents) {
            if (e.dead || Math.abs(e.y + e.h - ty * TILE) > 2 || e.x + e.w < tx * TILE - 1 || e.x > tx * TILE + TILE + 1) continue;
            if (e.type === 'item' && !(e.sprout > 0)) { e.vy = -160; e.vx = (e.x + 4 < cx ? -1 : 1) * Math.abs(e.vx || 40); }
            else if (['bug', 'worm', 'seg', 'reviewer'].includes(e.type)) kill(e, 100);
        }
        if (tile(tx, ty - 1) === 'o') { L.m[ty - 1][tx] = ' '; S.parts.push({ kind: 'coin', x: cx, y: (ty - 1) * TILE, vy: -200, t: 0 }); coin(cx, ty * TILE); }
    }
    function kill(e, pts) {
        e.dead = 'flip'; e.vy = -170; e.vx = (e.x < S.p.x ? -1 : 1) * 30; e.shell = 0;
        if (pts) award(e.x + e.w / 2, e.y, pts);
        SFX.kick();
    }

    // ---- pipes
    function enterPipe(kind, target) {
        S.phase = 'pipe'; S.pt = 0.9; S.pipe = { kind, target }; S.p.vx = 0; S.p.vy = 0; SFX.pipe();
    }
    function throughPipe({ target }) {
        if (target === 'clear') { S.hidden = true; return tally(); }
        if (target === 'out') {
            const { L: main, A: art0, idx } = S.main, [ex, ey] = main.es[idx];
            L = main; A = art0; S.inRoom = false; S.main = null;
            S.p.x = ex * TILE + 10 - S.p.w / 2; S.p.y = ey * TILE + 2; S.riseTo = ey * TILE - S.p.h;
            S.cam = Math.max(0, Math.min(S.p.x - 120, L.w * TILE - W));
            S.phase = 'rise'; SFX.pipe(); theme();
            return;
        }
        if (target.warp != null) { load(target.warp); card(); k.say(`Warp to World ${LEVELS[target.warp].id}`); return; }
        const room = build(ROOMS[target.room], { theme: 'under', world: L.world, id: L.spec.id });
        S.main = { L, A, idx: target.idx };
        L = room; A = art('under', room.world); S.inRoom = true;
        S.p.x = 24; S.p.y = 30; S.p.vx = 0; S.p.vy = 0; S.cam = 0;
        S.phase = 'play'; theme();
    }

    // ---- level ends
    function tally() { S.phase = 'tally'; S.time = Math.ceil(S.time); S.pt = 1.2; S.tick = 0; }
    function next() {
        if (S.lvl + 1 >= LEVELS.length) return over(true);
        load(S.lvl + 1); card();
        k.say(`World ${LEVELS[S.lvl].id}: ${LEVELS[S.lvl].name}`);
    }
    function flagGrab() {
        const p = S.p, pole = L.pole;
        S.phase = 'flag'; p.vx = 0; p.vy = 0; p.x = pole.x - p.w + 1; S.flagY = pole.top + 4;
        const f = (pole.bottom - (p.y + p.h)) / (pole.bottom - pole.top);
        award(pole.x + 8, p.y, f > 0.9 ? 5000 : f > 0.7 ? 2000 : f > 0.45 ? 800 : f > 0.2 ? 400 : 100);
        music.stop(); SFX.flag();
    }
    function axe() {
        S.phase = 'axe'; S.pt = 0; S.p.vx = 0; music.stop();
        L.m.forEach(r => r.forEach((c, x) => { if (c === 'A') r[x] = ' '; }));
    }

    // ---- the frame
    function update(dt) {
        S.t += dt;
        S.pops = S.pops.filter(o => (o.t += dt) < 0.8);
        S.bumps = S.bumps.filter(b => (b.t -= dt) > 0);
        S.parts = S.parts.filter(o => {
            o.t += dt;
            if (o.kind === 'coin') { o.vy += 700 * dt; o.y += o.vy * dt; return o.t < 0.5; }
            if (o.kind === 'brick') { o.vy += 700 * dt; o.x += o.vx * dt; o.y += o.vy * dt; return o.y < H + 10; }
            return o.t < 0.25;
        });
        const p = S.p;
        switch (S.phase) {
            case 'card': if ((S.pt -= dt) <= 0) { S.phase = 'play'; theme(); } return;
            case 'grow': case 'shrink': if ((S.pt -= dt) <= 0) S.phase = 'play'; return;
            case 'die':
                p.dieT += dt;
                if (p.dieT > 0.5) { if (!p.up) { p.up = true; p.vy = -240; } p.vy += 700 * dt; p.y += p.vy * dt; }
                if ((S.pt -= dt) <= 0) {
                    S.lives--;
                    if (S.lives <= 0) return over(false);
                    load(S.lvl, S.mid); card();
                }
                return;
            case 'pipe':
                if (S.pipe.kind === 'down') p.y += 24 * dt; else p.x += 16 * dt;
                if ((S.pt -= dt) <= 0) throughPipe(S.pipe);
                return;
            case 'rise':
                p.y -= 24 * dt;
                if (p.y <= S.riseTo) { p.y = S.riseTo; S.phase = 'play'; }
                return;
            case 'flag':
                p.y = Math.min(p.y + 110 * dt, L.pole.bottom - p.h);
                S.flagY = Math.min(S.flagY + 110 * dt, L.pole.bottom - 12);
                if (p.y >= L.pole.bottom - p.h && S.flagY >= L.pole.bottom - 12) {
                    S.phase = 'walk'; p.x = L.pole.x + 3; p.face = 1;
                    music.jingle('clear', SONGS.clear);
                }
                return;
            case 'walk': {
                p.vx = 45; p.vy = Math.min(FALL, p.vy + GL * dt);
                const h = move(p, p.vx * dt, p.vy * dt); p.ground = !!h.hitY?.down; if (h.hitY) p.vy = 0;
                p.step += dt;
                if (!L.hut || p.x >= L.hut.x + 11 || h.hitX) { S.hidden = true; tally(); }
                return;
            }
            case 'tally':
                if (S.time > 0) {
                    const n = Math.min(S.time, Math.ceil(dt * 150));
                    S.time -= n; S.score += 50 * n;
                    if ((S.tick += dt) > 0.05) { S.tick = 0; SFX.tick(); }
                } else if ((S.pt -= dt) <= 0) next();
                return;
            case 'axe': {
                S.pt += dt;
                if (L.bridge.length && S.pt > 0.04) {
                    S.pt = 0;
                    const [bx, by] = L.bridge.shift(); L.m[by][bx] = ' '; crunch(0.05, 0.15);
                }
                const boss = L.ents.find(e => e.type === 'boss' && !e.gone);
                if (boss && !L.bridge.length) { boss.vy += 500 * dt; boss.y += boss.vy * dt; if (boss.y > H) boss.gone = true; }
                if (!L.bridge.length && !(boss && !boss.gone)) { S.phase = 'rescue'; S.pt = 4.5; music.jingle('world', SONGS.world); award(p.x, p.y - 10, 5000); }
                return;
            }
            case 'rescue':
                if (L.npc && p.x < L.npc.x - 14) { p.x += 40 * dt; p.step += dt; p.face = 1; }
                if ((S.pt -= dt) <= 0) tally();
                return;
            case 'play': return play(dt);
        }
    }

    function play(dt) {
        const p = S.p;
        S.time -= dt / 0.4;
        if (S.time < 100 && !S.hurried) { S.hurried = true; theme(); k.say('Hurry: under 100 seconds'); }
        if (S.time <= 0) { S.time = 0; return die(); }
        if (S.star > 0 && (S.star -= dt) <= 0) theme();
        if (S.inv > 0) S.inv -= dt;
        if (S.kick > 0) S.kick -= dt;
        if (S.jbuf > 0) S.jbuf -= dt;

        // Run with momentum; skid when turning; keep facing while airborne.
        const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0), top = held.run ? RUN : WALK;
        p.skid = false;
        if (p.ground) {
            if (dir) {
                if (Math.sign(p.vx) === -dir && Math.abs(p.vx) > 20) { p.vx += dir * SKID * dt; p.skid = true; }
                else p.vx += dir * ACC * dt;
                p.face = dir;
            } else p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx), FRIC * dt);
        } else if (dir) p.vx += dir * AIR * dt;
        if (Math.abs(p.vx) > top) p.vx = Math.sign(p.vx) * Math.max(top, Math.abs(p.vx) - 200 * dt);

        if (p.on) { if (p.on.gone) p.on = null; else { p.x += p.on.dx; p.y = p.on.y - p.h; } }
        p.coyote = p.ground ? 0.08 : p.coyote - dt;
        if (S.jbuf > 0 && p.coyote > 0) {
            S.jbuf = 0; p.coyote = 0; p.vy = -(205 + Math.abs(p.vx) * 0.25); p.ground = false; p.on = null; SFX.jump(S.pow > 0);
        }
        p.vy = Math.min(FALL, p.vy + (held.jump && p.vy < 0 ? GH : GL) * dt);
        p.prev = p.y + p.h;
        const h = move(p, p.vx * dt, p.vy * dt);
        if (h.hitX) p.vx = 0;
        p.ground = false;
        if (h.hitY) {
            if (h.hitY.down) { p.ground = true; S.chain = 0; } else bump(h.hitY.tx, h.hitY.ty);
            p.vy = 0;
        }
        p.on = null;
        for (const e of L.ents) {
            if (e.type !== 'plat' || !e.active || p.vy < 0 || p.x + p.w <= e.x || p.x >= e.x + e.w) continue;
            if (p.prev <= e.y + 2 + Math.max(0, e.dy) && p.y + p.h >= e.y) { p.y = e.y - p.h; p.vy = 0; p.ground = true; p.on = e; S.chain = 0; e.drop ||= 0.01; }
        }
        if (p.ground && Math.abs(p.vx) > 4) p.step += dt * Math.abs(p.vx) / 60;
        if (!S.inRoom && p.x < S.cam) { p.x = S.cam; if (p.vx < 0) p.vx = 0; }
        if (p.y > H + 4) return die();

        // Tiles the player overlaps: commits, lava, spikes, the kill switch.
        for (let ty = Math.floor(p.y / TILE); ty <= Math.floor((p.y + p.h - 1) / TILE); ty++)
            for (let tx = Math.floor(p.x / TILE); tx <= Math.floor((p.x + p.w - 1) / TILE); tx++) {
                const c = tile(tx, ty);
                if (c === 'o') { L.m[ty][tx] = ' '; coin(tx * TILE + 5, ty * TILE); }
                else if (c === '~' && p.y + p.h > ty * TILE + 4) return die();
                else if (c === '^' && p.y + p.h > ty * TILE + 5) hurt();
                else if (c === 'A') return axe();
            }

        // Pipes: down into one marked v, right into a side pipe.
        if (held.down && p.ground && !p.on) {
            const ty = Math.floor((p.y + p.h) / TILE), cx = p.x + p.w / 2, pipes = L.spec.pipes || [];
            const i = L.vs.findIndex(([vx, vy]) => vy === ty && Math.abs(cx - (vx * TILE + 10)) <= 6);
            if (i >= 0 && pipes[i]) return enterPipe('down', pipes[i].room ? { room: pipes[i].room, idx: pipes.slice(0, i).filter(q => q.room).length } : pipes[i]);
        }
        if (held.right && p.ground && tile(Math.floor((p.x + p.w + 1) / TILE), Math.floor((p.y + p.h - 1) / TILE)) === '>')
            return enterPipe('side', S.inRoom ? 'out' : 'clear');

        if (!S.inRoom && !S.mid && p.x > S.midCol * TILE) S.mid = true;
        if (!S.inRoom && L.pole && p.x + p.w >= L.pole.x + 1) return flagGrab();
        if (!S.inRoom) S.cam = Math.max(S.cam, Math.min(p.x - 140, L.w * TILE - W));

        ents(dt);
    }

    function shoot() {
        if (S.mode !== 'run' || S.phase !== 'play' || S.pow !== 2) return;
        if (L.ents.filter(e => e.type === 'shot').length >= 2) return;
        const p = S.p;
        L.ents.push({ type: 'shot', x: p.x + (p.face > 0 ? p.w : -4), y: p.y + 4, w: 4, h: 4, vx: p.face * 190, vy: 60, active: true });
        SFX.shot();
    }

    const FOES = new Set(['bug', 'worm', 'seg', 'reviewer', 'cron', 'packet', 'boss']);
    function ents(dt) {
        const p = S.p, speed = T().foe * (k.konami ? 0.5 : 1), onScreen = e => e.x + e.w > S.cam - 8 && e.x < S.cam + W + 8;
        for (const e of L.ents) {
            if (!e.active) { if (e.x < S.cam + W + 24) e.active = true; else continue; }
            if (e.dead === 'flip') { e.vy += GRAV * dt; e.y += e.vy * dt; e.x += e.vx * dt; if (e.y > H + 20) e.gone = true; continue; }
            if (e.dead === 'flat') { if ((e.t += dt) > 0.5) e.gone = true; continue; }
            e.t = (e.t || 0) + dt;
            switch (e.type) {
                case 'bug': case 'seg':
                    walker(e, dt * speed, false); break;
                case 'worm':
                    if (e.shell === 1) {
                        if ((e.wake -= dt) <= 0) { e.shell = 0; e.h = 12; e.y -= 4; e.vx = (p.x < e.x ? -1 : 1) * SPEED.worm; }
                        else { walker(e, dt, false); e.vx = 0; }
                    } else if (e.shell === 2) {
                        walker(e, dt, false);
                        if (e.x > S.cam + W + 60) e.gone = true;
                        for (const o of L.ents) if (o !== e && !o.dead && o.active && FOES.has(o.type) && o.type !== 'boss' && hit(e, o)) kill(o, chainPts(e.chain++));
                    } else {
                        if (e.wing && e.ground) e.vy = -200;
                        walker(e, dt * speed, !e.wing);
                    }
                    break;
                case 'reviewer': {
                    e.vx = Math.sin(e.t * 1.3) > 0 ? 18 : -18;
                    const ahead = Math.floor((e.vx > 0 ? e.x + e.w + 1 : e.x - 1) / TILE);
                    if (e.ground && !solid(ahead, Math.floor((e.y + e.h + 2) / TILE))) e.vx = 0;
                    walker(e, dt * speed, false); e.face = p.x < e.x ? -1 : 1;
                    if (e.ground && (e.jt -= dt) <= 0) { e.vy = -230; e.jt = 2.5 + Math.random() * 1.5; }
                    if (onScreen(e) && (e.tt -= dt) <= 0) { nit(e, p); e.tt = 1.3 + Math.random() * 0.6; e.throwT = 0.2; }
                    if (e.throwT > 0) e.throwT -= dt;
                    break;
                }
                case 'cron': {
                    // Up and down on a four second schedule; stays down while you stand close.
                    const c = e.t % 4, near = Math.abs(p.x + p.w / 2 - (e.x + 5)) < 22;
                    if (c > 2.6 && near) e.t = Math.floor(e.t / 4) * 4 + 2.6;
                    const out = c < 0.6 ? c / 0.6 : c < 2 ? 1 : c < 2.6 ? 1 - (c - 2) / 0.6 : 0;
                    e.y = e.base - out * 14; e.h = e.base - e.y;
                    break;
                }
                case 'cannon':
                    if ((e.cd -= dt) <= 0) {
                        const cx = e.tx * TILE + 5, dx = p.x - cx;
                        if (Math.abs(dx) > 30 && Math.abs(dx) < 260 && onScreen(e)) {
                            L.ents.push({ type: 'packet', x: dx < 0 ? cx - 15 : cx + 5, y: e.ty * TILE + 1, w: 10, h: 7, vx: (dx < 0 ? -70 : 70) * speed, vy: 0, active: true });
                            SFX.boom();
                        }
                        e.cd = 3 + Math.random() * 1.5;
                    }
                    break;
                case 'packet': e.x += e.vx * dt; if (!onScreen(e)) e.gone = true; break;
                case 'bar': {
                    e.a += e.dir * 1.7 * dt * speed;
                    if (S.star > 0 || S.inv > 0) break;
                    for (let i = 1; i < 6; i++) {
                        const bx = e.cx + Math.cos(e.a) * i * 5, by = e.cy + Math.sin(e.a) * i * 5;
                        if (bx > p.x - 2 && bx < p.x + p.w + 2 && by > p.y - 2 && by < p.y + p.h + 2) { hurt(); break; }
                    }
                    break;
                }
                case 'bubble':
                    if (e.jump) { e.vy += 420 * dt; e.y += e.vy * dt; if (e.y > e.base) { e.y = e.base; e.jump = false; e.wait = 1.4 + Math.random(); } }
                    else if ((e.wait -= dt) <= 0) { e.jump = true; e.vy = -250 - Math.random() * 30; }
                    break;
                case 'boss': {
                    const xs = L.bridge.map(b => b[0] * TILE);
                    if (!xs.length) break;
                    const lo = Math.min(...xs), hi = Math.max(...xs) + TILE - e.w;
                    e.vx = Math.sin(e.t * 0.9) * 24;
                    walker(e, dt, false);
                    e.face = p.x < e.x ? -1 : 1;
                    e.x = Math.max(lo, Math.min(hi, e.x));
                    if (e.ground && (e.jt -= dt) <= 0) { e.vy = -200; e.jt = 2 + Math.random() * 2; }
                    if (onScreen(e) && (e.bt -= dt) <= 0) {
                        L.ents.push({ type: 'breath', x: e.x - 12, y: e.y + 4 + (Math.random() < 0.5 ? 0 : 9), w: 12, h: 4, vx: -85 * speed, vy: 0, active: true });
                        e.bt = 2.2 + Math.random(); crunch(0.3, 0.2);
                    }
                    if (L.spec.boss?.nits && onScreen(e) && (e.tt -= dt) <= 0) { nit(e, p); e.tt = 1.6 + Math.random(); }
                    break;
                }
                case 'breath': e.x += e.vx * dt; if (!onScreen(e)) e.gone = true; break;
                case 'nit': e.vy += 600 * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.y > H) e.gone = true; break;
                case 'plat': {
                    const ox = e.x, oy = e.y;
                    if (e.kind === '@') e.x = e.x0 + Math.sin(e.t * 0.9 + e.phase) * 35;
                    if (e.kind === '%') e.y = e.y0 + Math.sin(e.t * 0.9 + e.phase) * 30;
                    if (e.kind === '&' && e.drop && (e.drop += dt) > 0.3) { e.vy = Math.min(200, (e.vy || 0) + 400 * dt); e.y += e.vy * dt; }
                    e.dx = e.x - ox; e.dy = e.y - oy;
                    if (e.y > H + 20) e.gone = true;
                    break;
                }
                case 'item':
                    if (e.sprout > 0) {
                        e.sprout -= dt; e.y = e.ty * TILE - (1 - Math.max(0, e.sprout) / 0.6) * 9;
                        if (e.sprout <= 0) { e.y = e.ty * TILE - 8; if (e.kind !== 'lint') e.vx = e.kind === 'root' ? 50 : 40; }
                        break;
                    }
                    if (e.kind === 'lint') break;
                    if (e.kind === 'root') {
                        e.vy = Math.min(FALL, e.vy + 600 * dt);
                        const h = move(e, e.vx * dt, e.vy * dt);
                        if (h.hitX) e.vx = -e.vx;
                        if (h.hitY) e.vy = h.hitY.down ? -200 : 0;
                        if (e.y > H) e.gone = true;
                    } else walker(e, dt, false);
                    break;
                case 'shot': {
                    e.vy = Math.min(250, e.vy + 900 * dt);
                    const h = move(e, e.vx * dt, e.vy * dt);
                    if (h.hitY?.down) e.vy = -140;
                    if (h.hitX || !onScreen(e) || e.y > H) { e.gone = true; S.parts.push({ kind: 'puff', x: e.x, y: e.y, t: 0 }); break; }
                    for (const o of L.ents) {
                        if (o.dead || !o.active || !FOES.has(o.type) || !hit(e, o) || (o.type === 'cron' && o.h < 3)) continue;
                        e.gone = true; S.parts.push({ kind: 'puff', x: e.x, y: e.y, t: 0 });
                        if (o.type === 'boss') { if (--o.hp <= 0) kill(o, 5000); else SFX.bump(); }
                        else if (o.type !== 'packet') kill(o, 200);
                        break;
                    }
                    break;
                }
            }
            if (e.gone || e.dead || S.phase !== 'play') continue;
            // Touching the player.
            if (e.type === 'item') { if (!(e.sprout > 0) && hit(p, e)) { e.gone = true; power(e); } continue; }
            if (e.type === 'cron' && e.h < 3) continue;
            if (!FOES.has(e.type) && !['bubble', 'breath', 'nit'].includes(e.type)) continue;
            if (!hit(p, e)) continue;
            if (S.star > 0) {
                if (['boss', 'bubble', 'breath', 'nit'].includes(e.type)) continue;
                kill(e, chainPts(S.chain++)); continue;
            }
            if (['bug', 'worm', 'packet', 'reviewer'].includes(e.type) && p.vy > 0 && p.prev <= e.y + 4) {
                p.y = e.y - p.h; p.vy = held.jump ? -280 : -190;
                award(e.x + e.w / 2, e.y, chainPts(S.chain++));
                SFX.stomp();
                if (e.type === 'bug') { e.dead = 'flat'; e.t = 0; e.y += e.h - 4; e.h = 4; }
                else if (e.type === 'worm' && e.wing) { e.wing = false; e.vy = 0; }
                else if (e.type === 'worm' && e.shell === 1) kickShell(e);
                else if (e.type === 'worm' && e.shell === 2) { e.shell = 1; e.vx = 0; e.wake = 6; }
                else if (e.type === 'worm') { e.shell = 1; e.vx = 0; e.wake = 6; e.y += 4; e.h = 8; }
                else kill(e, 0);
                continue;
            }
            if (e.type === 'worm' && e.shell === 1) { kickShell(e); award(e.x + 5, e.y, 400); continue; }
            if (e.type === 'worm' && e.shell === 2 && S.kick > 0) continue;
            hurt();
        }
        L.ents = L.ents.filter(e => !e.gone && (S.inRoom || e.x + e.w > S.cam - 48 || e.type === 'boss'));
    }
    function kickShell(e) {
        e.shell = 2; e.vx = (S.p.x + S.p.w / 2 < e.x + e.w / 2 ? 1 : -1) * 170; e.chain = 0; S.kick = 0.25; SFX.kick();
    }
    function nit(e, p) {
        const vx = Math.max(-90, Math.min(90, (p.x - e.x) * 0.6));
        L.ents.push({ type: 'nit', x: e.x + 3, y: e.y, w: 5, h: 5, vx, vy: -210, active: true });
    }

    // ---- drawing
    function spr(c, x, y, upside) {
        x = Math.round(x - S.cam); y = Math.round(y);
        if (x < -c.width || x > W) return;
        if (!upside) return g.drawImage(c, x, y);
        g.save(); g.translate(x, y + c.height); g.scale(1, -1); g.drawImage(c, 0, 0); g.restore();
    }
    const shade = (s, x, y, c = '#f4f4f4', align = 'left', size = 12) => { k.text(s, x + 1, y + 1, '#000', align, size); k.text(s, x, y, c, align, size); };
    const hash = i => { let h = Math.imul(i + 1013, 2654435761) >>> 0; h ^= h >>> 15; return (h % 1000) / 1000; };

    function background() {
        const cam = S.cam, night = L.world === 3 && (L.theme === 'over' || L.theme === 'sky');
        if (night) for (let i = 0; i < 40; i++) px(((i * 83 - cam * 0.05) % W + W) % W, (i * 37) % 90 + 4, 1, 1, i % 3 ? '#c8d4e8' : '#fff1b8');
        if (L.theme === 'over' || L.theme === 'sky') {
            const cl = night ? '#2c3658' : L.world === 2 ? '#f6d2b8' : '#eef4fb', o = cam * 0.15;
            for (let i = Math.floor(o / 90) - 1; i < Math.floor(o / 90) + 6; i++) {
                const x = i * 90 - o + hash(i) * 40, y = 20 + hash(i + 7) * 40;
                px(x, y + 4, 34, 8, cl); px(x + 6, y, 18, 6, cl); px(x + 14, y - 3, 10, 4, cl);
            }
        }
        if (L.theme === 'over') {
            const far = night ? '#24304e' : L.world === 2 ? '#c88a74' : '#a9c8e6', lit = night ? '#e8b23a' : L.world === 2 ? '#f0c8a0' : '#cfe0f2', o = cam * 0.35;
            for (let i = Math.floor(o / 44) - 1; i < Math.floor(o / 44) + 9; i++) {
                const x = i * 44 - o, h = 30 + hash(i) * 50;
                px(x, 160 - h, 34, h, far);
                for (let y = 166 - h; y < 156; y += 7) for (let wx = 4; wx < 30; wx += 7) if (hash(i * 31 + y + wx) > 0.45) px(x + wx, y, 3, 3, lit);
            }
            const hill = night ? '#1c2a3e' : L.world === 2 ? '#8a5a48' : '#7aa86a', o2 = cam * 0.6;
            for (let i = Math.floor(o2 / 130) - 1; i < Math.floor(o2 / 130) + 4; i++) {
                const x = i * 130 - o2 + hash(i + 3) * 50;
                for (let r = 0; r < 4; r++) px(x + r * 6, 160 - (r + 1) * 6, 60 - r * 12, 6, hill);
            }
        }
        if (L.theme === 'sky') {
            const cl = night ? '#34446f' : L.world === 2 ? '#f3c9ae' : '#c4dcf2', o = cam * 0.4;   // softer than the decks you stand on
            for (let i = Math.floor(o / 120) - 1; i < Math.floor(o / 120) + 5; i++) {
                const x = i * 120 - o, y = 110 + hash(i) * 30;
                px(x, y, 70, 60, cl); px(x + 10, y - 8, 40, 10, cl); px(x + 20, y - 14, 20, 8, cl);
            }
        }
    }

    function drawTiles() {
        const t0 = Math.floor(S.cam / TILE), lava = Math.floor(S.t * 3) % 2, q = Math.floor(S.t * 3) % 3 === 0 ? 0 : 1;
        for (let ty = 0; ty < ROWS; ty++) for (let tx = t0; tx <= t0 + 32; tx++) {
            const c = tile(tx, ty);
            if (c === ' ' || c === 'U') continue;
            const x = tx * TILE - Math.round(S.cam);
            let y = ty * TILE;
            if (c === 'o') {
                const w = [6, 4, 2, 4][Math.floor(S.t * 6) % 4];
                px(x + 5 - w / 2, y + 2, w, 7, '#e8b23a'); if (w > 2) px(x + 6 - w / 2, y + 3, 1, 4, '#fff1b8');
                continue;
            }
            const b = S.bumps.find(o => o.tx === tx && o.ty === ty);
            if (b) y -= Math.round(Math.sin((b.t / 0.15) * Math.PI) * 3);
            const key = c === '#' ? (tile(tx, ty - 1) === '#' ? '#' : '#top') : c === '~' ? '~' + lava : c === '?' || c === 'C' ? '?' + q : c;
            const img = A.tiles[key];
            if (img) g.drawImage(img, x, y);
        }
    }

    function drawEnt(e) {
        const f = Math.floor((e.t || 0) * 6) % 2, E = A.enemy, upside = e.dead === 'flip';
        switch (e.type) {
            case 'bug': return spr(e.dead === 'flat' ? E.flat[0][0] : E.bug[f][e.face < 0 ? 0 : 1], e.x, e.y, upside);
            case 'seg': return spr(E.seg[f][e.face < 0 ? 0 : 1], e.x, e.y, upside);
            case 'worm':
                if (e.shell) return spr(E.coil[0][0], e.x + (e.shell === 1 && e.wake < 1.5 ? (f ? 1 : -1) : 0), e.y, upside);
                return spr((e.wing ? E.wing : E.worm)[f][e.face < 0 ? 1 : 0], e.x, e.y, upside);
            case 'reviewer': return spr(E.reviewer[e.throwT > 0 ? 1 : 0][e.face < 0 ? 0 : 1], e.x, e.y, upside);
            case 'packet':
                spr(E.packet[0][e.vx < 0 ? 1 : 0], e.x, e.y, upside);
                if (!e.dead) for (let i = 0; i < 3; i++) px(e.x - S.cam + (e.vx < 0 ? 12 + i * 3 : -4 - i * 3), e.y + 1 + i * 2, 2, 1, '#9aa0aa');
                return;
            case 'cron':
                if (e.h < 1) return;
                g.save(); g.beginPath(); g.rect(0, 0, W, e.base); g.clip();
                spr(E.cron[Math.floor(e.t * 3) % 2][0], e.x, e.y, upside); g.restore();
                return;
            case 'bubble': if (e.y < e.base - 2) spr(E.bubble[0][0], e.x, e.y, e.vy > 0); return;
            case 'bar':
                for (let i = 0; i < 6; i++) {
                    const bx = e.cx + Math.cos(e.a) * i * 5 - S.cam, by = e.cy + Math.sin(e.a) * i * 5;
                    px(bx - 2, by - 2, 5, 5, '#e2572b'); px(bx - 1, by - 1, 3, 3, i % 2 ? '#f4a340' : '#ffe9a8');
                }
                return;
            case 'breath': { const x = e.x - S.cam; px(x, e.y, 12, 4, '#e2572b'); px(x + 2, e.y + 1, 8, 2, '#ffe9a8'); return; }
            case 'nit': { const x = e.x - S.cam; px(x, e.y + 2, 5, 1, '#c0392b'); px(x + 2, e.y, 1, 5, '#c0392b'); return; }
            case 'shot': { const x = e.x - S.cam, s = Math.floor(e.t * 12) % 2; px(x, e.y, 4, 4, '#e2763a'); px(x + s, e.y + 1 - s, 2, 2, '#ffe9a8'); return; }
            case 'plat': {
                const x = e.x - S.cam;
                px(x, e.y, 30, 4, '#c0c4cc'); px(x, e.y + 3, 30, 1, '#6a7080');
                for (let i = 3; i < 30; i += 8) px(x + i, e.y + 1, 1, 1, '#6a7080');
                return;
            }
            case 'item': {
                const img = e.kind === 'root' ? (Math.floor(S.t * 10) % 2 ? A.item.root : A.item.rootAlt) : A.item[e.kind];
                if (e.sprout > 0) { g.save(); g.beginPath(); g.rect(0, 0, W, e.ty * TILE); g.clip(); spr(img, e.x, e.y); g.restore(); }
                else spr(img, e.x, e.y);
                return;
            }
            case 'boss': return drawBoss(e);
        }
    }
    // The monolith: a slab of legacy code with two red status lights and cable horns.
    function drawBoss(e) {
        const x = Math.round(e.x - S.cam), y = Math.round(e.y), blink = Math.floor(S.t * 2) % 5 === 0;
        g.save();
        if (e.dead === 'flip') { g.translate(0, 2 * y + 22); g.scale(1, -1); }
        px(x + 2, y + 4, 16, 16, '#5a5a66'); px(x + 2, y + 4, 16, 1, '#8a8a96'); px(x + 17, y + 4, 1, 16, '#34343e');
        for (let r = 0; r < 4; r++) px(x + 4, y + 9 + r * 3, r % 2 ? 8 : 11, 1, '#34343e');
        px(x + 1, y, 2, 5, '#e8b23a'); px(x + 17, y, 2, 5, '#e8b23a'); px(x, y, 2, 2, '#c0392b'); px(x + 18, y, 2, 2, '#c0392b');
        const ex = e.face < 0 ? 4 : 9;
        px(x + ex, y + 6, 3, 2, blink ? '#34343e' : '#e2572b'); px(x + ex + 5, y + 6, 3, 2, blink ? '#34343e' : '#e2572b');
        px(x + (e.face < 0 ? 0 : 17), y + 11, 3, 5, '#6e6e7a');
        px(x + 4, y + 20, 4, 2, '#34343e'); px(x + 12, y + 20, 4, 2, '#34343e');
        g.restore();
        if (e.hp > 0 && !e.dead) for (let i = 0; i < e.hp; i++) px(x + i * 3, y - 4, 2, 2, '#e2572b');
    }
    function drawPlayer() {
        const p = S.p;
        if (S.hidden || (S.inv > 0 && S.phase === 'play' && Math.floor(S.inv * 16) % 2)) return;
        const suit = S.star > 0 ? 2 + Math.floor(S.t * 12) % 3 : S.pow === 2 ? 1 : 0;
        let big = p.h === 18;
        if (S.phase === 'grow' || S.phase === 'shrink') big = Math.floor(S.pt * 12) % 2 === (S.phase === 'grow' ? 0 : 1);
        const set = A.player[suit][big ? 'big' : 'small'];
        const moving = Math.abs(p.vx) > 4 || S.phase === 'walk' || (S.phase === 'rescue' && L.npc && p.x < L.npc.x - 14);
        const fr = S.phase === 'die' ? A.player[0].small.die : S.phase === 'flag' || (!p.ground && S.phase === 'play') ? set.jump
            : p.skid ? set.skid : moving ? set[Math.floor(p.step * 8) % 2 ? 'run1' : 'run2'] : set.stand;
        spr(fr[p.face < 0 ? 0 : 1], p.x, p.y + p.h - (big ? 18 : 10));
    }
    function drawGoal() {
        if (L.pole) {
            const x = L.pole.x - S.cam, fy = S.flagY ?? L.pole.top + 4;
            px(x + 1, L.pole.top, 1, L.pole.bottom - L.pole.top, '#d4dae4');
            px(x, L.pole.top - 3, 3, 3, '#e8b23a');
            for (let i = 0; i < 8; i++) px(x - 1 - i, fy + Math.floor(i / 2), 1, 10 - Math.floor(i / 2) * 2, '#e2763a');
            px(x - 5, fy + 4, 3, 2, '#fff1b8');
        }
        if (L.hut) {
            const x = L.hut.x - S.cam, y = L.hut.y;
            px(x, y + 8, 30, 22, '#5a6474'); px(x - 2, y + 4, 34, 5, '#3a4250'); px(x + 2, y + 9, 26, 1, '#8a94a4');
            px(x + 11, y + 16, 8, 14, '#1a1e26'); px(x + 4, y + 12, 4, 2, Math.floor(S.t * 2) % 2 ? '#5fbf8a' : '#2a6a48');
            px(x + 22, y + 12, 4, 2, '#e8b23a');
            shade('prod', x + 15, y - 2, '#f4f4f4', 'center');
        }
        if (L.npc) spr(A.enemy.npc[0][0], L.npc.x, L.npc.y);
        if (L.spec.labels) L.vs.forEach(([vx, vy], i) => shade(L.spec.labels[i] || '', vx * TILE + 10 - S.cam, vy * TILE - 16, '#e8b23a', 'center'));
    }

    function draw() {
        if (S.phase === 'card' && S.mode !== 'ready') return drawCard();
        px(0, 0, W, H, A.sky);
        background();
        const inPipe = S.phase === 'pipe' || S.phase === 'rise';
        for (const e of L.ents) if (e.active && e.type === 'cron') drawEnt(e);
        for (const e of L.ents) if (e.type === 'item' && e.sprout > 0) drawEnt(e);
        if (inPipe) drawPlayer();
        drawGoal();
        drawTiles();
        for (const e of L.ents) if (e.active && e.type !== 'cron' && !(e.type === 'item' && e.sprout > 0)) drawEnt(e);
        if (!inPipe) drawPlayer();
        for (const o of S.parts) {
            const x = o.x - S.cam;
            if (o.kind === 'coin') { const w = [6, 4, 2, 4][Math.floor(o.t * 16) % 4]; px(x - w / 2, o.y, w, 7, '#e8b23a'); }
            else if (o.kind === 'brick') px(x, o.y, 3, 3, '#c27a45');
            else { px(x - 2, o.y - 2, 6, 6, '#f4a340'); px(x - 1, o.y - 1, 4, 4, '#ffe9a8'); }
        }
        for (const o of S.pops) shade(o.txt, o.x - S.cam, o.y - 6 - o.t * 30, o.txt === '1UP' ? '#5fbf8a' : '#f4f4f4', 'center');
        hud();
        if (S.phase === 'rescue') {
            const last = S.lvl + 1 >= LEVELS.length;
            px(30, 40, 260, 34, 'rgba(10,10,16,0.85)');
            shade('Monolith decommissioned', W / 2, 50, '#e8b23a', 'center');
            shade(last ? 'On-call: prod is up. Go home, it is 3am' : `On-call: thanks. The next outage is in World ${L.world + 1}`, W / 2, 64, '#f4f4f4', 'center');
        }
        if (k.cheat) shade(k.cheat.toLowerCase(), 8, 22, '#e8b23a');
    }
    function hud() {
        shade(String(S.score).padStart(6, '0'), 8, 8);
        px(92, 4, 4, 7, '#e8b23a'); shade(`x${String(S.coins).padStart(2, '0')}`, 99, 8);
        shade(`World ${LEVELS[S.lvl].id}`, 200, 8, '#f4f4f4', 'center');
        shade(`${Math.max(0, Math.ceil(S.time))}`, W - 8, 8, S.time < 100 ? '#f4a340' : '#f4f4f4', 'right');
    }
    function drawCard() {
        const spec = LEVELS[S.lvl];
        px(0, 0, W, H, '#07080c');
        hud();
        k.text(`World ${spec.id}`, W / 2, 66, '#f4f4f4', 'center', 16);
        k.text(spec.name, W / 2, 82, '#9aa0aa', 'center');
        g.drawImage(A.player[0].small.stand[1], W / 2 - 22, 100);
        k.text(`x ${S.lives}`, W / 2 + 2, 106, '#f4f4f4', 'left');
    }

    function stats() { k.stat('score', S.score); k.stat('lives', S.lives); k.stat('time', Math.max(0, Math.ceil(S.time))); }

    // ---- controls and overlay
    const held = k.controls({
        ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'down', s: 'down', S: 'down',
        ' ': 'jump', ArrowUp: 'jump', w: 'jump', W: 'jump', z: 'jump', Z: 'jump',
        x: 'run', X: 'run', Shift: 'run', j: 'run', J: 'run', p: 'pause', P: 'pause', Escape: 'pause',
    }, ['left', 'down', 'right', '|', 'run', 'jump']);
    k.onPress = n => {
        if (n === 'pause') return S.mode === 'paused' ? k.onGo() : pause();
        if (S.mode !== 'run') return;
        if (n === 'jump') S.jbuf = 0.12;
        if (n === 'run') shoot();
    };

    function over(won) {
        S.mode = 'over'; S.won = won;
        if (k.best('hotfix.best', S.score)) k.stat('best', S.score);
        const spec = LEVELS[S.lvl];
        if (won) {
            k.unlock('shipped');
            k.overlay('Deployed', 'Shipped it', `All twelve levels cleared and the monolith is down. ${S.score} points, ${S.lives} ${S.lives === 1 ? 'life' : 'lives'} left.${k.cheatNote()}`, 'Push again');
        } else {
            music.jingle('gameover', SONGS.gameover);
            S.cont = (spec.world - 1) * 4;
            k.overlay('Rolled back', 'Build broken', `Stopped in World ${spec.id}, ${spec.name}, with ${S.score} points. Continuing starts World ${spec.world} again with a fresh score.${k.cheatNote()}`, `Continue from World ${spec.world}`);
        }
    }

    k.loop(dt => {
        if (S.mode === 'run') {
            const n = Math.ceil(dt * 120);
            for (let i = 0; i < n && S.mode === 'run'; i++) update(dt / n);
            stats();
        }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); theme(); return; }
        fresh(S.mode === 'over' && !S.won ? S.cont : 0);
        S.mode = 'run'; k.hide(); card();
        k.say(`World ${LEVELS[S.lvl].id}: ${LEVELS[S.lvl].name}`);
    };
    function pause() {
        if (S.mode !== 'run') return;
        S.mode = 'paused'; music.stop();
        k.overlay('Paused', 'Paused', 'Build paused.', 'Resume');
    }
    k.onHide = pause;
    k.onCheat('Slow bugs', () => k.say('Cheat on: bugs crawl'));
    k.code(['down', 'down', 'left', 'right', 'left', 'right', 'jump', 'jump'], 'Extra lives', () => {
        S.lives += 10; stats(); SFX.up(); k.say(`Cheat on: ten extra lives, ${S.lives} now`);
    });
    k.code(['down', 'down', 'right', 'left', 'right', 'left', 'run', 'run'], 'Power-ups', () => {
        if (!S.p || S.phase !== 'play' || !['run', 'paused'].includes(S.mode)) return k.say('Enter it during a level');
        power({ kind: 'lint', x: S.p.x, y: S.p.y }); power({ kind: 'root', x: S.p.x, y: S.p.y });
    });

    k.difficulty('hotfix', () => { fresh(0); stats(); k.stat('best', k.bestOf('hotfix.best')); });
    fresh(0);
    stats();
    k.stat('best', k.bestOf('hotfix.best'));
    if (import.meta.env?.DEV) window.__hotfix = { get S() { return S; }, get L() { return L; }, LEVELS, go: (i, mid) => { load(i, mid); S.phase = 'play'; theme(); } };
}
