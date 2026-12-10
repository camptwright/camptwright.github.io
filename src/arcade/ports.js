// Firewall: bounce the probe to close every open port across five networks.
// Ports come in several kinds (see BLOCKS), and closed ports sometimes drop a
// power-up for the firewall to catch. Run out of breaches and the box is compromised.
import { setup, W, H } from './kit.js';

const COLS = 8, BW = 34, BH = 12, GAP = 4, X0 = 10, Y0 = 18;
const ROWS = [
    ['3389', '445', '23', '21', '5900', '1433', '27017', '11211'],
    ['22', '80', '443', '8080', '8443', '3000', '5000', '9090'],
    ['5432', '6379', '3306', '9200', '5601', '8086', '1883', '2375'],
    ['53', '123', '161', '389', '636', '993', '995', '587'],
];
const PY = 166, PH = 4, BALL = 3;
// o open (1 hit), H exposed (2), X armoured (3), # hardware firewall (never closes,
// doesn't count), E exploit (closing it hits every port around it), R rogue service
// (reopens once, 5 s after you close it), P payload (always drops a power-up), . nothing.
const BLOCKS = { o: 1, H: 2, X: 3, E: 1, R: 1, P: 1, '#': Infinity };
const LEVELS = [
    { name: 'Home router', map: ['HHHHHHHH', 'oooooooo', 'ooPooPoo', 'oooooooo'] },
    { name: 'Office LAN', map: ['oHooooHo', 'oEooooEo', 'HoHPPHoH', 'o.oooo.o'] },
    { name: 'DMZ', map: ['#HHooHH#', 'oRooooRo', 'EoPXXPoE', 'oo#..#oo'] },
    { name: 'Production', map: ['XHHHHHHX', 'HoEooEoH', 'HoX#PXoH', 'oR.oo.Ro'] },
    { name: 'Core', map: ['#XEXXEX#', 'HRoPPoRH', 'XoE##EoX', 'HHoooooH'] },
];
// Power-ups: letter, how long it lasts (0 = at once), what it says.
const POWERS = {
    W: [12, 'Wide firewall'], M: [0, 'Multi-probe'], S: [10, 'Slow probes'],
    C: [10, 'Catch'], L: [0, 'Extra breach allowed'], Z: [8, 'Scanner: space or tap to fire'],
};
const SHORT = { W: 'wide', S: 'slow', C: 'catch', Z: 'scan' };
// Per difficulty: paddle width, base probe speed, breaches allowed, drop chance.
const TUNE = {
    easy: { pad: 56, v: 110, lives: 5, drop: 0.18 },
    normal: { pad: 44, v: 130, lives: 3, drop: 0.12 },
    hard: { pad: 34, v: 150, lives: 2, drop: 0.08 },
};

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);
    const padW = () => (k.cheat ? 76 : T().pad) + (S.fx.W > 0 ? 24 : 0);

    function reset() {
        S = { mode: 'ready', lives: T().lives, score: 0, px: W / 2, keys: {}, pointer: null, fx: {}, drops: [], lasers: [], cool: 0 };
        level(0);
    }
    function level(n) {
        S.level = n; S.banner = n ? 1.6 : 0; S.drops = []; S.lasers = []; S.fx = {};
        S.balls = [{ x: S.px, y: PY - BALL, vx: 0, vy: 0, stuck: 0 }];
        S.bricks = ROWS.flatMap((row, r) => row.map((label, c) => {
            const ch = LEVELS[n].map[r][c], hp = BLOCKS[ch] ?? 0;
            return { x: X0 + c * (BW + GAP), y: Y0 + r * (BH + GAP), r, c, label, ch, hp, max: hp, alive: ch in BLOCKS, reopen: 0 };
        }));
        S.total = open();
        k.stat('level', `${n + 1}/${LEVELS.length}`);
    }
    const open = () => S.bricks.filter(b => b.alive && b.ch !== '#').length;
    const speed = () => (T().v + S.level * 8 + (S.total - open()) * 2) * (S.fx.S > 0 ? 0.7 : 1);
    const setSpeed = b => { const v = speed(), m = Math.hypot(b.vx, b.vy) || 1; b.vx *= v / m; b.vy *= v / m; };

    function launch() {
        if (S.mode !== 'run') return;
        const stuck = S.balls.filter(b => b.stuck != null);
        if (!stuck.length) return fireLaser();
        stuck.forEach(b => {
            const a = -Math.PI / 2 + Math.max(-1, Math.min(1, b.stuck / (padW() / 2))) * 0.9 + (Math.random() - 0.5) * 0.3;
            b.vx = Math.cos(a); b.vy = Math.sin(a); b.stuck = null; setSpeed(b);
        });
        k.sfx.select?.();
    }
    function fireLaser() {
        if (!(S.fx.Z > 0) || S.cool > 0) return;
        S.cool = 0.25;
        const pw = padW();
        S.lasers.push({ x: S.px - pw / 2 + 2, y: PY - 2 }, { x: S.px + pw / 2 - 3, y: PY - 2 });
        k.sfx.move?.();
    }

    // One hit on a port. Exploits chain into their neighbours; rogue services reopen once.
    function hitBrick(br) {
        if (!br.alive || br.ch === '#') { k.sfx.move?.(); return; }
        br.hp--;
        if (br.hp > 0) { k.sfx.select?.(); return; }
        br.alive = false;
        S.score += br.max * 10 + (br.max > 1 ? 5 : 0) + (br.ch === 'E' ? 20 : 0);
        k.sfx.fixed?.();
        k.say(`Port ${br.label} closed`);
        if (br.ch === 'R' && !br.again) { br.reopen = 5; br.again = true; }
        if (br.ch === 'P' || Math.random() < T().drop) {
            const kinds = Object.keys(POWERS).filter(p => p !== 'L' || Math.random() < 0.4);
            S.drops.push({ x: br.x + BW / 2, y: br.y + BH, kind: kinds[Math.random() * kinds.length | 0] });
        }
        if (br.ch === 'E') S.bricks.filter(o => o.alive && Math.abs(o.r - br.r) <= 1 && Math.abs(o.c - br.c) <= 1).forEach(hitBrick);
    }

    function power(kind) {
        const [secs, label] = POWERS[kind];
        k.sfx.trophy?.();
        k.say(`Power-up: ${label}`);
        if (kind === 'M') {
            const extra = [];
            S.balls.filter(b => b.stuck == null).forEach(b => [-0.35, 0.35].forEach(d => {
                const a = Math.atan2(b.vy, b.vx) + d;
                extra.push({ x: b.x, y: b.y, vx: Math.cos(a), vy: Math.sin(a), stuck: null });
            }));
            extra.forEach(setSpeed);
            S.balls.push(...extra);
        } else if (kind === 'L') S.lives = Math.min(9, S.lives + 1);
        else S.fx[kind] = secs;
        if (kind === 'S' || kind === 'W') S.balls.forEach(b => b.stuck == null && setSpeed(b));
    }

    function update(dt) {
        for (const p in S.fx) if (S.fx[p] > 0) { S.fx[p] -= dt; if (S.fx[p] <= 0 && p === 'S') S.balls.forEach(b => b.stuck == null && setSpeed(b)); }
        S.cool -= dt;
        const pw = padW();
        if (S.pointer != null) S.px += (S.pointer - S.px) * Math.min(1, dt * 18);
        const dir = (S.keys.right ? 1 : 0) - (S.keys.left ? 1 : 0);
        S.px += dir * 210 * dt;
        S.px = Math.max(pw / 2 + 2, Math.min(W - pw / 2 - 2, S.px));

        S.bricks.forEach(b => { if (b.reopen > 0 && (b.reopen -= dt) <= 0) { b.alive = true; b.hp = b.max = 1; k.say(`Port ${b.label} reopened`); } });

        // Substeps keep the probe from tunnelling through bricks at speed.
        const steps = 3;
        S.balls = S.balls.filter(b => {
            if (b.stuck != null) { b.x = S.px + b.stuck - BALL / 2; b.y = PY - BALL - 1; return true; }
            for (let s = 0; s < steps; s++) {
                const ox = b.x, oy = b.y;
                b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
                if (b.x < 1) { b.x = 1; b.vx = Math.abs(b.vx); }
                if (b.x > W - 1 - BALL) { b.x = W - 1 - BALL; b.vx = -Math.abs(b.vx); }
                if (b.y < 1) { b.y = 1; b.vy = Math.abs(b.vy); }

                // Paddle: the angle depends on where it hits. Catch holds the probe.
                if (b.vy > 0 && b.y + BALL >= PY && oy + BALL <= PY + 1 && b.x + BALL >= S.px - pw / 2 && b.x <= S.px + pw / 2) {
                    const off = (b.x + BALL / 2) - S.px;
                    if (S.fx.C > 0) { b.stuck = off; b.vx = b.vy = 0; return true; }
                    const a = -Math.PI / 2 + Math.max(-1, Math.min(1, off / (pw / 2))) * 1.05;
                    b.vx = Math.cos(a); b.vy = Math.sin(a); setSpeed(b);
                    b.y = PY - BALL;
                    k.sfx.move?.();
                }

                const br = S.bricks.find(br => br.alive && !(b.x + BALL < br.x || b.x > br.x + BW || b.y + BALL < br.y || b.y > br.y + BH));
                if (br) {
                    const fromSide = ox + BALL <= br.x || ox >= br.x + BW;
                    if (fromSide) b.vx = -b.vx; else b.vy = -b.vy;
                    b.x = ox; b.y = oy;
                    hitBrick(br);
                    setSpeed(b);
                }
            }
            return b.y <= H;
        });

        S.lasers = S.lasers.filter(l => {
            l.y -= 200 * dt;
            const br = S.bricks.find(br => br.alive && l.x >= br.x && l.x <= br.x + BW && l.y >= br.y && l.y <= br.y + BH);
            if (br) { hitBrick(br); return false; }
            return l.y > 0;
        });
        S.drops = S.drops.filter(d => {
            d.y += 50 * dt;
            if (d.y + 3 >= PY && d.y - 3 <= PY + PH && Math.abs(d.x - S.px) <= pw / 2 + 6) { power(d.kind); return false; }
            return d.y < H;
        });

        if (!open()) {
            if (S.level + 1 < LEVELS.length) { S.score += 50; k.sfx.fixed?.(); level(S.level + 1); k.say(`Level ${S.level + 1}: ${LEVELS[S.level].name}`); return; }
            return over(true);
        }
        if (!S.balls.length) {
            S.lives--;
            S.fx = {};
            k.sfx.fail?.();
            k.say(S.lives ? `Breach. ${S.lives} left` : 'Box compromised');
            if (!S.lives) return over(false);
            S.balls = [{ x: S.px, y: PY - BALL, vx: 0, vy: 0, stuck: 0 }];
        }
    }

    function over(won) {
        S.mode = 'over';
        if (k.best('ports.best', S.score)) k.stat('best', S.score);
        if (won) k.unlock('hardened');
        k.overlay(won ? 'Scan complete' : 'Compromised', won ? 'Nothing listening' : 'Breach',
            won ? `All five networks hardened with ${S.lives} ${S.lives === 1 ? 'breach' : 'breaches'} to spare. ${S.score} points.${k.cheatNote()}`
                : `Breached on level ${S.level + 1} (${LEVELS[S.level].name}) with ${open()} ports still open. ${S.score} points.${k.cheatNote()}`, 'Harden again');
    }

    function drawBrick(br) {
        const { x, y } = br;
        if (!br.alive) {
            // A rogue service about to come back shows a fading outline.
            if (br.reopen > 0) { const c = Math.floor(br.reopen * 4) % 2 ? C.ok : C.line; px(x, y, BW, 1, c); px(x, y + BH - 1, BW, 1, c); }
            return;
        }
        if (br.ch === '#') {
            px(x, y, BW, BH, C.surface);
            for (let i = 0; i < BW; i += 4) px(x + i, y + ((i / 4) % 3) * 4, 2, 2, C.line);
            k.text('fw', x + BW / 2, y + BH / 2, C.text3, 'center');
            return;
        }
        const hard = br.hp > 1, fill = br.ch === 'E' ? C.bad : hard ? C.gold : C.surface2;
        px(x, y, BW, BH, fill);
        px(x, y + BH - 1, BW, 1, hard || br.ch === 'E' ? C.bg : C.line);
        if (br.hp > 2) { px(x + 1, y + 1, BW - 2, 1, C.bg); px(x + 1, y + BH - 3, BW - 2, 1, C.bg); }
        if (br.ch === 'R') { px(x, y, 3, 1, C.ok); px(x, y, 1, 3, C.ok); px(x + BW - 3, y + BH - 1, 3, 1, C.ok); px(x + BW - 1, y + BH - 3, 1, 3, C.ok); }
        if (br.ch === 'P') px(x + BW - 4, y + 2, 2, 2, C.gold);
        k.text(br.label, x + BW / 2, y + BH / 2, hard || br.ch === 'E' ? C.bg : C.text2, 'center');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        S.bricks.forEach(drawBrick);
        // Firewall paddle; gold ends while the scanner is on
        const pw = padW();
        px(S.px - pw / 2, PY, pw, PH, S.fx.C > 0 ? C.ok : C.text);
        for (let x = S.px - pw / 2 + 3; x < S.px + pw / 2 - 2; x += 6) px(x, PY + 1, 3, 1, C.bg);
        if (S.fx.Z > 0) { px(S.px - pw / 2, PY - 2, 3, 2, C.gold); px(S.px + pw / 2 - 3, PY - 2, 3, 2, C.gold); }
        S.lasers.forEach(l => px(l.x, l.y, 1, 4, C.gold));
        S.balls.forEach(b => px(b.x, b.y, BALL, BALL, C.gold));
        S.drops.forEach(d => {
            px(d.x - 7, d.y - 3, 14, 7, d.kind === 'L' ? C.ok : C.gold);
            k.text(d.kind, d.x, d.y + 1, C.bg, 'center', 10);
        });
        for (let i = 0; i < S.lives; i++) px(W - 12 - i * 8, H - 6, 5, 3, C.text3);
        const active = Object.keys(S.fx).filter(p => S.fx[p] > 0);
        if (active.length) k.text(active.map(p => `${SHORT[p]} ${Math.ceil(S.fx[p])}`).join('  '), 6, H - 5, C.gold);
        if (S.balls.some(b => b.stuck != null) && S.mode === 'run') k.text('space or tap to launch', W / 2, 120, C.text3, 'center');
        if (S.banner > 0) k.text(`Level ${S.level + 1}: ${LEVELS[S.level].name}`, W / 2, 104, C.gold, 'center', 16);
    }

    k.loop(dt => {
        if (S.mode === 'run') { if (S.banner > 0) S.banner -= dt; update(dt); k.stat('open', open()); k.stat('lives', S.lives); k.stat('score', S.score); }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The scan holds.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Wide firewall', () => k.say('Cheat on: wide firewall'));

    const keyDir = e => ({ ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' }[e.key]);
    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const d = keyDir(e);
        if (d && S.mode === 'run') { e.preventDefault(); S.keys[d] = true; S.pointer = null; }
        else if ((e.key === ' ' || e.key === 'ArrowUp') && S.mode === 'run') { e.preventDefault(); launch(); }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    document.addEventListener('keyup', e => { const d = keyDir(e); if (d && S) S.keys[d] = false; });

    k.cv.style.touchAction = 'none';
    const toX = e => { const r = k.cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
    k.cv.addEventListener('pointermove', e => { if (S.mode === 'run') S.pointer = toX(e); });
    k.cv.addEventListener('pointerdown', e => { if (S.mode !== 'run') return; S.pointer = toX(e); launch(); });

    k.difficulty('ports', () => { reset(); k.stat('best', k.bestOf('ports.best')); k.stat('lives', S.lives); });
    reset();
    k.stat('best', k.bestOf('ports.best'));
    k.stat('lives', S.lives);
}
