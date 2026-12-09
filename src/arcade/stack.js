// Rack & Stack: a server slides along the rails; drop it on the one below.
// Whatever hangs over the edge is cut off. Fill all 42U to win.
import { setup, W, H } from './kit.js';

const UH = 4, RACK_U = 42;
const RX0 = 96, RX1 = 224;               // inner rails
const FLOOR = H - 6;                     // bottom of unit 0
// Per difficulty: starting width, rail speed (base + per unit) and how close counts as perfect.
const TUNE = { easy: { w: 80, v: 55, dv: 3.5, snap: 3 }, normal: { w: 64, v: 70, dv: 4.5, snap: 2 }, hard: { w: 52, v: 85, dv: 5.5, snap: 1 } };
const unitY = n => FLOOR - (n + 1) * UH;

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);

    function reset() {
        S = { mode: 'ready', units: [], x: RX0, w: T().w, dir: 1, streak: 0, bestStreak: 0, debris: [], flash: 0 };
    }
    const speed = () => (T().v + S.units.length * T().dv) * (k.cheat ? 0.5 : 1);

    function drop() {
        if (S.mode !== 'run') return;
        const n = S.units.length;
        const below = n ? S.units[n - 1] : { x: RX0, w: RX1 - RX0 };
        let x = S.x, w = S.w;
        if (n && Math.abs(x - below.x) <= T().snap) { x = below.x; S.streak++; S.flash = 0.25; k.sfx.fixed?.(); }
        else if (n) S.streak = 0;
        const l = Math.max(x, below.x), r = Math.min(x + w, below.x + below.w);
        if (r - l <= 0) {
            S.debris.push({ x, y: unitY(n), w, vy: 0 });
            return over();
        }
        if (l > x) S.debris.push({ x, y: unitY(n), w: l - x, vy: 0 });
        if (x + w > r) S.debris.push({ x: r, y: unitY(n), w: x + w - r, vy: 0 });
        // Three perfect drops in a row earn back a little width.
        let nw = r - l;
        if (S.streak && S.streak % 3 === 0) nw = Math.min(T().w, nw + 4);
        S.units.push({ x: l, w: nw, led: Math.random() < 0.5 });
        S.bestStreak = Math.max(S.bestStreak, S.streak);
        k.sfx.select?.();
        if (S.units.length === 21) k.unlock('halfrack');
        if (S.units.length >= RACK_U) return over(true);
        S.w = nw;
        S.dir = S.units.length % 2 ? -1 : 1;
        S.x = S.dir === 1 ? RX0 : RX1 - S.w;
    }

    function over(won) {
        S.mode = 'over';
        const u = S.units.length;
        if (!won) k.sfx.fail?.();
        if (k.best('stack.best', u)) k.stat('best', `${u}U`);
        k.say(won ? 'Rack full' : `Stack fell at ${u}U`);
        k.overlay(won ? 'Rack full' : 'Unit dropped', won ? 'Full rack' : u >= 21 ? 'Half rack' : 'Back to the cage',
            `${u}U racked, longest perfect streak ${S.bestStreak}.${k.cheatNote()}`, 'Rack again');
    }

    function draw(dt) {
        px(0, 0, W, H, C.bg);
        // Rack frame with U markings
        px(RX0 - 6, 2, 4, FLOOR - 2, C.surface2);
        px(RX1 + 2, 2, 4, FLOOR - 2, C.surface2);
        px(RX0 - 8, FLOOR, RX1 - RX0 + 16, 3, C.surface2);
        for (let n = 0; n < RACK_U; n++) {
            px(RX0 - 5, unitY(n) + 1, 2, 1, C.text3);
            px(RX1 + 3, unitY(n) + 1, 2, 1, C.text3);
            if (n % 6 === 5) k.text(String(n + 1), RX0 - 12, unitY(n) + 2, C.text3, 'right');
        }
        // Racked units
        const blink = Math.floor(performance.now() / 400) % 2 === 0;
        S.units.forEach((u, i) => {
            px(u.x, unitY(i), u.w, UH - 1, C.surface2);
            px(u.x, unitY(i), u.w, 1, C.line);
            if (u.w > 6) px(u.x + 2, unitY(i) + 1, 2, 1, u.led && blink ? C.ok : C.text3);
        });
        // Moving unit
        if (S.mode === 'run' || S.mode === 'paused' || S.mode === 'ready') {
            const y = unitY(S.units.length);
            px(S.x, y, S.w, UH - 1, C.text2);
            px(S.x + 2, y + 1, 2, 1, C.gold);
            // Guide line to show where it lands
            px(S.x, y + UH, 1, FLOOR - y - UH, C.surface2);
            px(S.x + S.w - 1, y + UH, 1, FLOOR - y - UH, C.surface2);
        }
        // Debris falls off the rails
        S.debris = S.debris.filter(d => { d.vy += 300 * dt; d.y += d.vy * dt; px(d.x, d.y, d.w, UH - 1, C.bad); return d.y < H; });
        if (S.flash > 0) { S.flash -= dt; k.text('perfect', (RX0 + RX1) / 2, unitY(S.units.length) - 6, C.gold, 'center'); }

        k.text(`${S.units.length}U / ${RACK_U}U`, 16, 16, C.text2);
        if (k.cheat) k.text('slow motion', 16, 30, C.gold);
    }

    k.loop(dt => {
        if (S.mode === 'run') {
            S.x += S.dir * speed() * dt;
            if (S.x <= RX0) { S.x = RX0; S.dir = 1; }
            if (S.x + S.w >= RX1) { S.x = RX1 - S.w; S.dir = -1; }
            k.stat('height', `${S.units.length}U`);
            k.stat('streak', S.streak);
        }
        draw(dt);
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The rails stop.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Slow motion rails', () => k.say('Cheat on: slow motion'));

    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') && S.mode === 'run') { e.preventDefault(); if (!e.repeat) drop(); }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    k.cv.addEventListener('pointerdown', e => { e.preventDefault(); drop(); });

    const showBest = () => { const b = k.bestOf('stack.best', null); k.stat('best', b == null ? '–' : `${b}U`); };
    k.difficulty('stack', () => { reset(); showBest(); });
    reset();
    showBest();
}
