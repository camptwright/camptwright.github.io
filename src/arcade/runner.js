// CI Runner: your commit runs down the pipeline. Jump the failing tests; hold
// the jump to go higher. It speeds up the longer the build stays green.
import { setup, W, H } from './kit.js';

const GROUND = 150, PX = 40, PWID = 8, PHGT = 10;
// Per difficulty: starting speed, speed-up per second, top speed.
const TUNE = { easy: { v: 100, dv: 3, max: 250 }, normal: { v: 120, dv: 4, max: 300 }, hard: { v: 145, dv: 5, max: 340 } };
// The pipeline's stages, by distance. Each one names the level you're on.
const STAGES = [[0, 'Lint'], [150, 'Unit tests'], [400, 'Integration'], [700, 'Build'], [1000, 'Deploy']];

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);

    function reset() {
        S = { mode: 'ready', y: GROUND - PHGT, vy: 0, hold: false, obs: [], gap: 1.2, dist: 0, t: 0, speed: T().v, stage: 0, banner: 0, scroll: 0, landed: true };
    }
    const gravity = () => (k.cheat ? 520 : 900);

    function jump() {
        if (S.mode !== 'run' || !S.landed) return;
        S.vy = -290; S.landed = false; S.hold = true;
        k.sfx.move?.();
    }

    function update(dt) {
        S.t += dt;
        S.speed = Math.min(T().max, T().v + S.t * T().dv);
        S.dist += S.speed * dt / 10;
        S.scroll += S.speed * dt;

        // Holding the jump while rising softens gravity: a higher jump.
        S.vy += gravity() * (S.hold && S.vy < 0 ? 0.5 : 1) * dt;
        S.y += S.vy * dt;
        if (S.y >= GROUND - PHGT) { S.y = GROUND - PHGT; S.vy = 0; S.landed = true; }

        S.gap -= dt;
        if (S.gap <= 0) {
            const h = 8 + (Math.random() * (S.t > 20 ? 20 : 12) | 0);
            const w = 6 + (Math.random() * 3 | 0) * 4;
            S.obs.push({ x: W + 4, w, h });
            if (S.t > 30 && Math.random() < 0.3) S.obs.push({ x: W + 4 + w + 3, w: 6, h: 8 + (Math.random() * 8 | 0) });
            S.gap = (0.75 + Math.random() * 0.9) * (180 / S.speed) + 0.25;
        }
        S.obs = S.obs.filter(o => {
            o.x -= S.speed * dt;
            if (o.x < PX + PWID - 1 && o.x + o.w > PX + 1 && S.y + PHGT > GROUND - o.h + 1) over();
            return o.x + o.w > -4;
        });
        const st = STAGES.findLastIndex(([m]) => S.dist >= m);
        if (st !== S.stage) { S.stage = st; S.banner = 1.4; k.sfx.select?.(); k.say(`Stage: ${STAGES[st][1]}`); }
        if (S.banner > 0) S.banner -= dt;
        k.stat('stage', STAGES[S.stage][1]);
        if (S.dist >= 1000 && !S.badge) { S.badge = true; k.unlock('greenbuild'); k.sfx.trophy?.(); k.say('1000 metres: green build'); }
    }

    function over() {
        if (S.mode !== 'run') return;
        S.mode = 'over';
        k.sfx.fail?.();
        const d = Math.floor(S.dist);
        if (k.best('runner.best', d)) k.stat('best', `${d}m`);
        k.say(`Build failed at ${d} metres`);
        k.overlay('Build failed', d >= 1000 ? 'Green for a long time' : 'Red build',
            `A failing test stopped the pipeline at ${d} m, in ${STAGES[S.stage][1]}.${k.cheatNote()}`, 'Re-run the job');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        // Server-rack skyline, scrolling slowly behind
        for (let i = 0; i < 9; i++) {
            const x = ((i * 46 - S.scroll * 0.2) % 414 + 414) % 414 - 46;
            const h = 30 + (i * 37 % 40);
            px(x, GROUND - h, 30, h, C.surface);
            for (let y = GROUND - h + 4; y < GROUND - 4; y += 6) px(x + 4, y, 2, 1, (i + y) % 3 ? C.surface2 : C.text3);
        }
        px(0, GROUND, W, 1, C.line);
        if (S.banner > 0) k.text(`Stage: ${STAGES[S.stage][1]}`, W / 2, 24, C.gold, 'center', 16);
        for (let x = -(S.scroll % 12); x < W; x += 12) px(x, GROUND + 4, 6, 1, C.surface2);
        // Failing tests
        S.obs.forEach(o => {
            px(o.x, GROUND - o.h, o.w, o.h, C.bad);
            px(o.x + o.w / 2 - 1, GROUND - o.h + 2, 2, 2, C.bg);
        });
        // The commit
        px(PX, S.y, PWID, PHGT, C.text);
        px(PX + 5, S.y + 2, 2, 2, C.bg);
        if (S.landed && S.mode === 'run') px(PX + (Math.floor(S.t * 12) % 2 ? 1 : 5), S.y + PHGT, 2, 1, C.text2);
        k.text(`${Math.floor(S.dist)} m`, W - 8, 12, C.text2, 'right');
        if (k.cheat) k.text('low gravity', 8, 12, C.gold);
    }

    k.loop(dt => {
        if (S.mode === 'run') { update(dt); k.stat('dist', `${Math.floor(S.dist)}m`); k.stat('speed', Math.round(S.speed)); }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'Pipeline on hold.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Low gravity', () => k.say('Cheat on: low gravity'));

    const isJump = e => [' ', 'ArrowUp', 'w', 'W'].includes(e.key);
    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        if (isJump(e) && S.mode === 'run') { e.preventDefault(); if (!e.repeat) jump(); }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    document.addEventListener('keyup', e => { if (isJump(e) && S) S.hold = false; });
    k.cv.style.touchAction = 'none';
    k.cv.addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
    addEventListener('pointerup', () => { if (S) S.hold = false; });

    const showBest = () => { const b = k.bestOf('runner.best', null); k.stat('best', b == null ? '–' : `${b}m`); };
    k.difficulty('runner', () => { reset(); showBest(); });
    reset();
    showBest();
}
