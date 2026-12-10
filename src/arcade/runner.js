// CI Runner: your commit runs down the pipeline. Jump the failing tests; hold
// the jump to go higher, duck under flaky tests. Each stage brings a new kind of
// obstacle, and it speeds up the longer the build stays green.
import { setup, W, H } from './kit.js';

const GROUND = 150, PX = 40, PWID = 8, PHGT = 10, DUCK = 5;
// Per difficulty: starting speed, speed-up per second, top speed.
const TUNE = { easy: { v: 100, dv: 3, max: 250 }, normal: { v: 120, dv: 4, max: 300 }, hard: { v: 145, dv: 5, max: 340 } };
// The pipeline's stages, by distance, and what each one adds.
const STAGES = [[0, 'Lint'], [150, 'Unit tests'], [400, 'Integration'], [700, 'Build'], [1000, 'Deploy']];
// Obstacles: a failing test (jump it), a flaky test overhead (duck), a missing
// dependency (a gap in the floor), a merge conflict (a tall wall: hold the jump)
// and a timeout that bounces.
const KINDS = ['test', 'flaky', 'pit', 'conflict', 'timeout'];
const NEWS = ['', 'flaky tests overhead: duck', 'missing dependencies: jump the gaps', 'merge conflicts: hold the jump', 'timeouts that bounce'];

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);

    function reset() {
        S = { mode: 'ready', y: GROUND - PHGT, vy: 0, obs: [], gap: 1.2, dist: 0, t: 0, speed: T().v, stage: 0, banner: 0, scroll: 0, landed: true, fall: false };
    }
    const gravity = () => (k.cheat ? 520 : 900);
    const height = () => (held.down && S.landed ? DUCK : PHGT);

    function jump() {
        if (S.mode !== 'run' || !S.landed || S.fall) return;
        S.vy = -290; S.landed = false;
        k.sfx.move?.();
    }

    function spawn() {
        // Stage n can throw anything up to kind n; the newest kind turns up more often.
        const top = Math.min(S.stage, KINDS.length - 1);
        const kind = KINDS[Math.random() < 0.35 ? top : Math.random() * (top + 1) | 0];
        const x = W + 4;
        if (kind === 'test') {
            const h = 8 + (Math.random() * (S.t > 20 ? 20 : 12) | 0), w = 6 + (Math.random() * 3 | 0) * 4;
            S.obs.push({ kind, x, w, h, y: GROUND - h });
            if (S.t > 30 && Math.random() < 0.3) S.obs.push({ kind, x: x + w + 3, w: 6, h: 8, y: GROUND - 8 });
        } else if (kind === 'flaky') S.obs.push({ kind, x, w: 12, h: 6, y: GROUND - (Math.random() < 0.5 ? 14 : 12) });
        else if (kind === 'pit') S.obs.push({ kind, x, w: 18 + (Math.random() * 3 | 0) * 6, h: 0, y: GROUND });
        else if (kind === 'conflict') S.obs.push({ kind, x, w: 8, h: 44, y: GROUND - 44 });
        else S.obs.push({ kind, x, w: 8, h: 8, y: GROUND - 8, ph: Math.random() * 6 });
    }

    function update(dt) {
        S.t += dt;
        S.speed = Math.min(T().max, T().v + S.t * T().dv);
        S.dist += S.speed * dt / 10;
        S.scroll += S.speed * dt;

        // Holding the jump while rising softens gravity: a higher jump. Down in the air drops fast.
        S.vy += gravity() * (held.jump && S.vy < 0 ? 0.5 : held.down ? 2 : 1) * dt;
        S.y += S.vy * dt;
        const cx = PX + PWID / 2;
        const overPit = S.obs.some(o => o.kind === 'pit' && cx > o.x + 1 && cx < o.x + o.w - 1);
        if (!S.fall && S.y >= GROUND - PHGT) {
            if (!overPit) { S.y = GROUND - PHGT; S.vy = 0; S.landed = true; }
            else { S.landed = false; if (S.y > GROUND - PHGT + 2) S.fall = true; }
        }
        if (S.y > H) return over('A missing dependency swallowed the build');

        S.gap -= dt;
        if (S.gap <= 0) {
            spawn();
            S.gap = (0.75 + Math.random() * 0.9) * (180 / S.speed) + 0.25 + (S.obs.at(-1).kind === 'conflict' ? 0.2 : 0);
        }
        const top = S.y + PHGT - height();
        S.obs = S.obs.filter(o => {
            o.x -= S.speed * dt;
            if (o.kind === 'timeout') o.y = GROUND - 8 - Math.abs(Math.sin(S.t * 3.2 + o.ph)) * 30;
            if (o.kind !== 'pit' && o.x < PX + PWID - 1 && o.x + o.w > PX + 1 && top < o.y + o.h - 1 && S.y + PHGT > o.y + 1)
                over({ test: 'A failing test', flaky: 'A flaky test', conflict: 'A merge conflict', timeout: 'A timeout' }[o.kind] + ' stopped the pipeline');
            return o.x + o.w > -4;
        });
        const st = STAGES.findLastIndex(([m]) => S.dist >= m);
        if (st !== S.stage) { S.stage = st; S.banner = 1.8; k.sfx.select?.(); k.say(`Stage: ${STAGES[st][1]}. New: ${NEWS[st]}`); }
        if (S.banner > 0) S.banner -= dt;
        k.stat('stage', STAGES[S.stage][1]);
        if (S.dist >= 1000 && !S.badge) { S.badge = true; k.unlock('greenbuild'); k.sfx.trophy?.(); k.say('1000 metres: green build'); }
    }

    function over(why) {
        if (S.mode !== 'run') return;
        S.mode = 'over';
        k.sfx.fail?.();
        const d = Math.floor(S.dist);
        if (k.best('runner.best', d)) k.stat('best', `${d}m`);
        k.say(`Build failed at ${d} metres`);
        k.overlay('Build failed', d >= 1000 ? 'Green for a long time' : 'Red build',
            `${why} at ${d} m, in ${STAGES[S.stage][1]}.${k.cheatNote()}`, 'Re-run the job');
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
        for (let x = -(S.scroll % 12); x < W; x += 12) px(x, GROUND + 4, 6, 1, C.surface2);
        if (S.banner > 0) {
            k.text(`Stage: ${STAGES[S.stage][1]}`, W / 2, 24, C.gold, 'center', 16);
            if (NEWS[S.stage]) k.text(`New: ${NEWS[S.stage]}`, W / 2, 40, C.text2, 'center');
        }
        const f = Math.floor(S.t * 8) % 2;
        S.obs.forEach(o => {
            if (o.kind === 'pit') {
                px(o.x, GROUND, o.w, H - GROUND, C.bg);
                px(o.x, GROUND, 1, 6, C.bad); px(o.x + o.w - 1, GROUND, 1, 6, C.bad);
            } else if (o.kind === 'flaky') {
                px(o.x, o.y, o.w, o.h, C.gold);
                px(o.x + 2, o.y - (f ? 2 : 1), 3, 1, C.text3); px(o.x + 7, o.y - (f ? 1 : 2), 3, 1, C.text3);
                px(o.x + 5, o.y + 2, 2, 2, C.bg);
            } else if (o.kind === 'conflict') {
                px(o.x, o.y, o.w, o.h, C.bad);
                for (let y = o.y + 2; y < GROUND - 2; y += 6) px(o.x + 2, y, 4, 2, C.bg);
            } else if (o.kind === 'timeout') {
                px(o.x + 2, o.y, 4, 8, C.bad); px(o.x, o.y + 2, 8, 4, C.bad); px(o.x + 3, o.y + 3, 2, 2, C.bg);
            } else {
                px(o.x, o.y, o.w, o.h, C.bad);
                px(o.x + o.w / 2 - 1, o.y + 2, 2, 2, C.bg);
            }
        });
        // The commit, squashed while ducking
        const ph = height(), y = S.y + PHGT - ph;
        px(PX, y, PWID + (ph < PHGT ? 2 : 0), ph, C.text);
        px(PX + 5, y + (ph < PHGT ? 1 : 2), 2, 2, C.bg);
        if (S.landed && S.mode === 'run') px(PX + (Math.floor(S.t * 12) % 2 ? 1 : 5), S.y + PHGT, 2, 1, C.text2);
        k.text(`${Math.floor(S.dist)} m`, W - 8, 12, C.text2, 'right');
        if (k.cheat) k.text('low gravity', 8, 12, C.gold);
    }

    const held = k.controls({
        ' ': 'jump', ArrowUp: 'jump', w: 'jump', W: 'jump', ArrowDown: 'down', s: 'down', S: 'down', p: 'pause', P: 'pause', Escape: 'pause',
    }, ['down', '|', 'jump']);
    k.onPress = n => {
        if (n === 'pause') return S.mode === 'paused' ? k.onGo() : pause();
        if (n === 'jump') jump();
    };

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

    // Tapping the screen jumps too; the pad below it has duck.
    k.cv.style.touchAction = 'none';
    k.cv.addEventListener('pointerdown', e => { e.preventDefault(); held.jump = true; jump(); });
    addEventListener('pointerup', () => { held.jump = false; });

    const showBest = () => { const b = k.bestOf('runner.best', null); k.stat('best', b == null ? '–' : `${b}m`); };
    k.difficulty('runner', () => { reset(); showBest(); });
    reset();
    showBest();
}
