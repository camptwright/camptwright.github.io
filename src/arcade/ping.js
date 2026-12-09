// Ping: paddle tennis against a remote host. The host only sees the packet as
// often as its latency allows, so it reacts late. First to 7.
import { setup, W, H } from './kit.js';

const PH = 28, BALL = 4, WIN = 7, YOU_X = 10, HOST_X = W - 14;
// Per difficulty: the host's latency (s between looks), its paddle speed, and the serve speed.
const TUNE = { easy: { lag: 0.24, host: 92, serve: 100 }, normal: { lag: 0.15, host: 112, serve: 115 }, hard: { lag: 0.08, host: 138, serve: 130 } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;

    function reset() {
        S = { mode: 'ready', you: 0, host: 0, py: H / 2, hy: H / 2, keys: {}, pointer: null, think: 0, target: H / 2, ball: null };
        serve(1);
    }
    const T = () => k.tune(TUNE);
    function serve(dir) { S.ball = { x: W / 2, y: H / 2, vx: dir * T().serve, vy: (Math.random() - 0.5) * 90, wait: 0.8 }; }
    const lag = () => (k.cheat ? 0.42 : T().lag);
    const hostSpeed = () => (k.cheat ? 70 : T().host) + S.you * 5;

    function hit(py, dir, x) {
        const b = S.ball;
        const off = clamp(((b.y + BALL / 2) - py) / (PH / 2), -1, 1);
        const sp = Math.min(270, Math.hypot(b.vx, b.vy) * 1.06);
        b.vx = dir * Math.cos(off * 0.9) * sp; b.vy = Math.sin(off * 0.9) * sp; b.x = x;
        k.sfx.move?.();
    }

    function point(who) {
        S[who]++;
        k.sfx[who === 'you' ? 'fixed' : 'fail']?.();
        k.say(`${S.you} to ${S.host}`);
        if (S.you >= WIN || S.host >= WIN) return over();
        serve(who === 'you' ? 1 : -1);
    }

    function update(dt) {
        const dir = (S.keys.down ? 1 : 0) - (S.keys.up ? 1 : 0);
        if (S.pointer != null) S.py += (S.pointer - S.py) * Math.min(1, dt * 16);
        S.py = clamp(S.py + dir * 175 * dt, PH / 2 + 2, H - PH / 2 - 2);

        const b = S.ball;
        // The host acts on a stale view of the packet.
        if ((S.think -= dt) <= 0) { S.think = lag(); S.target = b.vx > 0 ? b.y + (Math.random() - 0.5) * 16 : H / 2; }
        const d = S.target - S.hy;
        S.hy = clamp(S.hy + Math.sign(d) * Math.min(Math.abs(d), hostSpeed() * dt), PH / 2 + 2, H - PH / 2 - 2);

        if (b.wait > 0) { b.wait -= dt; return; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < 2) { b.y = 2; b.vy = Math.abs(b.vy); }
        if (b.y > H - 2 - BALL) { b.y = H - 2 - BALL; b.vy = -Math.abs(b.vy); }
        const onPaddle = py => b.y + BALL >= py - PH / 2 && b.y <= py + PH / 2;
        if (b.vx < 0 && b.x <= YOU_X + 4 && b.x >= YOU_X - 4 && onPaddle(S.py)) hit(S.py, 1, YOU_X + 4);
        if (b.vx > 0 && b.x + BALL >= HOST_X && b.x + BALL <= HOST_X + 8 && onPaddle(S.hy)) hit(S.hy, -1, HOST_X - BALL);
        if (b.x < -8) point('host');
        else if (b.x > W + 8) point('you');
    }

    function over() {
        S.mode = 'over';
        const won = S.you > S.host, margin = S.you - S.host;
        if (won) { k.unlock('roundtrip'); if (k.best('ping.best', margin)) k.stat('best', `+${margin}`); }
        k.overlay(won ? 'Reply received' : 'Request timed out', won ? 'Round trip' : '100% packet loss',
            `${S.you} to ${S.host}.${won ? '' : ' The host had the lower latency today.'}${k.cheatNote()}`, 'Ping again');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        for (let y = 4; y < H; y += 10) px(W / 2, y, 1, 5, C.surface2);
        k.text(String(S.you), W / 2 - 24, 20, C.text2, 'center', 24);
        k.text(String(S.host), W / 2 + 24, 20, C.text2, 'center', 24);
        k.text('you', YOU_X + 2, H - 8, C.text3, 'left');
        k.text(`host · ${Math.round(lag() * 1000)} ms`, HOST_X + 4, H - 8, k.cheat ? C.gold : C.text3, 'right');
        px(YOU_X, S.py - PH / 2, 4, PH, C.text);
        px(HOST_X, S.hy - PH / 2, 4, PH, C.text2);
        const b = S.ball;
        if (!(b.wait > 0) || Math.floor(performance.now() / 150) % 2) px(b.x, b.y, BALL, BALL, C.gold);
    }

    k.loop(dt => {
        if (S.mode === 'run') { update(dt); k.stat('you', S.you); k.stat('host', S.host); }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'Connection held open.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Lag switch', () => k.say('Cheat on: the host lags'));

    const keyDir = e => ({ ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' }[e.key]);
    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const d = keyDir(e);
        if (d && S.mode === 'run') { e.preventDefault(); S.keys[d] = true; S.pointer = null; }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    document.addEventListener('keyup', e => { const d = keyDir(e); if (d && S) S.keys[d] = false; });
    k.cv.style.touchAction = 'none';
    const toY = e => { const r = k.cv.getBoundingClientRect(); return (e.clientY - r.top) / r.height * H; };
    k.cv.addEventListener('pointermove', e => { if (S.mode === 'run') S.pointer = toY(e); });
    k.cv.addEventListener('pointerdown', e => { if (S.mode === 'run') S.pointer = toY(e); });

    const showBest = () => { const b = k.bestOf('ping.best', null); k.stat('best', b == null ? '–' : `+${b}`); };
    k.difficulty('ping', () => { reset(); showBest(); });
    reset();
    showBest();
}
