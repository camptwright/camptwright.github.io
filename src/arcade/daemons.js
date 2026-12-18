// Daemons: a monster-catching RPG in a building full of servers. Pick a starter in
// the Ops lab, walk the cable runs, battle and hook wild daemons, earn eight certs
// from the gym leads, then take on the Root council. Saves to this browser.
//
// Everything that waits for the player (text, menus, animations, battles) runs as a
// generator script: it yields a widget, and resumes with the widget's value once the
// widget is done. Data lives in daemons-data.js, the world in daemons-maps.js.
import { setup, W, H } from './kit.js';
import { music } from './chip.js';
import * as D from './daemons-data.js';
import { MAPS, RIVAL, STARTERS, RIVAL_PICK, LINES, LOOKS } from './daemons-maps.js';
import { sprite, person, hook, shade } from './daemons-art.js';

const TS = 16;
const WALK = new Set(['.', ':', ';', ',', 'D', '_', 'm', '*', 'P', '<', '>', '^', 'V', 'g']);
const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
const BACK = { u: 'd', d: 'u', l: 'r', r: 'l' };
const ARROW = { '<': 'l', '>': 'r', '^': 'u', V: 'd' };
const COUNTERS = new Set(['U', '$', 'T']);
// Per difficulty: trainer level offset, XP and money multipliers, encounter chance per step.
const TUNE = {
    easy: { lvl: -2, xp: 1.5, money: 1.5, enc: 0.08 },
    normal: { lvl: 0, xp: 1, money: 1, enc: 0.1 },
    hard: { lvl: 3, xp: 1, money: 0.8, enc: 0.12 },
};
const STATUS = { hot: ['HOT', '#cf6a4f'], leak: ['LEAK', '#9283c9'], throt: ['THR', '#d9c34f'], hung: ['HUNG', '#8f8a7e'] };
const STATUS_TEXT = { hot: 'overheated', leak: 'started leaking memory', throt: 'is throttled', hung: 'hung' };
const ME = { hair: '#3a2f25', shirt: '#d4a23c', hat: '#2f3340', pants: '#2f3340' };
const ROOF = { R: '#8a4f3e', C: '#3f7a5a', M: '#3f5c7a', G: '#a67a30', L: '#6a6a72' };
const LABEL = { C: 'UPS', M: 'PARTS', G: 'GYM', L: 'LAB' };
const TOTAL = D.DEX.length;

const wrap = (s, n = 46) => { const out = ['']; for (const w of s.split(' ')) { if ((out.at(-1) + ' ' + w).trim().length > n) out.push(w); else out[out.length - 1] = (out.at(-1) + ' ' + w).trim(); } return out; };
const rnd = n => Math.random() * n | 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const stageMul = s => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));

export function start() {
    const k = setup();
    const { C, px, g } = k;
    g.imageSmoothingEnabled = false;
    const T = () => k.tune(TUNE);
    const txt = (s, x, y, c = C.text, a = 'left', size = 12) => k.text(s, x, y, c, a, size);
    let S = null, R = { mode: 'ready', scene: 'title', t: 0 }, B = null;

    // ================================================================ script runner
    let co = null, wid = null;
    function run(gen) { if (co) return false; co = gen; step(); return true; }
    function step(v) {
        while (co) {
            let r;
            try { r = co.next(v); } catch (e) { console.error(e); co = null; wid = null; return; }
            v = undefined;
            if (r.done) { co = null; wid = null; hud(); return; }
            wid = r.value;
            if (!wid || wid.done) { v = wid?.value; continue; }
            return;
        }
    }
    const wait = s => ({ t: 0, tick(dt) { if ((this.t += dt) >= s) this.done = true; } });
    const tween = (s, f) => ({ t: 0, tick(dt) { this.t = Math.min(s, this.t + dt); f(this.t / s); if (this.t >= s) this.done = true; } });
    const until = f => ({ tick() { if (f()) this.done = true; } });

    // Text with a typewriter effect, two lines a page. auto: seconds to wait, then go on.
    function text(str, auto) {
        const lines = wrap(str), pages = [];
        for (let i = 0; i < lines.length; i += 2) pages.push(lines.slice(i, i + 2));
        return {
            p: 0, shown: 0, wait: 0,
            full() { return pages[this.p].join('').length; },
            tick(dt) {
                if (this.shown < this.full()) this.shown += dt * 70;
                else if (auto != null && (this.wait += dt) > auto) this.next();
            },
            key(n) { if (n !== 'a' && n !== 'b') return; if (this.shown < this.full()) this.shown = this.full(); else this.next(); },
            next() { if (this.p + 1 < pages.length) { this.p++; this.shown = 0; this.wait = 0; } else this.done = true; },
            draw() { textBox(pages[this.p], this.shown, auto == null && this.shown >= this.full()); },
        };
    }
    function* say(...lines) { for (const l of lines) yield text(l); }
    function* note(l, auto = 0.9) { yield text(l, auto); }

    // A menu. o: { x, y, w, prompt, cancel, cols, dim(i), info(i) }. Returns index, or -1.
    function choose(items, o = {}) {
        const cols = o.cols || 1, rows = Math.ceil(items.length / cols);
        const w = o.w || Math.max(...items.map(s => s.length)) * 6 + 28, h = rows * 14 + 10;
        const x = o.x ?? W - w - 4, y = o.y ?? (o.prompt ? 136 - h - 2 : 4);
        return {
            i: o.start || 0,
            key(n) {
                const c = this.i % cols, r = Math.floor(this.i / cols);
                if (n === 'up') this.i = ((r + rows - 1) % rows) * cols + c;
                else if (n === 'down') this.i = ((r + 1) % rows) * cols + c;
                else if (n === 'left' && cols > 1) this.i = r * cols + (c + cols - 1) % cols;
                else if (n === 'right' && cols > 1) this.i = r * cols + (c + 1) % cols;
                else if (n === 'a') { if (o.dim?.(this.i)) { k.sfx.fail?.(); return; } this.value = this.i; this.done = true; k.sfx.select?.(); return; }
                else if (n === 'b' && o.cancel !== false) { this.value = -1; this.done = true; return; }
                this.i = Math.min(this.i, items.length - 1);
                k.sfx.move?.();
            },
            draw() {
                if (o.under) o.under();
                if (o.prompt) textBox(wrap(o.prompt), 999, false);
                panel(x, y, w, h);
                items.forEach((s, i) => {
                    const cx = x + 8 + (i % cols) * ((w - 8) / cols), cy = y + 12 + Math.floor(i / cols) * 14;
                    if (i === this.i) txt('▸', cx, cy, C.gold);
                    txt(s, cx + 8, cy, o.dim?.(i) ? C.text3 : C.text);
                });
                if (o.info) o.info(this.i);
            },
        };
    }
    const yesNo = prompt => choose(['Yes', 'No'], { prompt, w: 52 });

    // ================================================================ drawing helpers
    function panel(x, y, w, h, fill = C.surface) {
        px(x, y, w, h, fill);
        px(x, y, w, 1, C.line); px(x, y + h - 1, w, 1, C.line); px(x, y, 1, h, C.line); px(x + w - 1, y, 1, h, C.line);
    }
    function textBox(lines, shown, more) {
        panel(4, 136, W - 8, 40);
        let left = shown;
        lines.forEach((l, i) => { txt(l.slice(0, Math.max(0, Math.floor(left))), 12, 149 + i * 14); left -= l.length; });
        if (more && Math.floor(R.t * 3) % 2) txt('▾', W - 14, 166, C.gold);
    }
    function mon(sp, cx, by, scale, back, clip) {
        const s = sprite(sp), n = s.n * scale;
        if (clip != null) { g.save(); g.beginPath(); g.rect(0, 0, W, clip); g.clip(); }
        g.drawImage(back ? s.back : s.front, Math.round(cx - n / 2), Math.round(by - n), n, n);
        if (clip != null) g.restore();
    }
    const SIL = {};
    function silhouette(sp, color) {
        const key = sp + color;
        if (!SIL[key]) {
            const s = sprite(sp), cv = document.createElement('canvas'); cv.width = cv.height = s.n;
            const c = cv.getContext('2d'); c.drawImage(s.front, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, s.n, s.n);
            SIL[key] = cv;
        }
        return SIL[key];
    }
    function hpBar(x, y, w, d) {
        const f = clamp(d.shown ?? d.hp, 0, d.max) / d.max;
        px(x, y, w, 4, C.bg); px(x, y, Math.ceil(w * f), 4, f > 0.5 ? '#6fae7a' : f > 0.2 ? '#d9c34f' : '#cf6a4f');
    }
    function badge(st, x, y) { if (!st) return; const [t, c] = STATUS[st]; px(x, y - 5, 26, 10, c); txt(t, x + 13, y, C.bg, 'center'); }
    function typeTag(t, x, y) { px(x, y - 5, 40, 10, D.TYPE_COLOR[t]); txt(t.toLowerCase(), x + 20, y, '#16140f', 'center'); }

    // ================================================================ state
    function fresh() {
        return {
            v: 1, map: 'home', x: 4, y: 5, face: 'u', party: [], box: [], bag: {}, money: 3000, flags: {}, certs: 0,
            seen: {}, caught: {}, ret: { map: 'boot', x: 5, y: 5 }, heal: null, repel: 0, starter: null, time: 0,
        };
    }
    // Cheat codes last for the session and live outside S, so they never reach the save.
    const cheat = { share: false, money: false };
    const cash = () => cheat.money ? '₵∞' : `₵${S.money}`;
    const saveKey = () => k.key('daemons.save');
    function save() {
        const strip = d => { const { shown, hit, st, faint, sleep, ...rest } = d; return { ...rest, sleep }; };
        k.store.set(saveKey(), { ...S, party: S.party.map(strip), box: S.box.map(strip) });
    }
    function load() { const s = k.store.get(saveKey(), null); return s?.v === 1 ? s : null; }
    const count = o => Object.keys(o).length;
    function hud() {
        if (!S) { k.stat('dex', `0/${TOTAL}`); k.stat('certs', '0/8'); k.stat('lead', '–'); return; }
        k.stat('dex', `${count(S.caught)}/${TOTAL}`);
        k.stat('certs', `${S.certs}/8`);
        const l = S.party[0];
        k.stat('lead', l ? `${l.sp} ${l.lvl}` : '–');
    }
    function register(sp, caught) {
        S.seen[sp] = 1;
        if (caught) { S.caught[sp] = 1; if (k.best('daemons.best', count(S.caught))) showBest(); }
    }
    const showBest = () => { const b = k.bestOf('daemons.best', null); k.stat('best', b == null ? '–' : `${b}/${TOTAL}`); };
    function addItem(id, n = 1) { S.bag[id] = (S.bag[id] || 0) + n; }
    function heal(all) { all.forEach(d => { d.hp = d.max; d.shown = d.max; d.status = null; d.moves.forEach(m => { m.pp = D.MOVES[m.id][3]; }); }); }
    const alive = () => S.party.filter(d => d.hp > 0);
    const levelOf = l => clamp(l + T().lvl, 2, 100);

    // ================================================================ maps
    let M = null;   // { id, def, w, h, npcs, doors, signs, roofs }
    function compile(id) {
        const def = MAPS[id], rows = def.rows, w = rows[0].length, h = rows.length;
        const doors = {}, signs = {};
        let di = 0, si = 0;
        rows.forEach((r, y) => [...r].forEach((c, x) => {
            if (c === 'D') doors[x + ',' + y] = def.doors[di++];
            if (c === 'S') signs[x + ',' + y] = def.signs[si++];
        }));
        // Roof blocks get a label on their bottom row.
        const roofs = [], seen = new Set();
        rows.forEach((r, y) => [...r].forEach((c, x) => {
            if (!LABEL[c] || seen.has(x + ',' + y)) return;
            let x1 = x, y1 = y;
            while (rows[y][x1 + 1] === c) x1++;
            while (rows[y1 + 1]?.[x] === c) y1++;
            for (let j = y; j <= y1; j++) for (let i = x; i <= x1; i++) seen.add(i + ',' + j);
            roofs.push({ c, x, y, x1, y1 });
        }));
        const variant = S.house ?? 0;
        let list = def.npcs || [];
        if (id === 'house') { const town = MAPS[S.ret.map]; list = town.houses ? [town.houses[variant]] : []; }
        const npcs = list.map((n, i) => ({ ...n, i, home: [n.x, n.y], walkT: 1 + Math.random() * 3, mv: null }))
            .filter(n => (!n.if || S.flags[n.if]) && (!n.unless || !S.flags[n.unless]));
        return { id, def, w, h, npcs, doors, signs, roofs, key: id === 'house' ? `house:${S.ret.map}:${variant}` : id };
    }
    function enter(id, x, y, face) {
        S.map = id; S.x = x; S.y = y; if (face) S.face = face;
        M = compile(id);
        R.walk = null; R.banner = M.def.kind === 'inside' && id !== 'council' ? 0 : 2;
        const song = M.def.song;
        if (R.scene === 'world') music.play(song, D.SONGS[song]);
    }
    const flag = (name, map = M.id) => S.flags[`${map}:${name}`];
    function tileRaw(x, y) { return M.def.rows[y]?.[x] ?? null; }
    function tile(x, y) {
        const c = tileRaw(x, y);
        if (c === 'x' && S.flags[`cut:${M.id}:${x},${y}`]) return '.';
        if (c === 'g') return gateOpen(x, y) ? '_' : '|';
        return c;
    }
    function gateOpen(x, y) {
        const name = M.def.gates?.[y];
        if (!name) return false;
        if (M.id === 'council') return !!S.flags[`council:${name}`];
        if (M.def.quiz) return !!flag(M.def.quiz[x + ',' + y]?.[0]);
        return !!flag(name);
    }
    const npcAt = (x, y) => M.npcs.find(n => (n.mv ? n.mv.tx === x && n.mv.ty === y : false) || (n.x === x && n.y === y));
    const itemAt = (x, y) => (M.def.items || []).find(([ix, iy]) => ix === x && iy === y && !S.flags[`i:${M.key}:${ix},${iy}`]);
    const legendAt = (x, y) => (M.def.legends || []).find(l => l.x === x && l.y === y && !S.flags[l.flag] && (!l.if || S.flags[l.if]));
    function blocked(x, y) {
        const c = tile(x, y);
        return c == null || !WALK.has(c) || !!npcAt(x, y) || !!itemAt(x, y) || !!legendAt(x, y) || (x === S.x && y === S.y);
    }
    const outside = (x, y) => x < 0 || y < 0 || x >= M.w || y >= M.h;
    const beaten = n => S.flags[`t:${M.key}:${n.i}`];

    // ================================================================ overworld
    function startWalk(tx, ty, o = {}) {
        const run = held.b && !o.slide && !o.hop;
        R.walk = { fx: S.x, fy: S.y, tx, ty, t: 0, dur: o.hop ? 0.34 : o.slide ? 0.09 : run ? 0.12 : 0.2, hop: o.hop, slide: o.slide, dir: S.face };
        R.frame = (R.frame || 0) ^ 1;
        if (o.hop) k.sfx.move?.();
    }
    function tryMove(dir) {
        S.face = dir;
        const [dx, dy] = DIRS[dir], nx = S.x + dx, ny = S.y + dy;
        if (outside(nx, ny)) return leave(dir);
        if (tile(nx, ny) === 'v') { if (dir === 'd' && !blocked(nx, ny + 1)) startWalk(nx, ny + 1, { hop: true }); return; }
        if (tile(nx, ny) === 'D' && dir !== 'u') return;
        if (!blocked(nx, ny)) startWalk(nx, ny);
        else if ((R.bump = (R.bump || 0) + 1) % 8 === 1) k.sfx.move?.();
    }
    function leave(dir) {
        const side = { u: 'n', d: 's', l: 'w', r: 'e' }[dir], ex = M.def.exits?.[side];
        if (!ex) return;
        const [to, off, need] = ex;
        if (need === 'starter' && !S.party.length) return run(blockedByOps());
        if (typeof need === 'number' && S.certs < need) return run(say(`A sign: certified admins only. ${need} ${need === 1 ? 'cert' : 'certs'} needed past this point`));
        const t = MAPS[to], tw = t.rows[0].length, th = t.rows.length;
        const [ax, ay] = side === 'n' ? [S.x + off, th - 1] : side === 's' ? [S.x + off, 0] : side === 'w' ? [tw - 1, S.y + off] : [0, S.y + off];
        run(warp(to, ax, ay, dir, true));
    }
    function* warp(to, x, y, face, quick) {
        yield tween(quick ? 0.15 : 0.25, t => { R.fade = t; });
        enter(to, x, y, face);
        yield tween(quick ? 0.15 : 0.25, t => { R.fade = 1 - t; });
        R.fade = 0;
    }
    function arrive() {
        const dir = R.walk.dir;
        S.x = R.walk.tx; S.y = R.walk.ty; R.walk = null;
        const c = tile(S.x, S.y);
        if (c === 'D') {
            const dest = M.doors[S.x + ',' + S.y], [id, v] = dest.split(':');
            S.ret = { map: M.id, x: S.x, y: S.y + 1 }; S.house = v != null ? +v : undefined;
            const mat = MAPS[id].rows.findIndex(r => r.includes('m'));
            return run(warp(id, MAPS[id].rows[mat].indexOf('m'), mat - 1, 'u'));
        }
        if (c === 'm') return run(warp(S.ret.map, S.ret.x, S.ret.y, 'd'));
        const pad = M.def.pads?.[S.x + ',' + S.y];
        if (pad) return run(teleport(pad));
        const slide = c === '*' ? dir : ARROW[c];
        if (slide) {
            S.face = slide;
            const [dx, dy] = DIRS[slide];
            if (!blocked(S.x + dx, S.y + dy)) return startWalk(S.x + dx, S.y + dy, { slide: true });
        }
        for (const ev of M.def.events || []) {
            const [x0, y0, x1, y1] = ev.at;
            if (!S.flags[ev.flag] && S.x >= x0 && S.x <= x1 && S.y >= y0 && S.y <= y1) return run(SCRIPTS[ev.script]());
        }
        if (spotted()) return;
        if (S.repel > 0 && --S.repel === 0) run(say('The firewall rule expired'));
        const wild = M.def.wild;
        if (wild && (c === ',' || wild.all) && Math.random() < T().enc * (wild.all && c !== ',' ? 0.6 : 1) && alive().length) {
            const total = wild.list.reduce((a, [, w]) => a + w, 0);
            let r = Math.random() * total, sp = wild.list[0][0];
            for (const [s, w] of wild.list) { if ((r -= w) < 0) { sp = s; break; } }
            const lvl = wild.lv[0] + rnd(wild.lv[1] - wild.lv[0] + 1);
            if (S.repel > 0 && lvl < S.party[0].lvl) return;
            run(battleScript({ wild: D.make(sp, lvl) }));
        }
    }
    function* teleport([x, y]) {
        k.sfx.select?.();
        yield tween(0.3, t => { R.fade = t; R.spin = t; });
        S.x = x; S.y = y;
        yield tween(0.3, t => { R.fade = 1 - t; R.spin = 1 - t; });
        R.fade = 0; R.spin = 0;
    }
    // A trainer who can see you walks over and challenges you.
    function spotted() {
        for (const n of M.npcs) {
            if (!n.trainer || !n.trainer.sight || beaten(n) || n.quizFor) continue;
            const [dx, dy] = DIRS[n.face];
            for (let i = 1; i <= n.trainer.sight; i++) {
                const x = n.x + dx * i, y = n.y + dy * i;
                if (x === S.x && y === S.y) { run(challenge(n, i - 1)); return true; }
                const c = tile(x, y);
                if (!c || !WALK.has(c) || npcAt(x, y)) break;
            }
        }
        return false;
    }
    function* challenge(n, steps) {
        R.emote = { n, t: 0.7 }; k.sfx.select?.();
        music.play('trainer-see', { bpm: 150, root: 57, scale: 'minor', prog: [0, 6], seed: 8, bass: 'drive' });
        yield wait(0.7);
        R.emote = null;
        for (let s = 0; s < steps; s++) yield* npcStep(n, n.face);
        S.face = BACK[n.face];
        yield* trainerBattle(n);
    }
    function* npcStep(n, dir) {
        const [dx, dy] = DIRS[dir];
        n.face = dir; n.mv = { tx: n.x + dx, ty: n.y + dy, t: 0 };
        yield until(() => !n.mv);
    }
    function moveNpcs(dt) {
        for (const n of M.npcs) {
            if (n.mv) {
                n.mv.t += dt / 0.2;
                if (n.mv.t >= 1) { n.x = n.mv.tx; n.y = n.mv.ty; n.mv = null; n.frame ^= 1; }
                continue;
            }
            if (co || n.trainer || n.leader != null || n.script || n.look === LOOKS.guard) continue;
            if ((n.walkT -= dt) > 0) continue;
            n.walkT = 1.5 + Math.random() * 3;
            const dir = 'udlr'[rnd(4)], [dx, dy] = DIRS[dir], x = n.x + dx, y = n.y + dy;
            n.face = dir;
            if (n.walk !== false && Math.abs(x - n.home[0]) + Math.abs(y - n.home[1]) <= 2 && !blocked(x, y) && !(R.walk && R.walk.tx === x && R.walk.ty === y) && !COUNTERS.has(tile(x, y)) && M.def.kind !== 'inside')
                n.mv = { tx: x, ty: y, t: 0 };
        }
    }
    function interact() {
        const [dx, dy] = DIRS[S.face], fx = S.x + dx, fy = S.y + dy;
        const n = npcAt(fx, fy);
        if (n && !n.mv) return run(talk(n));
        const c = tile(fx, fy), it = itemAt(fx, fy), lg = legendAt(fx, fy);
        if (it) return run(pickUp(it));
        if (lg) return run(legend(lg));
        if (c === 'S') return run(say(M.signs[fx + ',' + fy]));
        if (c === 'U') return run(nurse());
        if (c === '$') return run(shop());
        if (c === 'T') return run(storage());
        if (c === 't') return run(bench(fx));
        if (c === 'x') return run(snip(fx, fy));
        if (c === 'q') return run(breaker(fx, fy));
        if (c === '|') return run(gate(fx, fy));
        if (c === '~') return run(say('Coolant. Cold enough to keep a rack running, too deep to wade'));
        if (c === '#' && M.def.kind !== 'inside') return run(say('A rack of servers. The fans roar'));
        if (c === '%') return run(say('A retired rack. Its lights still blink now and then'));
        if (c === 'k') return run(say(['Manuals, cables and spare fans', 'Boxes of hooks, all empty', 'A shelf of old hard drives'][(fx + fy) % 3]));
        if (c === '=') return run(say('A desk. Someone left a terminal logged in'));
    }

    // ================================================================ talk & scripts
    function* talk(n) {
        n.face = BACK[S.face];
        if (n.script) return yield* SCRIPTS[n.script](n);
        if (n.trainer && !beaten(n) && !n.quizFor) return yield* trainerBattle(n);
        if (n.quizFor && !beaten(n)) return yield* say(`${n.trainer.name}: Answer the gate's question. Get it wrong and you face me`);
        if (n.trainer) return yield* say(`${n.trainer.name}: ${n.trainer.lose}`);
        if (n.gift) {
            const f = `g:${M.key}:${n.i}`;
            if (!S.flags[f]) {
                yield* say(...n.say);
                S.flags[f] = 1; addItem(n.gift);
                yield* fanfare('item', `You got ${D.itemName(n.gift)}`);
                return;
            }
            return yield* say(...(n.after || n.say));
        }
        yield* say(...n.say);
    }
    function* fanfare(name, line) {
        let done = false;
        music.jingle(name, D.SONGS[name], () => { done = true; });
        yield text(line);
        yield until(() => done);
        restoreMusic();
    }
    function restoreMusic() {
        if (R.scene === 'title') music.play('title', D.SONGS.title);
        else if (R.scene === 'battle' && B) music.play(B.song, D.SONGS[B.song]);
        else if (M) { music.playing = null; music.play(M.def.song, D.SONGS[M.def.song]); }
    }
    function* pickUp([x, y, id, n = 1]) {
        S.flags[`i:${M.key}:${x},${y}`] = 1;
        addItem(id, n);
        yield* fanfare('item', `Found ${n > 1 ? n + ' × ' : ''}${D.itemName(id)}`);
    }
    function* nurse() {
        const i = yield yesNo('Restart your daemons? It only takes a moment');
        if (i !== 0) return yield* say('Come back any time');
        heal(S.party);
        if (M.id === 'center') S.heal = { ret: { ...S.ret } };
        yield* fanfare('heal', 'Your daemons are fully restarted');
        yield* say('Good luck out there');
    }
    function* blockedByOps() {
        yield* say('A voice calls from the lab: Wait. The cable runs are full of wild daemons', 'Come to the lab and take one of mine first');
        S.face = 'd';
    }
    function* bench(x) {
        if (S.starter) return yield* say(S.starter === STARTERS[x - 5] || RIVAL_PICK[S.starter] === STARTERS[x - 5] ? 'Nothing here now' : 'Ops lead: That one stays with the lab');
        const sp = STARTERS[x - 5];
        const types = D.typesOf(sp).join(' and ').toLowerCase();
        R.peek = sp;
        const i = yield yesNo(`It's ${sp}, a ${types} daemon. Take it?`);
        R.peek = null;
        if (i !== 0) return;
        S.starter = sp;
        const d = D.make(sp, 5);
        S.party.push(d); register(sp, true);
        yield* fanfare('item', `You took ${sp}`);
        const rival = RIVAL_PICK[sp];
        yield* say(`Rook: Then I'll take ${rival}. It beats yours`, 'Rook: Let\'s see what they can do');
        const win = yield* trainerBattle({ trainer: { cls: 'Rival', name: 'Rook', team: rivalTeam('lab'), lose: 'Rook: Huh. Beginner’s luck' }, rival: true, practice: true });
        S.flags.rival1 = 1;
        heal(S.party);
        yield* say(win ? 'Rook: I\'ll train harder. See you out there' : 'Rook: Told you. See you out there');
        M.npcs = M.npcs.filter(n => n.id !== 'rookLab');
        yield* say('Ops lead: Take these hooks too. Weaken a wild daemon, then hook it', 'Ops lead: Your registry fills in as you meet them. Go and see the world');
        addItem('hook', 5);
        yield* fanfare('item', 'You got 5 hooks');
        save();
    }
    function rivalTeam(which) {
        const line = LINES[RIVAL_PICK[S.starter] || 'inetd'];
        return RIVAL[which].map(([sp, l, stage]) => D.make(sp === '*' ? line[stage] : sp, which === 'lab' ? l : levelOf(l)));
    }
    function* rivalMeet(which, flagName, hello, bye) {
        R.rival = { x: S.x, y: S.y - 2 };
        yield* say(...hello);
        const n = { trainer: { cls: 'Rival', name: 'Rook', team: rivalTeam(which), lose: bye[0] }, rival: true };
        const won = yield* trainerBattle(n);
        R.rival = null;
        if (won) { S.flags[flagName] = 1; yield* say(...bye.slice(1)); }
    }
    function* snip(x, y) {
        if (S.certs < 2) return yield* say('Zip ties hold the cables tight. With the Chill cert you could snip them');
        const i = yield yesNo('Zip ties hold the cables tight. Snip them?');
        if (i !== 0) return;
        S.flags[`cut:${M.id}:${x},${y}`] = 1; k.sfx.fixed?.();
        yield* say('Snip. The way is clear');
    }
    function* breaker(x, y) {
        const f = `${M.id}:q:${x},${y}`;
        if (S.flags[f]) return yield* say('This breaker is already on');
        S.flags[f] = 1; k.sfx.fixed?.();
        const all = M.def.rows.flatMap((r, yy) => [...r].map((c, xx) => (c === 'q' ? `${M.id}:q:${xx},${yy}` : null))).filter(Boolean);
        if (all.every(q => S.flags[q])) { S.flags[`${M.id}:breakers`] = 1; yield* say('Clunk. Somewhere, a gate slides open'); }
        else yield* say('Clunk. One breaker on. There must be another');
    }
    function* gate(x, y) {
        const q = M.def.quiz?.[x + ',' + y];
        if (!q) return yield* say('A locked gate');
        const [name, question, answers, right] = q;
        yield* say('The gate has a question for you');
        const i = yield choose(answers, { prompt: question, cancel: false });
        if (i === right) { S.flags[`${M.id}:${name}`] = 1; k.sfx.fixed?.(); return yield* say('Correct. The gate slides open'); }
        k.sfx.fail?.();
        yield* say('Wrong answer');
        const t = M.npcs.find(n => n.quizFor === name);
        if (t && !beaten(t)) { const won = yield* trainerBattle(t); if (!won) return; }
        S.flags[`${M.id}:${name}`] = 1;
        yield* say('The gate slides open anyway');
    }
    function* legend(l) {
        yield* say(`The air hums. It's ${l.sp}`);
        const d = D.make(l.sp, l.lvl);
        const r = yield* battleScript({ wild: d, legend: true });
        if (r === 'won' || r === 'caught') S.flags[l.flag] = 1;
    }

    const SCRIPTS = {
        *ops() {
            if (!S.starter) return yield* say('Ops lead: There you are. Three daemons on the bench, one for you', 'Ops lead: Take your pick. Rook already has an eye on one');
            if (S.certs < 8) return yield* say(`Ops lead: ${count(S.caught)} of ${TOTAL} registered. Keep going`, 'Ops lead: The gym leads hand out certs. Eight of them opens the Root road');
            yield* say(`Ops lead: ${count(S.caught)} of ${TOTAL} registered, and all eight certs. Impressive`);
        },
        *rookLab() { yield* say('Rook: Go on, pick one. I\'ll take whichever beats yours'); },
        *rival2() {
            yield* rivalMeet('rival2', 'rival2', ['Rook: Hey. You made it past Tobin too?', 'Rook: Good. I need someone to practice on'],
                ['Rook: Hm. You’re getting good', 'Rook: The gym in Spool is next. Don’t fall behind']);
        },
        *rival3() {
            yield* rivalMeet('rival3', 'rival3', ['Rook: Five certs. Same as me', 'Rook: Let’s settle who’s ahead'],
                ['Rook: Fine. You’re ahead. For now', 'Rook: I’ll see you at the council']);
        },
    };

    // ================================================================ trainers
    function* trainerBattle(n) {
        const tr = n.trainer;
        let team = tr.team.length && Array.isArray(tr.team[0]) ? tr.team.map(([sp, l]) => D.make(sp, levelOf(l))) : tr.team;
        if (n.rival === 'champ') team = rivalTeam('champ');
        if (tr.intro) yield* say(`${tr.name}: ${tr.intro}`);
        if (n.rival === 'champ') yield* say('Rook: Took you long enough. I beat all three of them first', 'Rook: Which makes me root. Unless you can change that');
        const r = yield* battleScript({ trainer: { ...tr, team, leader: n.leader, rival: n.rival }, practice: n.practice });
        if (r !== 'won') return false;
        if (n.i != null) S.flags[`t:${M.key}:${n.i}`] = 1;
        if (n.leader != null && typeof n.leader === 'number') {
            S.flags[`cert${n.leader}`] = 1;
            S.certs = Math.max(S.certs, n.leader + 1);
            yield* say(`${tr.name}: ${tr.lose}`);
            yield* fanfare('cert', `You got the ${D.CERTS[n.leader][0]}`);
            if (tr.module) { addItem('mod:' + tr.module); yield* fanfare('item', `${tr.name} gave you Module: ${tr.module}`); }
            save();
        } else if (typeof n.leader === 'string') {
            S.flags[`council:${n.leader}`] = 1;
            if (n.rival === 'champ') return yield* ending(), true;
            yield* say(`${tr.name}: ${tr.lose}`);
            yield* say('Behind you, the next door slides open');
        } else if (tr.lose && !n.rival) yield* say(`${tr.name}: ${tr.lose}`);
        else if (n.rival) yield* say(tr.lose);
        return true;
    }
    function* ending() {
        S.flags.champion = 1;
        R.scene = 'ending'; R.endT = 0;
        music.play('ending', D.SONGS.ending);
        yield* say('Rook: ...You actually did it', 'Rook: Fine. You’re root. Look after the place', 'Ops lead: Every daemon in the building answers to you now');
        k.unlock('sysadmin');
        k.sfx.trophy?.();
        heal(S.party);
        S.ret = { map: 'boot', x: 5, y: 5 };
        enter('home', 4, 5, 'd');
        save();
        R.mode = 'over';
        k.overlay('Root access', 'You are root',
            `You beat the Root council with ${S.party.map(d => d.sp).join(', ')}. ${count(S.caught)} of ${TOTAL} daemons registered, all eight certs. The game saved: a legendary daemon now waits deep in the Root road.${k.cheatNote()}`, 'Keep playing');
        if (k.diffBox) k.diffBox.hidden = true;   // the save slot follows difficulty: no switching here
        R.scene = 'world';
    }

    // ================================================================ battle
    function* battleScript(o) {
        const wild = !!o.wild, foes = wild ? [o.wild] : o.trainer.team;
        const song = o.legend ? 'legend' : wild ? 'wild' : o.trainer.leader != null || o.trainer.rival ? 'leader' : 'trainer';
        B = { wild, tr: o.trainer, foes, foe: foes[0], me: null, parts: new Set(), intro: 1, song, trItems: o.trainer?.leader != null ? 2 : 0, runs: 0, practice: o.practice, legend: o.legend };
        foes.forEach(d => { d.shown = d.hp; d.st = { atk: 0, def: 0, spd: 0, acc: 0 }; });
        music.play(song, D.SONGS[song]);
        R.wipe = { t: 0, kind: wild ? 'bars' : 'spiral' };
        yield tween(0.8, t => { R.wipe.t = t; });
        R.scene = 'battle'; R.wipe = null; R.evolve = [];
        yield tween(0.6, t => { B.intro = 1 - t; });
        register(B.foe.sp);
        if (wild) yield* say(o.legend ? `${B.foe.sp} blocks the way` : `A wild ${B.foe.sp} appeared`);
        else yield* say(`${B.tr.cls} ${B.tr.name} wants to battle`, `${B.tr.name} sent out ${B.foe.sp}`);
        yield* sendOut(alive()[0]);
        let result;
        for (;;) {
            const act = yield* chooseAction();
            result = yield* turn(act);
            if (result) break;
        }
        // Wrap up
        S.party.forEach(d => { delete d.st; d.sleep = d.status === 'hung' ? d.sleep : undefined; });
        if (result === 'won' && !wild) {
            const pay = Math.round((B.tr.leader != null || B.tr.rival ? 80 : 20) * B.foes.at(-1).lvl * T().money);
            music.jingle('win', D.SONGS.win);
            yield* say(`You beat ${B.tr.cls} ${B.tr.name}`, `You got ₵${pay} for winning`);
            S.money += pay;
        }
        if (result === 'lost') {
            if (B.practice) { yield* say('Rook: Ha. Good battle, though'); }
            else {
                const lost = cheat.money ? 0 : Math.floor(S.money / 2);
                S.money -= lost;
                yield* say('Every one of your daemons has stopped', `You dropped ₵${lost} and rushed back to the UPS`);
            }
        }
        for (const d of R.evolve) if (d.hp > 0 || result !== 'lost') yield* evolve(d);
        R.evolve = [];
        yield tween(0.3, t => { R.fade = t; });
        R.scene = 'world'; B = null;
        if (result === 'lost' && !o.practice) {
            heal(S.party);
            if (S.heal) { S.ret = { ...S.heal.ret }; enter('center', 5, 3, 'u'); } else enter('home', 4, 5, 'u');
        } else restoreMusic();
        yield tween(0.3, t => { R.fade = 1 - t; });
        R.fade = 0;
        hud();
        if (result === 'lost' && !o.practice) save();
        return result;
    }
    const nameOf = d => (d === B.me ? d.sp : B.wild ? `Wild ${d.sp}` : `Foe ${d.sp}`);
    function* sendOut(d) {
        if (B.me) B.me.st = { atk: 0, def: 0, spd: 0, acc: 0 };
        B.me = d; d.shown = d.hp; d.faint = 0; d.st = { atk: 0, def: 0, spd: 0, acc: 0 };
        B.parts.add(d);
        B.meIn = 1;
        yield* note(`Go, ${d.sp}`, 0.4);
        yield tween(0.3, t => { B.meIn = 1 - t; });
    }
    function* chooseAction() {
        for (;;) {
            const me = B.me;
            const i = yield choose(['Fight', 'Bag', 'Daemons', 'Run'], { cols: 2, x: 168, y: 136, w: 148, cancel: false, under: () => textBox([`What will ${me.sp} do?`], 999, false), start: B.lastMain || 0 });
            B.lastMain = i;
            if (i === 0) {
                if (me.moves.every(m => m.pp <= 0)) { yield* say(`${me.sp} has no PP left`); return { move: 'Thrash' }; }
                const m = yield moveMenu(me);
                if (m < 0) continue;
                if (me.moves[m].pp <= 0) { yield* say('No PP left for that move'); continue; }
                return { move: me.moves[m].id };
            }
            if (i === 1) { const r = yield* bagScreen(true); if (r) return r; continue; }
            if (i === 2) {
                const p = yield partyScreen({ battle: true });
                if (p < 0) continue;
                if (S.party[p] === me) { yield* say(`${me.sp} is already out`); continue; }
                if (S.party[p].hp <= 0) { yield* say(`${S.party[p].sp} has stopped`); continue; }
                return { swap: p };
            }
            if (i === 3) {
                if (!B.wild) { yield* say('No running from a trainer battle'); continue; }
                return { run: true };
            }
        }
    }
    function moveMenu(d, learning) {
        return {
            i: 0,
            key(n) {
                const len = d.moves.length + (learning ? 1 : 0);
                if (n === 'up') this.i = (this.i + len - 1) % len;
                else if (n === 'down') this.i = (this.i + 1) % len;
                else if (n === 'a') { this.value = this.i >= d.moves.length ? -1 : this.i; this.done = true; }
                else if (n === 'b') { this.value = -1; this.done = true; }
                k.sfx.move?.();
            },
            draw() {
                const y0 = learning ? 40 : 136;
                panel(4, y0, 200, learning ? 92 : 40);
                const rows = [...d.moves.map(m => m.id), ...(learning ? [learning] : [])];
                rows.forEach((id, i) => {
                    const yy = y0 + 10 + i * (learning ? 15 : 8.5), m = D.MOVES[id];
                    if (i === this.i) txt('▸', 10, yy, C.gold);
                    txt(id, 18, yy, i === d.moves.length ? C.gold : C.text, 'left', learning ? 12 : 10);
                    if (learning) txt(`${m[0].toLowerCase()} ${m[1] || '–'}`, 196, yy, D.TYPE_COLOR[m[0]], 'right');
                });
                const cur = rows[this.i];
                panel(206, y0, 110, learning ? 92 : 40);
                if (cur && this.i < d.moves.length) {
                    const mv = d.moves[this.i], m = D.MOVES[mv.id];
                    txt(`PP ${mv.pp}/${m[3]}`, 214, y0 + 12, mv.pp ? C.text : C.bad);
                    typeTag(m[0], 214, y0 + 28);
                    txt(m[1] ? `pow ${m[1]}` : 'status', 308, y0 + 28, C.text2, 'right');
                } else if (cur) { typeTag(D.MOVES[cur][0], 214, y0 + 28); txt('new move', 214, y0 + 12, C.gold); }
                if (learning) textBox([`Which move should ${d.sp} forget?`], 999, false);
            },
        };
    }
    function order(meMove, foeMove) {
        const pri = m => (D.MOVES[m][4] === 'prio' ? 1 : 0);
        const spd = d => d.spd * stageMul(d.st.spd) * (d.status === 'throt' ? 0.5 : 1);
        const meFirst = pri(meMove) !== pri(foeMove) ? pri(meMove) > pri(foeMove) : spd(B.me) !== spd(B.foe) ? spd(B.me) > spd(B.foe) : Math.random() < 0.5;
        return meFirst ? [[B.me, meMove], [B.foe, foeMove]] : [[B.foe, foeMove], [B.me, meMove]];
    }
    function foePick() {
        const f = B.foe, ms = f.moves.filter(m => m.pp > 0);
        if (!ms.length) return 'Thrash';
        if (B.wild) return ms[rnd(ms.length)].id;
        const target = D.typesOf(B.me.sp), smart = k.diff === 'hard' ? 1 : 0.6;
        let best = null, bestScore = -1;
        for (const m of ms) {
            const [type, pow, acc, , fx] = D.MOVES[m.id];
            let s;
            if (pow) s = pow * D.eff(type, target) * (D.typesOf(f.sp).includes(type) ? 1.5 : 1) * acc / 100;
            else if (['hot', 'leak', 'throt', 'hung'].includes(fx)) s = B.me.status ? 0 : 45;
            else if (fx === 'heal') s = f.hp < f.max * 0.4 ? 90 : 0;
            else s = 25;
            s *= smart === 1 ? 1 : 0.7 + Math.random() * 0.6;
            if (s > bestScore) { bestScore = s; best = m.id; }
        }
        return best;
    }
    function* turn(act) {
        const foeAct = B.trItems > 0 && B.foe.hp < B.foe.max * 0.25 && B.foe.hp > 0 ? 'item' : foePick();
        const foeGo = function* () {
            if (foeAct === 'item') {
                B.trItems--;
                B.foe.hp = Math.min(B.foe.max, B.foe.hp + 60);
                yield* note(`${B.tr.name} used a hotpatch on ${B.foe.sp}`);
                yield until(() => B.foe.shown === B.foe.hp);
            } else yield* useMove(B.foe, B.me, foeAct);
        };
        if (act.run) {
            B.runs++;
            const f = (B.me.spd * 128 / Math.max(1, B.foe.spd) + 30 * B.runs) % 256;
            if (B.me.spd >= B.foe.spd || Math.random() * 256 < f) { k.sfx.move?.(); yield* note('Got away safely', 0.6); return 'ran'; }
            yield* note('Could not get away');
            yield* foeGo();
        } else if (act.swap != null) {
            yield* note(`${B.me.sp}, come back`, 0.5);
            yield* sendOut(S.party[act.swap]);
            yield* foeGo();
        } else if (act.item) {
            const r = yield* useItem(act.item, act.target, true);
            if (r) return r;
            yield* foeGo();
        } else {
            for (const [a, m] of order(act.move, foeAct === 'item' ? 'Signal' : foeAct)) {
                if (a.hp <= 0) continue;
                if (a === B.foe) yield* foeGo(); else yield* useMove(B.me, B.foe, m);
                if (B.foe.hp <= 0 || B.me.hp <= 0) break;
            }
        }
        for (const d of [B.me, B.foe]) {
            if (d.hp <= 0 || !(d.status === 'hot' || d.status === 'leak')) continue;
            if (B.foe.hp <= 0 || B.me.hp <= 0) break;
            yield* note(`${nameOf(d)} ${d.status === 'hot' ? 'is overheating' : 'is leaking memory'}`, 0.6);
            yield* hurt(d, Math.max(1, Math.floor(d.max / (d.status === 'leak' ? 8 : 16))));
        }
        return yield* faints();
    }
    function* hurt(d, n) {
        d.hp = Math.max(0, d.hp - n); d.hit = 0.5;
        k.sfx[d === B.foe ? 'fixed' : 'fail']?.();
        yield until(() => d.shown === d.hp && !(d.hit > 0));
    }
    function* useMove(a, d, id) {
        const who = nameOf(a), foe = a === B.foe;
        if (a.status === 'hung') {
            if (--a.sleep <= 0) { a.status = null; yield* note(`${who} came back up`, 0.6); }
            else return yield* note(`${who} is hung`, 0.7);
        }
        if (a.status === 'throt' && Math.random() < 0.25) return yield* note(`${who} is throttled and can't move`, 0.7);
        const mv = a.moves.find(m => m.id === id);
        if (mv) mv.pp = Math.max(0, mv.pp - 1);
        const [type, pow, acc, , fx, chance] = D.MOVES[id];
        yield* note(`${who} used ${id}`, 0.5);
        if (fx?.startsWith('+') || fx === 'heal') {
            yield fxAnim('self', type, a);
            if (fx === 'heal') {
                if (a.hp >= a.max) return yield* note('But it is already fully up', 0.7);
                a.hp = Math.min(a.max, a.hp + Math.ceil(a.max / 2));
                yield until(() => a.shown === a.hp);
                return yield* note(`${who} restored some HP`, 0.6);
            }
            for (const [, stat, n] of fx.matchAll(/([a-z]+)(\d)/g)) yield* raise(a, stat, +n);
            return;
        }
        if (Math.random() * 100 > acc * stageMul(a.st.acc) && fx !== 'lvl') return yield* note('It missed', 0.7);
        const e = D.eff(type, D.typesOf(d.sp));
        if (!pow) {
            if (e === 0) return yield* note(`It doesn't affect ${nameOf(d)}`, 0.8);
            yield fxAnim(type, type, d, a);
            return yield* secondary(d, fx, 100);
        }
        if (e === 0) return yield* note(`It doesn't affect ${nameOf(d)}`, 0.8);
        yield fxAnim(type, type, d, a);
        const hits = fx === 'multi' ? 2 + [0, 0, 1, 1, 2, 3][rnd(6)] : 1;
        let crit = false, n = 0, total = 0;
        for (; n < hits && d.hp > 0; n++) {
            crit = Math.random() < (fx === 'crit' ? 1 / 8 : 1 / 16);
            const A = a.atk * stageMul(a.st.atk) * (a.status === 'hot' ? 0.5 : 1), Df = d.def * stageMul(d.st.def);
            let dmg = ((2 * a.lvl / 5 + 2) * pow * A / Df) / 50 + 2;
            dmg *= (D.typesOf(a.sp).includes(type) ? 1.5 : 1) * e * (crit ? 1.5 : 1) * (0.85 + Math.random() * 0.15);
            if (fx === 'lvl') dmg = a.lvl;
            dmg = Math.max(1, Math.floor(dmg));
            total += Math.min(dmg, d.hp);
            if (crit || e > 1) R.shake = 0.3;
            yield* hurt(d, dmg);
        }
        if (hits > 1) yield* note(`Hit ${n} times`, 0.6);
        if (crit) yield* note('A critical hit', 0.6);
        if (e > 1) yield* note('It hit a weak spot', 0.7);
        else if (e < 1) yield* note('It barely registered', 0.7);
        if (fx === 'drain' && total) { a.hp = Math.min(a.max, a.hp + Math.ceil(total / 2)); yield until(() => a.shown === a.hp); yield* note(`${nameOf(d)} had its memory drained`, 0.6); }
        if ((fx === 'recoil' || id === 'Thrash') && total && a.hp > 0) { yield* note(`${who} is hurt by the recoil`, 0.6); yield* hurt(a, Math.max(1, Math.floor(total / 4))); }
        if (d.hp > 0 && fx && chance) yield* secondary(d, fx, chance);
        void foe;
    }
    function* secondary(d, fx, chance) {
        if (Math.random() * 100 >= chance) return;
        const m = fx.match(/^([a-z]+)-(\d)$/);
        if (m) return yield* raise(d, m[1], -m[2]);
        if (!STATUS[fx]) return;
        if (d.status) return chance === 100 ? yield* note('It had no effect', 0.7) : undefined;
        const immune = (fx === 'hot' && D.typesOf(d.sp).includes('CPU')) || (fx === 'throt' && D.typesOf(d.sp).includes('POWER'));
        if (immune) return chance === 100 ? yield* note('It had no effect', 0.7) : undefined;
        d.status = fx; if (fx === 'hung') d.sleep = 1 + rnd(3);
        yield* note(`${nameOf(d)} ${STATUS_TEXT[fx]}`, 0.7);
    }
    function* raise(d, stat, n) {
        const name = { atk: 'attack', def: 'defence', spd: 'speed', acc: 'accuracy' }[stat];
        const before = d.st[stat];
        d.st[stat] = clamp(before + n, -6, 6);
        if (d.st[stat] === before) return yield* note(`${nameOf(d)}'s ${name} won't go any ${n > 0 ? 'higher' : 'lower'}`, 0.7);
        yield* note(`${nameOf(d)}'s ${name} ${n > 0 ? 'rose' : 'fell'}${Math.abs(n) > 1 ? ' sharply' : ''}`, 0.7);
    }
    function* faints() {
        if (B.foe.hp <= 0) {
            const f = B.foe;
            f.faint = 0; yield tween(0.4, t => { f.faint = t; });
            k.sfx.fixed?.();
            yield* note(`${nameOf(f)} stopped`, 0.7);
            const gain = Math.max(1, Math.floor(D.baseXp(f.sp) * f.lvl / 5 * (B.wild ? 1 : 1.5) * T().xp));
            const got = [...B.parts].filter(d => d.hp > 0 && S.party.includes(d));
            for (const d of got) yield* giveXp(d, Math.floor(gain / got.length * (got.length > 1 ? 1.5 : 1)));
            if (S.bag.share || cheat.share) for (const d of S.party) if (!got.includes(d) && d.hp > 0) yield* giveXp(d, Math.floor(gain / 2), true);
            B.parts = new Set([B.me]);
            const next = B.foes.find(d => d.hp > 0);
            if (!next) return 'won';
            B.foe = next; next.shown = next.hp; register(next.sp);
            B.foeIn = 1;
            yield* note(`${B.tr.name} sent out ${next.sp}`, 0.5);
            yield tween(0.3, t => { B.foeIn = 1 - t; });
        }
        if (B.me.hp <= 0) {
            const m = B.me;
            m.faint = 0; yield tween(0.4, t => { m.faint = t; });
            yield* note(`${m.sp} stopped`, 0.8);
            if (!alive().length) return 'lost';
            let p;
            do p = yield partyScreen({ battle: true, forced: true }); while (p < 0 || S.party[p].hp <= 0);
            yield* sendOut(S.party[p]);
        }
        return null;
    }
    function* giveXp(d, n, quiet) {
        if (d.lvl >= 100 || n <= 0) return;
        if (!quiet || d === B?.me) yield* note(`${d.sp} gained ${n} XP`, 0.5);
        d.xp += n;
        while (d.lvl < 100 && d.xp >= D.xpFor(d.lvl + 1)) yield* levelUp(d);
    }
    function* levelUp(d) {
        const before = { max: d.max, atk: d.atk, def: d.def, spd: d.spd };
        d.lvl++; D.calc(d); d.shown = d.hp;
        d.xp = Math.max(d.xp, D.xpFor(d.lvl));
        k.sfx.trophy?.();
        yield* note(`${d.sp} reached level ${d.lvl}`, 0.3);
        yield statBox(d, before);
        for (const [l, m] of D.learnset(d.sp)) if (l === d.lvl) yield* learn(d, m);
        const ev = D.evoOf(d.sp);
        if (ev && d.lvl >= ev.lvl && !R.evolve.includes(d)) R.evolve.push(d);
    }
    function statBox(d, b) {
        return {
            key(n) { if (n === 'a' || n === 'b') this.done = true; },
            draw() {
                panel(196, 40, 120, 72);
                [['HP', 'max'], ['Attack', 'atk'], ['Defence', 'def'], ['Speed', 'spd']].forEach(([l, s], i) => {
                    txt(l, 204, 52 + i * 15); txt(`${d[s]}`, 286, 52 + i * 15, C.text, 'right'); txt(`+${d[s] - b[s]}`, 310, 52 + i * 15, C.gold, 'right');
                });
                textBox([`${d.sp} reached level ${d.lvl}`], 999, true);
            },
        };
    }
    function* learn(d, m) {
        if (d.moves.some(x => x.id === m)) return;
        if (d.moves.length < 4) { d.moves.push({ id: m, pp: D.MOVES[m][3] }); return yield* note(`${d.sp} learned ${m}`, 0.8); }
        yield* say(`${d.sp} wants to learn ${m}, but already knows four moves`);
        const i = yield choose(['Forget one', 'Keep them'], { prompt: `Forget a move to make room for ${m}?`, w: 84 });
        if (i === 0) {
            const j = yield moveMenu(d, m);
            if (j >= 0) {
                const old = d.moves[j].id;
                d.moves[j] = { id: m, pp: D.MOVES[m][3] };
                return yield* say(`${d.sp} forgot ${old} and learned ${m}`);
            }
        }
        yield* say(`${d.sp} did not learn ${m}`);
    }
    function* evolve(d) {
        const ev = D.evoOf(d.sp);
        if (!ev) return;
        const prev = R.scene;
        R.scene = 'evolve'; R.evo = { from: d.sp, to: ev.to, t: 0, cancel: false };
        yield* say(`What? ${d.sp} is changing`);
        music.play('evolving', { bpm: 140, root: 60, scale: 'major', prog: [0, 1, 0, 1], seed: 4, bass: 'calm', arp: 1 });
        const anim = { t: 0, key(n) { if (n === 'b') { R.evo.cancel = true; this.done = true; } }, tick(dt) { this.t += dt; R.evo.t = this.t; if (this.t > 4) this.done = true; } };
        yield anim;
        if (R.evo.cancel) { music.stop(); yield* say(`${d.sp} stopped changing`); R.scene = prev; R.evo = null; return; }
        const old = d.sp;
        d.sp = ev.to; D.calc(d); d.shown = d.hp;
        register(d.sp, true);
        R.evo.done = true;
        yield* fanfare('evolve', `${old} became ${d.sp}`);
        for (const [l, m] of D.learnset(d.sp)) if (l === d.lvl) yield* learn(d, m);
        R.scene = prev; R.evo = null;
        hud();
    }
    // The hook: throw, wobble, then hold or break.
    function* throwHook(id) {
        const f = B.foe, ball = D.ITEMS[id][3].ball;
        S.bag[id]--;
        if (!B.wild) return yield* say('You can only hook wild daemons');
        yield* note(`You threw a ${D.ITEMS[id][0].toLowerCase()}`, 0.3);
        B.hookFx = { x: 70, y: 110, open: 0 };
        yield tween(0.5, t => { B.hookFx.x = 70 + (236 - 70) * t; B.hookFx.y = 110 - 90 * Math.sin(t * Math.PI * 0.9) - 40 * t + 30 * t; });
        B.hookFx.open = 2; yield wait(0.15);
        B.hidden = true; B.hookFx.open = 0; B.hookFx.y = 70;
        let shakes;
        const sb = f.status === 'hung' ? 2 : f.status ? 1.5 : 1;
        const a = ((3 * f.max - 2 * f.hp) * D.SPECIES[f.sp][5] * ball) / (3 * f.max) * sb;
        if (ball >= 255 || k.konami || a >= 255) shakes = 4;
        else {
            const b = 1048560 / Math.sqrt(Math.sqrt(16711680 / a));
            shakes = 0; while (shakes < 4 && Math.random() * 65536 < b) shakes++;
        }
        for (let i = 0; i < Math.min(3, shakes); i++) {
            yield wait(0.35);
            yield tween(0.3, t => { B.hookFx.wob = Math.sin(t * Math.PI * 2) * 3; });
            k.sfx.move?.();
        }
        yield wait(0.3);
        if (shakes < 4) {
            B.hidden = false; B.hookFx = null; k.sfx.fail?.();
            yield* note(['It broke free', 'So close. It slipped out', 'Argh. Almost had it', 'It shook loose at the last moment'][Math.min(3, shakes)], 0.8);
            return null;
        }
        B.hookFx.caught = true; k.sfx.trophy?.();
        const fresh = !S.caught[f.sp];
        register(f.sp, true);
        yield* fanfare('item', `Gotcha. ${f.sp} was caught`);
        if (fresh) yield* say(`${f.sp} was added to your registry`);
        f.st = undefined; f.shown = f.hp; f.faint = 0;
        if (S.party.length < 6) S.party.push(f);
        else { S.box.push(f); yield* say(`Your party is full, so ${f.sp} went to storage`); }
        B.hookFx = null;
        return 'caught';
    }

    // ================================================================ items
    // In battle returns an action ({ item, target }) or a result; outside, uses it.
    function* bagScreen(inBattle) {
        for (;;) {
            const ids = Object.keys(S.bag).filter(id => S.bag[id] > 0).sort((a, b) => (a.startsWith('mod:') - b.startsWith('mod:')) || a.localeCompare(b));
            if (!ids.length) { yield* say('Your bag is empty'); return null; }
            const i = yield listScreen('Bag', ids.map(id => [D.itemName(id), id.startsWith('mod:') || D.ITEMS[id]?.[3].key ? '' : `× ${S.bag[id]}`]), j => D.itemInfo(ids[j]));
            if (i < 0) return null;
            const id = ids[i], fx = id.startsWith('mod:') ? { mod: id.slice(4) } : D.ITEMS[id][3];
            if (inBattle) {
                if (fx.ball) { if (!B.wild) { yield* say('You can only hook wild daemons'); continue; } return { item: id }; }
                if (fx.mod || fx.repel || fx.key || fx.level) { yield* say('Not now'); continue; }
                const p = yield partyScreen({ use: id });
                if (p < 0) continue;
                if (!usable(id, S.party[p])) { yield* say('It won\'t have any effect'); continue; }
                return { item: id, target: p };
            }
            if (fx.ball) { yield* say('Hooks are for wild daemons in battle'); continue; }
            if (fx.key) { yield* say(D.ITEMS[id][2]); continue; }
            if (fx.repel) { S.repel = fx.repel; S.bag[id]--; yield* say('You set a firewall rule. Weaker wild daemons will stay away'); return null; }
            const p = yield partyScreen({ use: id });
            if (p < 0) continue;
            yield* useItem(id, p, false);
        }
    }
    function usable(id, d) {
        const fx = D.ITEMS[id]?.[3] || {};
        if (fx.revive) return d.hp <= 0;
        if (d.hp <= 0) return false;
        if (fx.heal) return d.hp < d.max;
        if (fx.cure) return !!d.status;
        if (fx.pp) return d.moves.some(m => m.pp < D.MOVES[m.id][3]);
        return true;
    }
    function* useItem(id, p, inBattle) {
        if (id.startsWith('mod:')) {
            const d = S.party[p], m = id.slice(4);
            if (!D.canLearn(d.sp, m)) return yield* say(`${d.sp} can't learn ${m}`);
            if (d.moves.some(x => x.id === m)) return yield* say(`${d.sp} already knows ${m}`);
            return yield* learn(d, m);
        }
        const fx = D.ITEMS[id][3];
        if (fx.ball) return yield* throwHook(id);
        const d = S.party[p];
        if (!usable(id, d)) return yield* say('It won\'t have any effect');
        S.bag[id]--;
        if (fx.level) {
            if (d.lvl >= 100) return;
            d.xp = D.xpFor(d.lvl + 1); R.evolve = [];
            yield* levelUp(d);
            for (const e of R.evolve) yield* evolve(e);
            R.evolve = [];
            return;
        }
        if (fx.revive) { d.hp = Math.floor(d.max * fx.revive); d.status = null; d.shown = d.hp; yield* say(`${d.sp} is back up`); return; }
        if (fx.heal) { const was = d.hp; d.hp = Math.min(d.max, d.hp + fx.heal); if (!inBattle) d.shown = d.hp; else yield until(() => d.shown === d.hp); return yield* say(`${d.sp} recovered ${d.hp - was} HP`); }
        if (fx.cure) { d.status = null; return yield* say(`${d.sp} is running normally again`); }
        if (fx.pp) { d.moves.forEach(m => { m.pp = Math.min(D.MOVES[m.id][3], m.pp + fx.pp); }); return yield* say(`${d.sp}'s PP came back`); }
    }

    // ================================================================ screens
    // A list with an optional info line. items: [label, right]
    function listScreen(title, items, info, o = {}) {
        const vis = 8;
        return {
            i: 0, top: 0,
            key(n) {
                if (n === 'up') this.i = (this.i + items.length - 1) % items.length;
                else if (n === 'down') this.i = (this.i + 1) % items.length;
                else if (n === 'a') { if (o.dim?.(this.i)) { k.sfx.fail?.(); return; } this.value = this.i; this.done = true; k.sfx.select?.(); return; }
                else if (n === 'b') { this.value = -1; this.done = true; return; }
                this.top = clamp(this.top, this.i - vis + 1, this.i);
                k.sfx.move?.();
            },
            draw() {
                px(0, 0, W, H, C.bg);
                panel(8, 6, W - 16, 132);
                txt(title, 18, 16, C.gold);
                if (o.head) txt(o.head, W - 18, 16, C.text2, 'right');
                items.slice(this.top, this.top + vis).forEach(([l, r], j) => {
                    const i = this.top + j, y = 32 + j * 13;
                    if (i === this.i) txt('▸', 18, y, C.gold);
                    txt(l, 28, y, o.dim?.(i) ? C.text3 : C.text);
                    if (r) txt(r, W - 18, y, C.text2, 'right');
                });
                if (this.top > 0) txt('▴', W / 2, 24, C.text3, 'center');
                if (this.top + vis < items.length) txt('▾', W / 2, 132, C.text3, 'center');
                if (info) textBox(wrap(info(this.i)), 999, false);
            },
        };
    }
    function partyScreen(o = {}) {
        return {
            i: o.sel ?? (o.forced ? S.party.findIndex(d => d.hp > 0) : Math.max(0, S.party.indexOf(B?.me))),
            key(n) {
                const len = S.party.length, step = { up: -2, down: 2, left: -1, right: 1 }[n];
                if (step) { this.i = (this.i + step + len * 2) % len; k.sfx.move?.(); }
                else if (n === 'a') { this.value = this.i; this.done = true; k.sfx.select?.(); }
                else if (n === 'b' && !o.forced) { this.value = -1; this.done = true; }
            },
            draw() {
                px(0, 0, W, H, C.bg);
                S.party.forEach((d, i) => {
                    const x = 6 + (i % 2) * 156, y = 4 + Math.floor(i / 2) * 42, on = i === this.i;
                    panel(x, y, 152, 40, on ? C.surface2 : C.surface);
                    if (on) px(x, y, 2, 40, C.gold);
                    if (o.swapFrom === i) px(x + 150, y, 2, 40, C.ok);
                    const s = sprite(d.sp);
                    g.drawImage(d.hp > 0 ? s.front : silhouette(d.sp, C.text3), x + 4, y + 4 + Math.max(0, (32 - s.n) / 2), Math.min(32, s.n), Math.min(32, s.n));
                    txt(d.sp, x + 40, y + 9, d.hp > 0 ? C.text : C.text3);
                    txt(`lv ${d.lvl}`, x + 146, y + 9, C.text2, 'right');
                    hpBar(x + 40, y + 18, 104, d);
                    txt(`${Math.ceil(d.hp)}/${d.max}`, x + 146, y + 30, C.text2, 'right');
                    if (d.status) badge(d.status, x + 40, y + 30); else if (d.hp <= 0) txt('stopped', x + 40, y + 30, C.bad);
                });
                const msg = o.forced ? 'Choose who goes next' : o.use ? `Use ${D.itemName(o.use)} on which daemon?` : o.swapFrom != null ? 'Move to which spot?' : o.battle ? 'Choose a daemon' : 'Choose a daemon';
                textBox([msg], 999, false);
            },
        };
    }
    function summary(start) {
        return {
            i: start,
            key(n) {
                if (n === 'left') this.i = (this.i + S.party.length - 1) % S.party.length;
                else if (n === 'right') this.i = (this.i + 1) % S.party.length;
                else if (n === 'a' || n === 'b') this.done = true;
                k.sfx.move?.();
            },
            draw() {
                const d = S.party[this.i], ts = D.typesOf(d.sp);
                px(0, 0, W, H, C.bg);
                panel(6, 6, 108, 168);
                mon(d.sp, 60, 92, Math.floor(72 / sprite(d.sp).n), false);
                txt(d.sp, 60, 104, C.text, 'center', 16);
                txt(`level ${d.lvl}`, 60, 118, C.text2, 'center');
                ts.forEach((t, j) => typeTag(t, 60 - ts.length * 21 + j * 42 + 1, 132));
                const next = D.xpFor(d.lvl + 1) - d.xp;
                txt(d.lvl < 100 ? `${next} XP to next` : 'max level', 60, 148, C.text3, 'center');
                const f = d.lvl < 100 ? (d.xp - D.xpFor(d.lvl)) / (D.xpFor(d.lvl + 1) - D.xpFor(d.lvl)) : 1;
                px(20, 158, 80, 3, C.bg); px(20, 158, 80 * clamp(f, 0, 1), 3, '#5ea3c4');
                panel(118, 6, 196, 64);
                [['HP', `${Math.ceil(d.hp)}/${d.max}`], ['Attack', d.atk], ['Defence', d.def], ['Speed', d.spd]].forEach(([l, v], j) => {
                    txt(l, 126, 17 + j * 13, C.text2); txt(`${v}`, 220, 17 + j * 13, C.text, 'right');
                });
                if (d.status) badge(d.status, 236, 17);
                txt(`${this.i + 1}/${S.party.length}`, 306, 17, C.text3, 'right');
                panel(118, 72, 196, 102);
                d.moves.forEach((m, j) => {
                    const mv = D.MOVES[m.id], y = 84 + j * 24;
                    txt(m.id, 126, y, C.text);
                    txt(`PP ${m.pp}/${mv[3]}`, 306, y, C.text2, 'right');
                    typeTag(mv[0], 126, y + 11);
                    txt(mv[1] ? `power ${mv[1]}  acc ${mv[2]}` : 'status move', 172, y + 11, C.text3);
                });
            },
        };
    }
    function registry() {
        const cols = 11;
        return {
            i: 0, open: false,
            key(n) {
                if (this.open) { if (n === 'a' || n === 'b') this.open = false; else if (n === 'left' || n === 'right') { this.i = (this.i + (n === 'left' ? TOTAL - 1 : 1)) % TOTAL; } return; }
                if (n === 'left') this.i = (this.i + TOTAL - 1) % TOTAL;
                else if (n === 'right') this.i = (this.i + 1) % TOTAL;
                else if (n === 'up') this.i = (this.i - cols + TOTAL) % TOTAL;
                else if (n === 'down') this.i = (this.i + cols) % TOTAL;
                else if (n === 'a') { if (S.seen[D.DEX[this.i]]) this.open = true; else k.sfx.fail?.(); return; }
                else if (n === 'b') { this.done = true; return; }
                k.sfx.move?.();
            },
            draw() {
                px(0, 0, W, H, C.bg);
                if (this.open) {
                    const sp = D.DEX[this.i], s = D.SPECIES[sp], got = S.caught[sp];
                    panel(6, 6, 120, 128);
                    if (got) mon(sp, 66, 104, Math.floor(84 / sprite(sp).n), false); else g.drawImage(silhouette(sp, C.text3), 66 - 36, 104 - 72, 72, 72);
                    txt(`No. ${String(this.i + 1).padStart(3, '0')}`, 14, 16, C.text3);
                    panel(130, 6, 184, 128);
                    txt(sp, 140, 20, C.text, 'left', 16);
                    D.typesOf(sp).forEach((t, j) => typeTag(t, 140 + j * 44, 38));
                    if (got) {
                        [['HP', s[1]], ['Attack', s[2]], ['Defence', s[3]], ['Speed', s[4]]].forEach(([l, v], j) => {
                            txt(l, 140, 56 + j * 12, C.text2); px(196, 54 + j * 12, 108, 4, C.bg); px(196, 54 + j * 12, Math.round(108 * v / 120), 4, D.TYPE_COLOR[D.typesOf(sp)[0]]);
                        });
                        const e = D.evoOf(sp);
                        txt(e ? `Becomes ${e.to} at level ${e.lvl}` : 'Does not change', 140, 112, C.text3);
                    } else txt('Seen, not caught', 140, 60, C.text3);
                    textBox(wrap(got ? s[7] : 'Catch one to fill in this entry.'), 999, false);
                    return;
                }
                txt('Registry', 10, 10, C.gold);
                txt(`${count(S.seen)} seen  ${count(S.caught)} caught`, W - 10, 10, C.text2, 'right');
                D.DEX.forEach((sp, i) => {
                    const x = 6 + (i % cols) * 28, y = 20 + Math.floor(i / cols) * 30, on = i === this.i;
                    panel(x, y, 26, 28, on ? C.surface2 : C.surface);
                    if (on) px(x, y + 27, 26, 1, C.gold);
                    const img = S.caught[sp] ? sprite(sp).front : S.seen[sp] ? silhouette(sp, C.text3) : null;
                    if (img) g.drawImage(img, x + 3, y + 3, 20, 20);
                    else txt('?', x + 13, y + 13, C.line, 'center');
                });
                const sp = D.DEX[this.i];
                txt(`${String(this.i + 1).padStart(3, '0')} ${S.seen[sp] ? sp : '???'}`, 10, 172, C.text);
                txt(S.caught[sp] ? 'caught' : S.seen[sp] ? 'seen' : '', W - 10, 172, C.text3, 'right');
            },
        };
    }
    function card() {
        return {
            key(n) { if (n === 'a' || n === 'b') this.done = true; },
            draw() {
                px(0, 0, W, H, C.bg);
                panel(16, 12, W - 32, 156);
                person(g, 36, 28, 'd', 0, ME);
                txt('Admin card', 64, 24, C.gold, 'left', 16);
                const hm = Math.floor(S.time / 60);
                [['Money', cash()], ['Registry', `${count(S.caught)} caught, ${count(S.seen)} seen`], ['Play time', `${Math.floor(hm / 60)}:${String(hm % 60).padStart(2, '0')}`], ['Certs', `${S.certs} of 8`]]
                    .forEach(([l, v], j) => { txt(l, 64, 46 + j * 14, C.text2); txt(v, W - 28, 46 + j * 14, C.text, 'right'); });
                D.CERTS.forEach(([name, type], j) => {
                    const x = 34 + j * 32, y = 116, got = S.flags[`cert${j}`];
                    px(x, y, 22, 22, got ? D.TYPE_COLOR[type] : C.surface2);
                    px(x + 4, y + 4, 14, 14, got ? shade(D.TYPE_COLOR[type], 0.7) : C.bg);
                    if (got) px(x + 9, y + 7, 4, 8, D.TYPE_COLOR[type]);
                    txt(type.slice(0, 4).toLowerCase(), x + 11, y + 30, got ? C.text2 : C.line, 'center');
                });
            },
        };
    }
    function* menu() {
        for (;;) {
            const items = ['Daemons', 'Bag', 'Registry', 'Card', 'Save', 'Close'];
            const i = yield choose(items, { x: W - 84, y: 4, w: 80, dim: j => j === 0 && !S.party.length, start: R.lastMenu || 0 });
            R.lastMenu = Math.max(0, i);
            if (i < 0 || i === 5) return;
            if (i === 0) yield* partyMenu();
            if (i === 1) yield* bagScreen(false);
            if (i === 2) yield registry();
            if (i === 3) yield card();
            if (i === 4) { save(); k.sfx.fixed?.(); yield* say('Your progress is saved in this browser'); return; }
        }
    }
    function* partyMenu() {
        for (;;) {
            const p = yield partyScreen();
            if (p < 0) return;
            const j = yield choose(['Summary', 'Move', 'Back'], { x: W - 80, y: 90, w: 72, under: () => partyScreen({ sel: p }).draw() });
            if (j === 0) yield summary(p);
            if (j === 1 && S.party.length > 1) {
                const q = yield partyScreen({ swapFrom: p });
                if (q >= 0 && q !== p) [S.party[p], S.party[q]] = [S.party[q], S.party[p]];
            }
        }
    }
    function* shop() {
        for (;;) {
            const top = yield choose(['Buy', 'Sell', 'Done'], { prompt: 'Welcome to the parts counter. What do you need?', w: 60 });
            if (top === 0) {
                const stock = D.SHOP.filter(([need]) => S.certs >= need).flatMap(([, ...ids]) => ids);
                for (;;) {
                    const i = yield listScreen('Buy', stock.map(id => [D.ITEMS[id][0], `₵${D.ITEMS[id][1]}`]), j => D.ITEMS[stock[j]][2], { head: cash() });
                    if (i < 0) break;
                    const id = stock[i], price = D.ITEMS[id][1];
                    const n = yield qty(cheat.money ? 99 : Math.min(99, Math.floor(S.money / price)), price);
                    if (n <= 0) { if (S.money < price) yield* say('You can’t afford that'); continue; }
                    if (!cheat.money) S.money -= n * price;
                    addItem(id, n); k.sfx.fixed?.();
                    yield* say(`Here you go: ${n} × ${D.ITEMS[id][0]}`);
                    if (id === 'hook' && n >= 10) { addItem('superhook'); yield* say('You bought ten, so have a super hook on the house'); }
                }
            } else if (top === 1) {
                for (;;) {
                    const ids = Object.keys(S.bag).filter(id => S.bag[id] > 0 && !id.startsWith('mod:') && D.ITEMS[id][1] > 0);
                    if (!ids.length) { yield* say('You have nothing to sell'); break; }
                    const i = yield listScreen('Sell', ids.map(id => [D.ITEMS[id][0], `× ${S.bag[id]}  ₵${D.ITEMS[id][1] / 2}`]), j => D.ITEMS[ids[j]][2], { head: cash() });
                    if (i < 0) break;
                    const id = ids[i], n = yield qty(S.bag[id], D.ITEMS[id][1] / 2);
                    if (n > 0) { S.bag[id] -= n; S.money += n * D.ITEMS[id][1] / 2; k.sfx.fixed?.(); }
                }
            } else return yield* say('Come again');
        }
    }
    function qty(max, price) {
        return {
            n: 1,
            key(k2) {
                if (k2 === 'up') this.n = this.n >= max ? 1 : this.n + 1;
                else if (k2 === 'down') this.n = this.n <= 1 ? max : this.n - 1;
                else if (k2 === 'right') this.n = Math.min(max, this.n + 10);
                else if (k2 === 'left') this.n = Math.max(1, this.n - 10);
                else if (k2 === 'a') { this.value = max ? this.n : 0; this.done = true; }
                else if (k2 === 'b') { this.value = 0; this.done = true; }
                k.sfx.move?.();
            },
            draw() {
                panel(W - 130, 96, 122, 36);
                txt(max ? `× ${this.n}` : 'none', W - 120, 108, C.text);
                txt(`₵${this.n * price}`, W - 16, 108, C.gold, 'right');
                txt('up/down to change', W - 120, 122, C.text3);
            },
        };
    }
    function* storage() {
        for (;;) {
            const i = yield choose(['Withdraw', 'Deposit', 'Done'], { prompt: `Storage terminal. ${S.box.length} ${S.box.length === 1 ? 'daemon' : 'daemons'} stored`, w: 76 });
            if (i === 0) {
                if (!S.box.length) { yield* say('Storage is empty'); continue; }
                if (S.party.length >= 6) { yield* say('Your party is full'); continue; }
                const j = yield listScreen('Storage', S.box.map(d => [d.sp, `lv ${d.lvl}`]), j2 => D.SPECIES[S.box[j2].sp][7]);
                if (j >= 0) { const d = S.box.splice(j, 1)[0]; S.party.push(d); yield* say(`${d.sp} joined your party`); }
            } else if (i === 1) {
                if (S.party.length <= 1) { yield* say('You need to keep at least one daemon'); continue; }
                const j = yield partyScreen();
                if (j >= 0) { const d = S.party.splice(j, 1)[0]; heal([d]); S.box.push(d); yield* say(`${d.sp} went into storage`); }
            } else return;
        }
    }

    // ================================================================ title
    function* title() {
        R.scene = 'title';
        music.play('title', D.SONGS.title);
        const saved = load();
        yield until(() => R.pressed);
        const opts = saved ? ['Continue', 'New game'] : ['New game'];
        const i = yield choose(opts, { x: W / 2 - 40, y: 120, w: 80, cancel: false });
        if (opts[i] === 'Continue') {
            S = saved;
            [...S.party, ...S.box].forEach(d => { d.shown = d.hp; });
        } else {
            if (saved) {
                const sure = yield choose(['Start over', 'Go back'], { prompt: 'Starting over replaces your save when you next save. Sure?', w: 84 });
                if (sure !== 0) { R.pressed = false; return yield* title(); }
            }
            S = fresh();
        }
        R.scene = 'world';
        enter(S.map, S.x, S.y, S.face);
        hud();
        if (!S.party.length && S.map === 'home') yield* say('Your flatmate: Morning. The Ops lead called. Something about daemons', 'Your flatmate: The lab is just south of here. Hold B while you walk to run');
    }

    // ================================================================ drawing: world
    function drawTile(c, sx, sy, x, y) {
        const t = R.t, P = (a, b, w, h, col) => px(sx + a, sy + b, w, h, col);
        const floor = () => { P(0, 0, TS, TS, C.bg); if ((x + y) % 2 === 0) P(7, 7, 1, 1, C.line); P(0, 0, TS, 1, M.def.kind === 'cave' ? C.bg : C.surface); };
        switch (c) {
            case '.': return floor();
            case ':': P(0, 0, TS, TS, C.surface); P(0, 0, TS, 1, C.surface2); if ((x * 3 + y) % 4 === 0) P(4, 9, 2, 1, C.line); return;
            case ';': floor(); P(2, 9, 12, 5, C.surface2); P(3, 6, 2, 4, '#5f8f5a'); P(7, 4, 2, 6, '#6fae7a'); P(11, 6, 2, 4, '#5f8f5a'); return;
            case ',': {
                P(0, 0, TS, TS, C.bg);
                const w = Math.floor(t * 2 + x * 0.7 + y) % 2, cols = ['#5f8f5a', C.line, '#a67a30'];
                P(0, 3 + w, TS, 1, cols[(x + y) % 3]); P(0, 7 - w, TS, 1, C.text3); P(0, 11 + w, TS, 1, cols[(x + y + 1) % 3]); P(0, 14, TS, 1, C.line);
                return;
            }
            case '#': {
                P(0, 0, TS, TS, M.def.kind === 'cave' ? '#1c1d1a' : C.surface2);
                P(0, 0, TS, 2, C.line); P(1, 3, 14, 12, M.def.kind === 'cave' ? '#141512' : C.surface);
                for (let i = 0; i < 3; i++) { P(2, 4 + i * 4, 12, 1, C.bg); P(3 + ((x + i * 5 + y) % 9), 5 + i * 4, 1, 1, Math.floor(t * 2 + x + i * 3 + y) % 5 ? (i % 2 ? '#6fae7a' : C.gold) : C.bg); }
                return;
            }
            case '%': P(0, 0, TS, TS, C.bg); P(2, 2, 12, 13, C.surface); P(2, 2, 12, 1, C.line); P(4, 5, 8, 1, C.bg); P(4, 9, 8, 1, C.bg); if (Math.floor(t + x) % 7 === 0) P(5, 6, 1, 1, '#b86aa4'); return;
            case '~': {
                P(0, 0, TS, TS, '#1e3440');
                const o = Math.floor(t * 3 + x * 2) % 8;
                P(o, 4 + (y % 2) * 6, 5, 1, '#3c6a80'); P((o + 9) % 16, 10 - (y % 2) * 4, 4, 1, '#2c5266');
                return;
            }
            case 'v': floor(); P(0, 11, TS, 3, C.text3); P(0, 14, TS, 2, C.surface2); return;
            case 'x': floor(); for (let i = 0; i < 4; i++) P(1 + i * 4, 2, 2, 12, ['#5f8f5a', '#a67a30', C.text3, '#cf6a4f'][i]); P(0, 5, TS, 2, C.text); P(0, 10, TS, 2, C.text); return;
            case 'S': floor(); P(7, 8, 2, 8, C.text3); P(2, 2, 12, 8, C.surface2); P(2, 2, 12, 1, C.gold); P(4, 5, 8, 1, C.text3); return;
            case 'R': case 'C': case 'M': case 'G': case 'L': {
                const col = ROOF[c], top = tileRaw(x, y - 1) !== c, left = tileRaw(x - 1, y) !== c, right = tileRaw(x + 1, y) !== c;
                P(0, 0, TS, TS, col);
                for (let i = 3; i < TS; i += 4) P(0, i, TS, 1, shade(col, 0.82));
                if (top) P(0, 0, TS, 3, shade(col, 1.25));
                if (left) P(0, 0, 1, TS, shade(col, 0.6));
                if (right) P(TS - 1, 0, 1, TS, shade(col, 0.6));
                return;
            }
            case 'H': P(0, 0, TS, TS, C.surface); P(0, 0, TS, 2, '#16140f'); if (x % 2) { P(4, 5, 8, 7, C.bg); P(4, 5, 8, 1, C.text3); P(5, 6, 3, 2, shade(C.gold, 0.6)); } return;
            case 'D': P(0, 0, TS, TS, C.surface); P(0, 0, TS, 2, '#16140f'); P(3, 3, 10, 13, '#16140f'); P(3, 3, 10, 1, C.gold); P(10, 9, 1, 2, C.gold); return;
            // inside
            case 'w': { P(0, 0, TS, TS, C.surface2); const front = tileRaw(x, y + 1) && tileRaw(x, y + 1) !== 'w'; if (front) { P(0, 6, TS, 10, C.surface); P(0, 6, TS, 1, C.line); P(0, 14, TS, 2, C.bg); } return; }
            case '_': P(0, 0, TS, TS, (x + y) % 2 ? C.bg : shade(C.bg, 1.04)); return;
            case 'm': P(0, 0, TS, TS, C.bg); P(1, 3, 14, 10, '#6a3a30'); P(2, 4, 12, 8, '#8a4f3e'); return;
            case 'k': P(0, 0, TS, TS, C.surface2); P(1, 1, 14, 14, C.surface); for (let i = 0; i < 3; i++) { P(2, 4 + i * 4, 12, 1, C.line); P(3 + i * 3, 1 + i * 4, 2, 3, ['#5ea3c4', '#c99a4c', '#cf6a4f'][(x + y + i) % 3]); } return;
            case '=': P(0, 0, TS, TS, C.bg); P(0, 4, TS, 8, '#5a4a3a'); P(0, 4, TS, 1, '#7a6a5a'); if (x % 2) { P(4, 1, 8, 6, C.surface2); P(5, 2, 6, 4, '#4fa39a'); } return;
            case 'U': case '$': P(0, 0, TS, TS, C.bg); P(0, 4, TS, 12, C.surface2); P(0, 4, TS, 2, C.text3); P(6, 9, 4, 2, c === 'U' ? '#6fae7a' : C.gold); return;
            case 'T': P(0, 0, TS, TS, C.bg); P(2, 2, 12, 12, C.surface2); P(3, 3, 10, 7, Math.floor(t * 2) % 2 ? '#2f6a5a' : '#3c7a6a'); P(4, 5, 6, 1, '#9fd6c4'); return;
            case 't': {
                P(0, 0, TS, TS, C.bg); P(0, 6, TS, 9, '#5a4a3a'); P(0, 6, TS, 1, '#7a6a5a');
                const sp = STARTERS[x - 5], gone = S.starter === sp || (S.flags.rival1 && RIVAL_PICK[S.starter] === sp);
                if (!gone) hook(g, sx + 4, sy + 1);
                return;
            }
            case '*': P(0, 0, TS, TS, '#a8c8d8'); P(0, 0, TS, 1, '#c8e0ea'); if ((x + y) % 3 === 0) P(3, 5, 5, 1, '#e8f4f8'); P(10, 11, 3, 1, '#e8f4f8'); return;
            case 'P': { P(0, 0, TS, TS, C.bg); const on = Math.floor(t * 4) % 2; P(2, 2, 12, 12, '#3a2f50'); P(4, 4, 8, 8, on ? '#9283c9' : '#7a6fb0'); P(6, 6, 4, 4, '#e8e4f8'); return; }
            case '|': P(0, 0, TS, TS, C.bg); for (let i = 1; i < TS; i += 4) P(i, 0, 2, TS, C.text3); P(0, 2, TS, 2, C.text2); P(0, 12, TS, 2, C.text2); return;
            case 'q': { P(0, 0, TS, TS, C.bg); P(3, 2, 10, 12, C.surface2); const on = S.flags[`${M.id}:q:${x},${y}`]; P(7, on ? 4 : 8, 2, 4, on ? '#6fae7a' : '#cf6a4f'); P(5, 3, 6, 1, C.gold); return; }
            case '<': case '>': case '^': case 'V': {
                P(0, 0, TS, TS, '#2a2620');
                const o = Math.floor(t * 12) % 8, [dx, dy] = DIRS[ARROW[c]];
                for (let i = -1; i < 2; i++) {
                    const p = (i * 8 + o) % 16, cx = dx ? (dx > 0 ? p : 15 - p) : 7, cy = dy ? (dy > 0 ? p : 15 - p) : 7;
                    if (dx) { P(cx, 5, 1, 6, '#a67a30'); P(cx - dx, 6, 1, 4, '#a67a30'); }
                    else { P(5, cy, 6, 1, '#a67a30'); P(6, cy - dy, 4, 1, '#a67a30'); }
                }
                return;
            }
            default: P(0, 0, TS, TS, C.bg);
        }
    }
    function drawWorld() {
        const w = R.walk;
        let pxx = S.x, pyy = S.y, hop = 0;
        if (w) { pxx = w.fx + (w.tx - w.fx) * w.t; pyy = w.fy + (w.ty - w.fy) * w.t; if (w.hop) hop = Math.sin(w.t * Math.PI) * 8; }
        const mw = M.w * TS, mh = M.h * TS;
        let cx = mw <= W ? (mw - W) / 2 : clamp(pxx * TS + 8 - W / 2, 0, mw - W);
        let cy = mh <= H ? (mh - H) / 2 : clamp(pyy * TS + 8 - H / 2, 0, mh - H);
        if (R.shake > 0) cx += Math.sin(R.t * 80) * 2;
        cx = Math.round(cx); cy = Math.round(cy);
        px(0, 0, W, H, M.def.kind === 'cave' ? '#0b0c0a' : C.bg);
        const x0 = Math.floor(cx / TS), y0 = Math.floor(cy / TS);
        for (let y = y0; y <= y0 + 12; y++) for (let x = x0; x <= x0 + 20; x++) {
            const c = tile(x, y);
            if (c == null) continue;
            drawTile(c, x * TS - cx, y * TS - cy, x, y);
        }
        for (const r of M.roofs) {
            const lx = ((r.x + r.x1 + 1) / 2) * TS - cx, ly = (r.y1 + 1) * TS - cy - 7;
            px(lx - 16, ly - 5, 32, 10, C.bg); txt(LABEL[r.c], lx, ly, r.c === 'G' ? C.gold : C.text2, 'center');
        }
        // Things on the floor, then people sorted by row.
        for (const it of M.def.items || []) if (!S.flags[`i:${M.key}:${it[0]},${it[1]}`]) hook(g, it[0] * TS - cx + 4, it[1] * TS - cy + 4);
        for (const l of M.def.legends || []) if (!S.flags[l.flag] && (!l.if || S.flags[l.if])) mon(l.sp, l.x * TS - cx + 8, l.y * TS - cy + 16 + Math.sin(R.t * 3) * 1.5, 16 / sprite(l.sp).n, false);
        const people = M.npcs.map(n => {
            const p = n.mv ? [n.x + (n.mv.tx - n.x) * n.mv.t, n.y + (n.mv.ty - n.y) * n.mv.t] : [n.x, n.y];
            return { x: p[0], y: p[1], face: n.face, frame: n.mv ? (n.mv.t > 0.5 ? 1 : 0) ^ (n.frame || 0) : 0, look: n.look || LOOKS.dev, n };
        });
        if (R.rival) people.push({ x: R.rival.x, y: R.rival.y, face: 'd', frame: 0, look: LOOKS.rival });
        people.push({ x: pxx, y: pyy, face: S.face, frame: w && !w.slide && w.t > 0.25 && w.t < 0.75 ? 1 : 0, look: ME, me: true, hop });
        people.sort((a, b) => a.y - b.y);
        for (const p of people) {
            const sx = Math.round(p.x * TS - cx), sy = Math.round(p.y * TS - cy - 3 - (p.hop || 0));
            if (p.hop) px(sx + 4, Math.round(p.y * TS - cy + 13), 8, 2, '#0006');
            if (p.me && R.spin) person(g, sx, sy, 'udlr'[Math.floor(R.t * 16) % 4], 0, ME);
            else person(g, sx, sy, p.face, p.frame, p.look);
            // Standing in a cable run hides your feet.
            if (!p.hop && tile(Math.round(p.x), Math.round(p.y)) === ',' && (!R.walk || !p.me || R.walk.t > 0.6)) {
                const gx = Math.round(Math.round(p.x) * TS - cx), gy = Math.round(Math.round(p.y) * TS - cy);
                px(gx, gy + 10, TS, 6, C.bg); px(gx, gy + 11 + (Math.floor(R.t * 4) % 2), TS, 1, '#5f8f5a'); px(gx, gy + 14, TS, 1, C.line);
            }
        }
        if (R.emote) { const n = R.emote.n, sx = n.x * TS - cx, sy = n.y * TS - cy - 16; px(sx + 3, sy, 10, 11, C.text); txt('!', sx + 8, sy + 5, '#cf6a4f', 'center', 16); }
        // Darkness: caves dim with distance, the Tmp gym leaves a small circle of light.
        const dark = M.def.dark || (M.def.kind === 'cave' ? 5.5 : 0);
        if (dark) for (let y = y0; y <= y0 + 12; y++) for (let x = x0; x <= x0 + 20; x++) {
            const d = Math.hypot(x - pxx, y - pyy), a = clamp((d - dark) / 2.5, 0, M.def.dark ? 1 : 0.85);
            if (a > 0) { g.fillStyle = `rgba(4,5,4,${a})`; g.fillRect(x * TS - cx, y * TS - cy, TS, TS); }
        }
        if (R.banner > 0) {
            const a = Math.min(1, R.banner * 2), y = -24 + 28 * a;
            panel(6, y, M.def.name.length * 6 + 20, 18);
            txt(M.def.name, 16, y + 9, C.text);
        }
    }

    // ================================================================ drawing: battle
    function drawBattle() {
        const shake = R.shake > 0 ? Math.round(Math.sin(R.t * 90) * 3) : 0;
        px(0, 0, W, H, C.bg);
        for (let y = 90; y < 136; y += 6) px(0, y, W, 1, C.surface);
        const plat = (cx, cy, rw) => { for (let i = 0; i < 6; i++) { const w = rw * Math.sqrt(1 - ((i - 2.5) / 3) ** 2); px(cx - w, cy + i, w * 2, 1, i < 2 ? C.surface2 : C.surface); } };
        const off = B.intro * 220;
        plat(236 + off, 76, 52); plat(84 - off, 128, 60);
        const f = B.foe, me = B.me;
        if (f && !B.hidden && !(f.hit > 0 && Math.floor(f.hit * 16) % 2)) {
            const s = sprite(f.sp), scale = Math.max(2, Math.floor(72 / s.n));
            const drop = (f.faint || 0) * 60;
            if (!(f.hp <= 0 && f.faint >= 1)) mon(f.sp, 236 + off + (B.foeIn || 0) * 120 + shake, 80 + drop, scale, false, 80);
        }
        if (B.hookFx) {
            const hf = B.hookFx;
            hook(g, hf.x - 4 + (hf.wob || 0), hf.y - 4, hf.open);
            if (hf.caught) for (let i = 0; i < 3; i++) px(hf.x - 10 + i * 10, hf.y - 10 - (R.t * 20 % 6), 2, 2, C.gold);
        }
        if (me && !(me.hit > 0 && Math.floor(me.hit * 16) % 2) && !(me.hp <= 0 && me.faint >= 1)) {
            const s = sprite(me.sp), scale = Math.max(2, Math.floor(76 / s.n));
            mon(me.sp, 84 - off - (B.meIn || 0) * 120 - shake, 134 + (me.faint || 0) * 70, scale, true, 136);
        }
        // Foe panel
        if (f) {
            panel(6, 6, 140, 32);
            txt(f.sp, 14, 15, C.text); txt(`lv ${f.lvl}`, 138, 15, C.text2, 'right');
            if (B.wild && S.caught[f.sp]) hook(g, 14 + f.sp.length * 5 + 4, 11);
            txt('HP', 14, 28, C.gold); hpBar(28, 26, 110, f); badge(f.status, 104, 15);
            if (!B.wild) B.foes.forEach((d, i) => px(150 + i * 6, 10, 4, 4, d.hp > 0 ? C.text2 : C.line));
        }
        if (me) {
            panel(170, 88, 146, 44);
            txt(me.sp, 178, 97, C.text); txt(`lv ${me.lvl}`, 308, 97, C.text2, 'right');
            txt('HP', 178, 110, C.gold); hpBar(192, 108, 116, me); badge(me.status, 260, 97);
            txt(`${Math.ceil(me.shown ?? me.hp)}/${me.max}`, 308, 120, C.text2, 'right');
            const xf = me.lvl < 100 ? (me.xp - D.xpFor(me.lvl)) / (D.xpFor(me.lvl + 1) - D.xpFor(me.lvl)) : 1;
            px(178, 127, 130, 2, C.bg); px(178, 127, Math.round(130 * clamp(xf, 0, 1)), 2, '#5ea3c4');
            S.party.forEach((d, i) => px(178 + i * 6, 117, 4, 4, d.hp > 0 ? C.text2 : C.line));
        }
        if (!wid || wid.draw === undefined) textBox([''], 0, false);
    }
    // Move effects: particles drawn over the battle for a moment.
    function fxAnim(kind, type, target, from) {
        const col = D.TYPE_COLOR[type] || C.text, onFoe = target === B?.foe;
        const tx = onFoe ? 236 : 84, ty = onFoe ? 50 : 100, fx0 = onFoe ? 84 : 236, fy0 = onFoe ? 100 : 50;
        const parts = Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2, r: 6 + rnd(14), s: rnd(3) + 1, d: Math.random() }));
        const w = {
            t: 0, dur: 0.55,
            tick(dt) { this.t += dt; if (this.t >= this.dur) this.done = true; },
            draw() {
                const p = this.t / this.dur;
                if (kind === 'self') { parts.forEach(q => px(tx + Math.cos(q.a) * 22 * p, ty + 10 - p * 30 + Math.sin(q.a) * 8, 2, 2, col)); return; }
                const travel = ['NET', 'POWER', 'COOL', 'MEM', 'CRYPT', 'BASE'].includes(type);
                if (travel && p < 0.5) {
                    const q = p / 0.5;
                    for (let i = 0; i < 5; i++) {
                        const qq = clamp(q - i * 0.06, 0, 1), x = fx0 + (tx - fx0) * qq, y = fy0 + (ty - fy0) * qq + (type === 'POWER' ? (i % 2 ? 4 : -4) : 0);
                        if (type === 'CRYPT') txt('#', x, y, col, 'center'); else px(x - 2, y - 2, type === 'COOL' ? 3 : 4, type === 'COOL' ? 3 : 4, col);
                    }
                    return;
                }
                const q = travel ? (p - 0.5) / 0.5 : p;
                if (type === 'GLITCH') { for (let i = 0; i < 6; i++) px(tx - 30 + rnd(60), ty - 30 + rnd(60), 10 + rnd(20), 2, i % 2 ? col : C.text); return; }
                if (type === 'KERNEL') { for (let r = 0; r < 3; r++) { const rr = (q * 40 + r * 10) % 40; for (let a = 0; a < 16; a++) px(tx + Math.cos(a / 16 * Math.PI * 2) * rr, ty + Math.sin(a / 16 * Math.PI * 2) * rr * 0.6, 2, 2, col); } return; }
                if (type === 'CPU') { parts.forEach(pp => px(tx + Math.cos(pp.a) * pp.r, ty + 10 - q * 30 * pp.d - pp.s * 4, 3, 3, pp.d > 0.5 ? col : C.gold)); return; }
                if (type === 'DISK') { for (let i = 0; i < 4; i++) px(tx - 24 + i * 14, ty - 40 + q * 40 - i * 4, 10, 6, col); return; }
                parts.forEach(pp => px(tx + Math.cos(pp.a) * pp.r * q * 1.5, ty + Math.sin(pp.a) * pp.r * q, 3, 3, col));
            },
        };
        void from;
        return w;
    }

    function drawTitle() {
        px(0, 0, W, H, C.bg);
        for (let i = 0; i < 9; i++) { const x = ((i * 40 + R.t * 12) % 360) - 20; px(x, 150, 24, 30, C.surface); px(x + 4, 156, 16, 1, C.bg); px(x + 4 + (i * 5) % 14, 162, 1, 1, '#6fae7a'); }
        txt('DAEMONS', W / 2, 34, C.gold, 'center', 32);
        txt('a monster-catching RPG for the server room', W / 2, 56, C.text2, 'center');
        STARTERS.forEach((sp, i) => mon(sp, 100 + i * 60, 112 + Math.round(Math.sin(R.t * 3 + i) * 2), 3, false));
        if (!co || !wid?.items) if (!R.pressed && Math.floor(R.t * 2) % 2) txt('press A', W / 2, 132, C.text, 'center');
    }
    function drawEvolve() {
        px(0, 0, W, H, C.bg);
        const e = R.evo;
        if (!e) return;
        const t = e.t, speed = 2 + t * t * 1.6, showNew = e.done || (!e.cancel && Math.sin(t * speed * 2) > 0 && t > 0.6);
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2 + t; px(W / 2 + Math.cos(a) * (40 + t * 6), 70 + Math.sin(a) * (30 + t * 4), 2, 2, C.gold); }
        const sp = showNew ? e.to : e.from, s = sprite(sp), scale = Math.max(2, Math.floor(84 / s.n));
        if (e.done) mon(sp, W / 2, 120, scale, false);
        else g.drawImage(t > 0.6 ? silhouette(sp, C.text) : sprite(sp).front, W / 2 - (s.n * scale) / 2, 120 - s.n * scale, s.n * scale, s.n * scale);
        if (!e.done && !wid?.next) txt('B to stop it', W - 8, 128, C.text3, 'right');
    }
    function drawWipe() {
        const w = R.wipe, t = w.t;
        if (w.kind === 'bars') for (let y = 0; y < H; y += 10) { const len = clamp(t * 2 - (y / H) * 0.6, 0, 1) * W; px((y / 10) % 2 ? W - len : 0, y, len, 10, '#060606'); }
        else { const n = Math.floor(t * 18 * 32); for (let i = 0; i < n; i++) { const r = Math.floor(i / 32), a = (i % 32) / 32 * Math.PI * 2; px(W / 2 + Math.cos(a) * (200 - r * 11) - 10, H / 2 + Math.sin(a) * (200 - r * 11) - 10, 22, 22, '#060606'); } }
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        if (!S && R.scene !== 'title') return;
        if (R.scene === 'title') drawTitle();
        else if (R.scene === 'battle' && B) drawBattle();
        else if (R.scene === 'evolve') drawEvolve();
        else if (M) drawWorld();
        if (R.wipe) drawWipe();
        if (R.peek) { panel(W / 2 - 40, 30, 80, 80); mon(R.peek, W / 2, 104, 3, false); }
        if (wid?.draw) wid.draw();
        if (R.fade > 0) { g.fillStyle = `rgba(6,6,6,${R.fade})`; g.fillRect(0, 0, W, H); }
        if (k.cheat && R.scene !== 'title') txt(k.cheat.toLowerCase(), 6, H - 6, C.gold);
    }

    // ================================================================ input & loop
    const held = k.controls({
        ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
        ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
        ' ': 'a', z: 'a', Z: 'a', x: 'b', X: 'b', Backspace: 'b', Enter: 'start', m: 'start', M: 'start', p: 'pause', P: 'pause', Escape: 'pause',
    }, ['left', 'up', 'down', 'right', '|', 'b', 'a']);
    k.onPress = n => {
        if (n === 'pause') return R.mode === 'paused' ? k.onGo() : pause();
        if (R.mode !== 'run') return;
        if (R.scene === 'title' && !R.pressed && (n === 'a' || n === 'start')) { R.pressed = true; k.sfx.select?.(); return; }
        if (wid?.key) return wid.key(n);
        if (co || R.walk || R.scene !== 'world') return;
        if (n === 'a') interact();
        else if (n === 'start' || (n === 'b' && !['up', 'down', 'left', 'right'].some(d => held[d]))) run(menu());
    };

    k.loop(dt => {
        if (R.mode === 'run') {
            R.t += dt;
            if (S) S.time += dt;
            if (R.banner > 0) R.banner -= dt;
            if (R.shake > 0) R.shake -= dt;
            if (wid?.tick) { wid.tick(dt); }
            if (wid?.done) { const v = wid.value; wid = null; step(v); }
            if (B) for (const d of [B.me, B.foe, ...S.party]) {
                if (!d) continue;
                if (d.hit > 0) d.hit -= dt;
                d.shown ??= d.hp;
                if (d.shown !== d.hp) { const sp = Math.max(8, d.max * 1.1) * dt; d.shown = Math.abs(d.hp - d.shown) <= sp ? d.hp : d.shown + Math.sign(d.hp - d.shown) * sp; }
            }
            if (R.scene === 'world' && M) {
                moveNpcs(dt);
                if (R.walk) { R.walk.t += dt / R.walk.dur; if (R.walk.t >= 1) arrive(); }
                if (!R.walk && !co) {
                    const dir = held.up ? 'u' : held.down ? 'd' : held.left ? 'l' : held.right ? 'r' : null;
                    if (dir) tryMove(dir); else R.bump = 0;
                }
            }
        }
        draw();
    });

    k.onGo = () => {
        if (R.mode === 'paused') { R.mode = 'run'; k.hide(); restoreMusic(); return; }
        if (R.mode === 'over') { R.mode = 'run'; k.hide(); restoreMusic(); return; }
        R = { mode: 'run', scene: 'title', t: 0 };
        S = null; co = null; wid = null; B = null; M = null;
        k.hide(); k.sfx.select?.();
        run(title());
    };
    function pause() {
        if (R.mode !== 'run') return;
        R.mode = 'paused'; music.stop();
        k.overlay('Paused', 'Paused', S ? 'Your daemons idle. Save from the menu (Enter, or B while standing still) to keep your progress.' : 'Paused.', 'Resume');
    }
    k.onHide = pause;
    k.onCheat('Master hook', () => k.say('Cheat on: every hook holds'));
    k.code(['left', 'right', 'left', 'right', 'b', 'a', 'b', 'a'], 'XP share', () => { cheat.share = true; k.say('Cheat on: the whole party shares XP'); });
    k.code(['down', 'down', 'up', 'up', 'b', 'b', 'a', 'a'], 'Infinite money', () => { cheat.money = true; k.say('Cheat on: money never runs out'); });
    // Dev server only: a handle for poking at the game from the console.
    if (import.meta.env?.DEV) window.__daemons = { get S() { return S; }, get R() { return R; }, get B() { return B; }, get M() { return M; }, enter, run, D, warp };
    k.difficulty('daemons', () => { showBest(); });
    hud();
    showBest();
}
