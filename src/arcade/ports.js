// Firewall: bounce the probe to close every open port. Gold ports are exposed
// services and take two hits. Miss the probe three times and the box is breached.
import { setup, W, H } from './kit.js';

const COLS = 8, BW = 34, BH = 12, GAP = 4, X0 = 10, Y0 = 18;
const ROWS = [
    ['3389', '445', '23', '21', '5900', '1433', '27017', '11211'],
    ['22', '80', '443', '8080', '8443', '3000', '5000', '9090'],
    ['5432', '6379', '3306', '9200', '5601', '8086', '1883', '2375'],
    ['53', '123', '161', '389', '636', '993', '995', '587'],
];
const PY = 166, PH = 4, BALL = 3;

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const padW = () => (k.cheat ? 76 : 44);

    function reset() {
        S = {
            mode: 'ready', lives: 3, score: 0, px: W / 2, held: true, keys: {}, pointer: null,
            ball: { x: W / 2, y: PY - BALL, vx: 0, vy: 0 },
            bricks: ROWS.flatMap((row, r) => row.map((label, c) => ({ x: X0 + c * (BW + GAP), y: Y0 + r * (BH + GAP), label, hard: r === 0, hp: r === 0 ? 2 : 1, alive: true }))),
        };
    }
    const open = () => S.bricks.filter(b => b.alive).length;
    const speed = () => 130 + (ROWS.length * COLS - open()) * 2.2;

    function launch() {
        if (S.mode !== 'run' || !S.held) return;
        S.held = false;
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
        S.ball.vx = Math.cos(a) * speed(); S.ball.vy = Math.sin(a) * speed();
        k.sfx.select?.();
    }

    function update(dt) {
        const pw = padW();
        if (S.pointer != null) S.px += (S.pointer - S.px) * Math.min(1, dt * 18);
        const dir = (S.keys.right ? 1 : 0) - (S.keys.left ? 1 : 0);
        S.px += dir * 210 * dt;
        S.px = Math.max(pw / 2 + 2, Math.min(W - pw / 2 - 2, S.px));

        const b = S.ball;
        if (S.held) { b.x = S.px; b.y = PY - BALL - 1; return; }

        // Substeps keep the probe from tunnelling through bricks at speed.
        const steps = 3;
        for (let s = 0; s < steps; s++) {
            const ox = b.x, oy = b.y;
            b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
            if (b.x < 1) { b.x = 1; b.vx = Math.abs(b.vx); }
            if (b.x > W - 1 - BALL) { b.x = W - 1 - BALL; b.vx = -Math.abs(b.vx); }
            if (b.y < 1) { b.y = 1; b.vy = Math.abs(b.vy); }

            // Paddle: the angle depends on where it hits.
            if (b.vy > 0 && b.y + BALL >= PY && oy + BALL <= PY + 1 && b.x + BALL >= S.px - pw / 2 && b.x <= S.px + pw / 2) {
                const off = ((b.x + BALL / 2) - S.px) / (pw / 2);
                const a = -Math.PI / 2 + Math.max(-1, Math.min(1, off)) * 1.05;
                const v = speed();
                b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
                b.y = PY - BALL;
                k.sfx.move?.();
            }

            for (const br of S.bricks) {
                if (!br.alive || b.x + BALL < br.x || b.x > br.x + BW || b.y + BALL < br.y || b.y > br.y + BH) continue;
                const fromSide = ox + BALL <= br.x || ox >= br.x + BW;
                if (fromSide) b.vx = -b.vx; else b.vy = -b.vy;
                b.x = ox; b.y = oy;
                br.hp--;
                if (br.hp <= 0) {
                    br.alive = false;
                    S.score += br.hard ? 25 : 10;
                    k.sfx.fixed?.();
                    k.say(`Port ${br.label} closed`);
                } else k.sfx.select?.();
                // Keep the speed in step with progress.
                const v = speed(), m = Math.hypot(b.vx, b.vy);
                b.vx *= v / m; b.vy *= v / m;
                break;
            }
            if (!open()) return over(true);
        }

        if (b.y > H) {
            S.lives--;
            k.sfx.fail?.();
            k.say(S.lives ? `Breach. ${S.lives} left` : 'Box compromised');
            if (!S.lives) return over(false);
            S.held = true;
        }
    }

    function over(won) {
        S.mode = 'over';
        if (k.best('ports.best', S.score)) k.stat('best', S.score);
        if (won) k.unlock('hardened');
        k.overlay(won ? 'Scan complete' : 'Compromised', won ? 'Nothing listening' : 'Breach',
            won ? `Every port closed with ${S.lives} ${S.lives === 1 ? 'breach' : 'breaches'} to spare. ${S.score} points.${k.cheatNote()}`
                : `${open()} ports still open. ${S.score} points.${k.cheatNote()}`, 'Harden again');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        S.bricks.forEach(br => {
            if (!br.alive) return;
            const hard = br.hp > 1;
            px(br.x, br.y, BW, BH, hard ? C.gold : C.surface2);
            px(br.x, br.y + BH - 1, BW, 1, hard ? C.bg : C.line);
            k.text(br.label, br.x + BW / 2, br.y + BH / 2, hard ? C.bg : C.text2, 'center');
        });
        // Firewall paddle
        const pw = padW();
        px(S.px - pw / 2, PY, pw, PH, C.text);
        for (let x = S.px - pw / 2 + 3; x < S.px + pw / 2 - 2; x += 6) px(x, PY + 1, 3, 1, C.bg);
        // Probe
        px(S.ball.x, S.ball.y, BALL, BALL, C.gold);
        // Lives
        for (let i = 0; i < S.lives; i++) px(W - 12 - i * 8, H - 6, 5, 3, C.text3);
        if (S.held && S.mode === 'run') k.text('space or tap to launch', W / 2, 120, C.text3, 'center');
    }

    k.loop(dt => {
        if (S.mode === 'run') { update(dt); k.stat('open', open()); k.stat('lives', S.lives); k.stat('score', S.score); }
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

    reset();
    k.stat('best', k.store.get('ports.best', null) ?? '–');
}
