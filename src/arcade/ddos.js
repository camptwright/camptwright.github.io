// Rate Limit: a wave of bot requests marches down on the server. Shoot them
// down before they reach it, and dodge the junk they throw. Waves get faster.
import { setup, W, H } from './kit.js';

// Per difficulty: server health, march speed and how often junk is thrown (higher = less often).
const TUNE = { easy: { hp: 5, march: 0.8, junk: 1.4 }, normal: { hp: 3, march: 1, junk: 1 }, hard: { hp: 2, march: 1.25, junk: 0.75 } };
const COLS = 8, ROWS = 4, BW = 12, BH = 7, SX = 22, SY = 14, PY = 168, PW = 14;

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);

    function formation(wave) {
        const bots = [];
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) bots.push({ c, r, alive: true });
        return { bots, fx: 40, fy: 16 + Math.min(wave - 1, 4) * 6, dir: 1 };
    }
    function reset() {
        S = { mode: 'ready', wave: 1, hp: T().hp, score: 0, x: W / 2, keys: {}, pointer: null, firing: false, cool: 0, shots: [], junk: [], hurt: 0, fireAcc: 0, frame: 0, ...formation(1) };
    }
    const alive = () => S.bots.filter(b => b.alive);
    const march = () => (14 + S.wave * 5) * (1 + (COLS * ROWS - alive().length) / 14) * T().march;
    const botX = b => S.fx + b.c * SX, botY = b => S.fy + b.r * SY;

    function fire() {
        if (S.cool > 0 || S.mode !== 'run') return;
        S.cool = 0.32;
        const spread = k.cheat ? [-50, 0, 50] : [0];
        spread.forEach(vx => S.shots.push({ x: S.x, y: PY - 4, vx }));
        k.sfx.move?.();
    }

    function update(dt) {
        const dir = (S.keys.right ? 1 : 0) - (S.keys.left ? 1 : 0);
        if (S.pointer != null) S.x += (S.pointer - S.x) * Math.min(1, dt * 14);
        S.x = Math.max(PW / 2 + 2, Math.min(W - PW / 2 - 2, S.x + dir * 150 * dt));
        S.cool -= dt; S.hurt -= dt;
        if (S.firing) fire();

        // Formation marches side to side and steps down at the edges.
        const live = alive();
        S.fx += S.dir * march() * dt;
        const minX = Math.min(...live.map(botX)), maxX = Math.max(...live.map(botX)) + BW;
        if ((S.dir > 0 && maxX > W - 6) || (S.dir < 0 && minX < 6)) { S.dir *= -1; S.fy += 6; }
        if (Math.max(...live.map(botY)) + BH >= PY - 4) return over(false);

        // The lowest bot in a random column throws junk.
        S.fireAcc += dt;
        if (S.fireAcc > Math.max(0.35, 1.1 - S.wave * 0.12) * T().junk) {
            S.fireAcc = 0;
            const cols = [...new Set(live.map(b => b.c))];
            const c = cols[Math.random() * cols.length | 0];
            const low = live.filter(b => b.c === c).sort((a, b) => b.r - a.r)[0];
            S.junk.push({ x: botX(low) + BW / 2, y: botY(low) + BH });
        }

        S.shots = S.shots.filter(s => {
            s.y -= 220 * dt; s.x += s.vx * dt;
            const hit = live.find(b => b.alive && s.x >= botX(b) - 1 && s.x <= botX(b) + BW + 1 && s.y >= botY(b) && s.y <= botY(b) + BH);
            if (hit) { hit.alive = false; S.score += 10 * S.wave; k.sfx.select?.(); return false; }
            return s.y > 0;
        });
        S.junk = S.junk.filter(j => {
            j.y += (70 + S.wave * 8) * dt;
            if (S.hurt <= 0 && j.y >= PY && j.y <= PY + 6 && Math.abs(j.x - S.x) <= PW / 2 + 1) {
                S.hp--; S.hurt = 1; k.sfx.fail?.(); k.say(`Hit. ${S.hp} left`);
                if (S.hp <= 0) over(false);
                return false;
            }
            return j.y < H;
        });

        if (!alive().length) {
            if (S.wave === 3) k.unlock('ratelimited');
            S.wave++;
            k.sfx.trophy?.();
            k.say(`Wave ${S.wave}`);
            Object.assign(S, formation(S.wave), { shots: [], junk: [] });
        }
    }

    function over() {
        S.mode = 'over';
        if (k.best('ddos.best', S.score)) k.stat('best', S.score);
        k.overlay('Server overwhelmed', S.wave > 3 ? 'Rate limited' : 'Service unavailable',
            `Held out to wave ${S.wave} with ${S.score} points.${k.cheatNote()}`, 'Scale back up');
    }

    function draw(dt) {
        px(0, 0, W, H, C.bg);
        S.frame += dt;
        const step = Math.floor(S.frame * 3) % 2;
        S.bots.forEach(b => {
            if (!b.alive) return;
            const x = botX(b), y = botY(b);
            px(x, y, BW, BH - 2, b.r === 0 ? C.bad : C.text3);
            px(x + 3, y + 2, 2, 1, C.bg); px(x + 7, y + 2, 2, 1, C.bg);
            px(x + (step ? 1 : 3), y + BH - 2, 2, 2, b.r === 0 ? C.bad : C.text3);
            px(x + BW - (step ? 3 : 5), y + BH - 2, 2, 2, b.r === 0 ? C.bad : C.text3);
        });
        S.shots.forEach(s => px(s.x, s.y, 1, 4, C.gold));
        S.junk.forEach(j => px(j.x - 1, j.y, 2, 3, C.bad));
        // The rate limiter
        if (S.hurt <= 0 || Math.floor(S.frame * 10) % 2) {
            px(S.x - PW / 2, PY, PW, 5, C.text);
            px(S.x - 1, PY - 3, 2, 3, C.text);
        }
        px(0, PY + 8, W, 1, C.line);
        k.text(`wave ${S.wave}`, 6, H - 4, C.text3);
        for (let i = 0; i < S.hp; i++) px(W - 10 - i * 8, H - 5, 5, 3, C.text3);
    }

    k.loop(dt => {
        if (S.mode === 'run') { update(dt); k.stat('wave', S.wave); k.stat('score', S.score); k.stat('hp', S.hp); }
        draw(S.mode === 'run' ? dt : 0);
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'Requests queued.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Autoscaling: triple shot', () => k.say('Cheat on: triple shot'));

    const keyDir = e => ({ ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' }[e.key]);
    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const d = keyDir(e);
        if (d && S.mode === 'run') { e.preventDefault(); S.keys[d] = true; S.pointer = null; }
        else if ((e.key === ' ' || e.key === 'ArrowUp') && S.mode === 'run') { e.preventDefault(); S.firing = true; }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    document.addEventListener('keyup', e => {
        const d = keyDir(e);
        if (d && S) S.keys[d] = false;
        if ((e.key === ' ' || e.key === 'ArrowUp') && S) S.firing = false;
    });
    k.cv.style.touchAction = 'none';
    const toX = e => { const r = k.cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * W; };
    k.cv.addEventListener('pointerdown', e => { if (S.mode === 'run') { S.pointer = toX(e); S.firing = true; } });
    k.cv.addEventListener('pointermove', e => { if (S.mode === 'run' && (e.buttons || e.pointerType === 'mouse')) S.pointer = toX(e); });
    addEventListener('pointerup', () => { if (S) S.firing = false; });

    k.difficulty('ddos', () => { reset(); k.stat('best', k.bestOf('ddos.best')); k.stat('hp', S.hp); });
    reset();
    k.stat('best', k.bestOf('ddos.best'));
}
