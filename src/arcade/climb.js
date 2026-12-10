// Cable Tray: a jammed tape library at the top of the server room throws tape
// cartridges down the sloped cable trays. Climb the ladders to the reset switch.
// Jump tapes for points. Floor 2 adds sparks that wander the trays; floor 3 adds
// tapes dropped straight down.
import { setup, W, H } from './kit.js';

// Trays, bottom up: x extent and the height at each screen edge (y grows downwards,
// so tapes roll towards the bigger y). The last one is the ledge with the reset switch.
const TRAYS = [
    { x0: 0, x1: 320, yL: 170, yR: 166 },
    { x0: 0, x1: 300, yL: 138, yR: 144 },
    { x0: 20, x1: 320, yL: 114, yR: 108 },
    { x0: 0, x1: 300, yL: 82, yR: 88 },
    { x0: 20, x1: 320, yL: 58, yR: 52 },
    { x0: 36, x1: 112, yL: 28, yR: 28 },
];
const GOAL = TRAYS.length - 1;
// Floors: ladders as [x, lower tray]. Each floor climbs a different way.
const FLOORS = [
    { name: 'Tape library', ladders: [[250, 0], [90, 0], [40, 1], [190, 1], [150, 2], [270, 2], [60, 3], [210, 3], [74, 4]] },
    { name: 'Cold aisle', ladders: [[160, 0], [290, 0], [30, 1], [120, 1], [230, 2], [280, 2], [40, 3], [140, 3], [100, 4]] },
    { name: 'Loading dock', ladders: [[294, 0], [60, 1], [130, 1], [280, 2], [180, 2], [24, 3], [250, 3], [50, 4]] },
];
const ROBOT_X = 288;
// Per difficulty: lives, roll speed, seconds between throws, chance a tape takes a ladder, sparks on floor 2+.
const TUNE = {
    easy: { lives: 5, roll: 44, throw: 2.8, ladder: 0.2, sparks: 1 },
    normal: { lives: 3, roll: 54, throw: 2.1, ladder: 0.33, sparks: 2 },
    hard: { lives: 2, roll: 64, throw: 1.6, ladder: 0.45, sparks: 3 },
};

const trayY = (i, x) => { const t = TRAYS[i]; return t.yL + (t.yR - t.yL) * x / W; };
const downhill = i => Math.sign(TRAYS[i].yR - TRAYS[i].yL) || -1;

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);
    const ladders = () => FLOORS[S.floor].ladders;

    function reset() {
        S = { mode: 'ready', floor: 0, lives: T().lives, score: 0, t: 0 };
        floor(0);
    }
    function floor(n) {
        S.floor = n; S.banner = 1.6;
        respawn();
        k.stat('floor', `${n + 1}/3`);
    }
    function respawn() {
        S.p = { x: 14, y: trayY(0, 14), tray: 0, vy: 0, air: false, jdir: 0, ladder: null, face: 1, step: 0 };
        S.bonus = 3000; S.tapes = []; S.sparks = []; S.throwT = 1; S.sparkT = 3; S.dead = 0;
    }

    function rollSpeed() { return (T().roll + S.floor * 6) * (k.cheat ? 0.5 : 1); }

    function die() {
        if (S.dead) return;
        S.dead = 1.2;
        S.lives--;
        k.sfx.fail?.();
        k.say(S.lives ? `Hit. ${S.lives} left` : 'Out of lives');
    }

    function update(dt, held) {
        S.t += dt;
        if (S.banner > 0) S.banner -= dt;
        if (S.dead) {
            S.dead -= dt;
            if (S.dead <= 0) { if (S.lives <= 0) return over(false); respawn(); }
            return;
        }
        S.bonus = Math.max(0, S.bonus - dt * 50);
        if (S.bonus <= 0) return die();

        const p = S.p, dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        if (dir) p.face = dir;
        if (p.ladder) {
            const [lx, lo] = p.ladder, top = trayY(lo + 1, lx), bot = trayY(lo, lx);
            const v = (held.down ? 1 : 0) - (held.up ? 1 : 0);
            p.y += v * 38 * dt; p.step += Math.abs(v) * dt;
            if (p.y <= top) { p.y = top; p.tray = lo + 1; p.ladder = null; }
            else if (p.y >= bot) { p.y = bot; p.tray = lo; p.ladder = null; }
        } else if (p.air) {
            const t = TRAYS[p.tray];
            p.x = Math.max(t.x0 + 4, Math.min(t.x1 - 4, p.x + p.jdir * 52 * dt));
            p.vy += 420 * dt; p.y += p.vy * dt;
            if (p.vy > 0 && p.y >= trayY(p.tray, p.x)) { p.y = trayY(p.tray, p.x); p.air = false; }
        } else {
            const t = TRAYS[p.tray];
            p.x = Math.max(t.x0 + 4, Math.min(t.x1 - 4, p.x + dir * 52 * dt));
            p.y = trayY(p.tray, p.x);
            if (dir) p.step += dt;
            // A ladder starts within a few pixels: up from its bottom, down from its top.
            const near = ladders().find(([lx, lo]) => Math.abs(p.x - lx) < 4 && ((held.up && lo === p.tray) || (held.down && lo + 1 === p.tray)));
            if (near) { p.ladder = near; p.x = near[0]; }
        }
        if (p.tray === GOAL && !p.ladder) return cleared();

        // The robot throws a tape onto the top tray; on floor 3 some fall straight down.
        S.throwT -= dt;
        if (S.throwT <= 0) {
            S.throwT = T().throw * (0.7 + Math.random() * 0.6) - S.floor * 0.2;
            if (S.floor === 2 && Math.random() < 0.35) S.tapes.push({ drop: true, x: Math.max(26, Math.min(300, p.x + (Math.random() - 0.5) * 60)), y: 40, tray: 4 });
            else S.tapes.push({ x: ROBOT_X - 14, y: trayY(4, ROBOT_X - 14), tray: 4, vy: 0, fall: false, via: null, roll: 0 });
            S.arm = 0.3;
        }
        if (S.arm > 0) S.arm -= dt;

        const v = rollSpeed();
        S.tapes = S.tapes.filter(tp => {
            if (tp.drop) {
                tp.y += 80 * dt;
                if (tp.y > H) return false;
            } else if (tp.fall) {
                tp.vy += 300 * dt; tp.y += tp.vy * dt;
                const below = tp.tray - 1;
                if (below < 0) return false;
                if (tp.y >= trayY(below, tp.x)) { tp.tray = below; tp.y = trayY(below, tp.x); tp.fall = false; tp.vy = 0; }
            } else if (tp.via) {
                tp.y += 50 * dt;
                const lo = tp.via[1];
                if (tp.y >= trayY(lo, tp.x)) { tp.tray = lo; tp.y = trayY(lo, tp.x); tp.via = null; }
            } else {
                const d = downhill(tp.tray), nx = tp.x + d * v * dt;
                tp.roll += dt;
                // Passing the top of a ladder, a tape sometimes takes it.
                const lad = ladders().find(([lx, lo]) => lo + 1 === tp.tray && (tp.x - lx) * (nx - lx) <= 0 && tp.skip !== lx);
                if (lad) { tp.skip = lad[0]; if (Math.random() < T().ladder) { tp.x = lad[0]; tp.via = lad; return true; } }
                tp.x = nx;
                const t = TRAYS[tp.tray];
                if (tp.x < t.x0 || tp.x > t.x1) { if (tp.tray === 0) return false; tp.fall = true; tp.vy = 0; }
                else tp.y = trayY(tp.tray, tp.x);
            }
            // Hit, or jumped clean over it.
            if (Math.abs(tp.x - p.x) < 6 && tp.y - 5 < p.y && tp.y > p.y - 10) die();
            else if (!tp.drop && !tp.scored && p.air && tp.tray === p.tray && Math.abs(tp.x - p.x) < 4 && tp.y > p.y) {
                tp.scored = true; S.score += 100; k.sfx.fixed?.();
            }
            return true;
        });

        // Sparks from the PDU at the bottom right wander the trays and take ladders.
        if (S.floor >= 1) {
            S.sparkT -= dt;
            if (S.sparkT <= 0 && S.sparks.length < T().sparks) { S.sparkT = 5; S.sparks.push({ x: 312, tray: 0, dir: -1, ladder: null, y: trayY(0, 312) }); }
        }
        S.sparks.forEach(s => {
            if (s.ladder) {
                const [lx, lo] = s.ladder, goal = trayY(s.up ? lo + 1 : lo, lx);
                s.y += (s.up ? -1 : 1) * 26 * dt;
                if (s.up ? s.y <= goal : s.y >= goal) { s.tray = s.up ? lo + 1 : lo; s.y = goal; s.ladder = null; }
            } else {
                const t = TRAYS[s.tray], nx = s.x + s.dir * 30 * dt;
                const lad = ladders().find(([lx, lo]) => (s.x - lx) * (nx - lx) <= 0 && (lo === s.tray || lo + 1 === s.tray) && s.last !== lx);
                if (lad && Math.random() < 0.5 && !(lad[1] + 1 === GOAL)) { s.last = lad[0]; s.x = lad[0]; s.ladder = lad; s.up = lad[1] === s.tray; return; }
                if (lad) s.last = lad[0];
                s.x = nx;
                if (s.x < t.x0 + 4 || s.x > t.x1 - 4 || Math.random() < dt * 0.3) s.dir *= -1;
                s.x = Math.max(t.x0 + 4, Math.min(t.x1 - 4, s.x));
                s.y = trayY(s.tray, s.x);
            }
            if (Math.abs(s.x - p.x) < 5 && s.y - 4 < p.y && s.y > p.y - 10) die();
        });
    }

    function cleared() {
        const bonus = Math.round(S.bonus / 10) * 10;
        S.score += bonus;
        k.sfx.trophy?.();
        if (S.floor + 1 < FLOORS.length) {
            k.say(`Reset. Floor ${S.floor + 2}: ${FLOORS[S.floor + 1].name}. Bonus ${bonus}`);
            floor(S.floor + 1);
        } else over(true);
    }

    function over(won) {
        S.mode = 'over';
        if (k.best('climb.best', S.score)) k.stat('best', S.score);
        if (won) k.unlock('topshelf');
        k.overlay(won ? 'Library reset' : 'Out of lives', won ? 'Top shelf' : 'Tape jam',
            won ? `All three floors reset with ${S.lives} ${S.lives === 1 ? 'life' : 'lives'} left. ${S.score} points.${k.cheatNote()}`
                : `Stopped on floor ${S.floor + 1} (${FLOORS[S.floor].name}) with ${S.score} points.${k.cheatNote()}`, 'Climb again');
    }

    function drawTray(i) {
        const t = TRAYS[i];
        for (let x = t.x0; x < t.x1; x += 2) {
            const y = trayY(i, x);
            px(x, y, 2, 1, C.text3);
            px(x, y + 4, 2, 1, C.line);
            if (x % 10 === 0) px(x, y + 1, 1, 3, C.line);
        }
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        TRAYS.forEach((_, i) => drawTray(i));
        ladders().forEach(([lx, lo]) => {
            const top = trayY(lo + 1, lx) + 1, bot = trayY(lo, lx);
            px(lx - 4, top, 1, bot - top, C.text2); px(lx + 3, top, 1, bot - top, C.text2);
            for (let y = top + 3; y < bot; y += 4) px(lx - 3, y, 6, 1, C.text3);
        });
        // Robot on its own shelf, and the reset switch on the ledge
        px(236, 32, 84, 1, C.text3);
        px(ROBOT_X - 8, 14, 22, 18, C.surface2);
        px(ROBOT_X - 4, 18, 4, 3, C.bad); px(ROBOT_X + 4, 18, 4, 3, C.bad);
        for (let i = 0; i < 4; i++) px(ROBOT_X - 6 + i * 5, 26, 3, 4, C.text3);
        px(ROBOT_X - 14 - (S.arm > 0 ? 4 : 0), 24, 8, 2, C.text2);
        px(92, 18, 8, 10, C.surface2); px(94, 20, 4, 3, C.gold);
        k.text('reset', 96, 12, C.gold, 'center');
        // PDU the sparks come from
        if (S.floor >= 1) { px(314, 152, 6, 10, C.surface2); px(316, 154, 2, 2, C.bad); }

        S.tapes.forEach(tp => {
            const y = tp.y - 5, f = Math.floor((tp.roll || 0) * 10) % 2;
            px(tp.x - 3, y, 7, 5, C.surface2);
            px(tp.x - 3 + (f ? 1 : 3), y + 1, 3, 2, C.gold);
        });
        S.sparks.forEach(s => {
            const f = Math.floor(S.t * 14) % 2;
            px(s.x - 2, s.y - 5, 4, 4, f ? C.bad : C.gold);
            px(s.x - (f ? 3 : 1), s.y - 6 + (f ? 0 : 4), 1, 1, C.gold);
        });

        // The tech
        const p = S.p;
        if (!S.dead || Math.floor(S.dead * 10) % 2) {
            const x = Math.round(p.x) - 3, y = Math.round(p.y) - 11, leg = Math.floor(p.step * 8) % 2;
            px(x + 2, y, 4, 3, C.text);
            px(x + 1, y + 3, 6, 4, C.text);
            px(x + (p.face > 0 ? 5 : 1), y + 4, 1, 1, C.gold);
            if (p.ladder) { px(x + 1, y + 7, 2, 4 - leg, C.text2); px(x + 5, y + 7, 2, 3 + leg, C.text2); }
            else { px(x + 1 + (leg && !p.air ? 1 : 0), y + 7, 2, 4, C.text2); px(x + 5 - (leg && !p.air ? 1 : 0), y + 7, 2, 4, C.text2); }
        }

        k.text(`${S.score}`, 6, 8, C.text2);
        k.text(`bonus ${Math.round(S.bonus / 10) * 10}`, 6, 20, S.bonus < 800 ? C.bad : C.text3);
        for (let i = 0; i < S.lives; i++) px(170 + i * 7, 6, 4, 4, C.text3);
        if (S.banner > 0 && S.mode === 'run') k.text(`Floor ${S.floor + 1}: ${FLOORS[S.floor].name}`, W / 2, 150, C.gold, 'center', 16);
        if (k.cheat) k.text('slow tapes', 6, 32, C.gold);
    }

    const held = k.controls({
        ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
        ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ' ': 'jump', z: 'jump', p: 'pause', P: 'pause', Escape: 'pause',
    }, ['left', 'right', '|', 'up', 'down', 'jump']);
    k.onPress = n => {
        if (n === 'pause') return S.mode === 'paused' ? k.onGo() : pause();
        const p = S.p;
        if (n === 'jump' && S.mode === 'run' && !S.dead && !p.air && !p.ladder) {
            p.air = true; p.vy = -120; p.jdir = (held.right ? 1 : 0) - (held.left ? 1 : 0); k.sfx.move?.();
        }
    };

    k.loop(dt => {
        if (S.mode === 'run') { update(dt, held); k.stat('score', S.score); k.stat('lives', S.lives); }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The robot waits.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Slow tapes', () => k.say('Cheat on: tapes roll at half speed'));

    k.difficulty('climb', () => { reset(); k.stat('best', k.bestOf('climb.best')); k.stat('lives', S.lives); });
    reset();
    k.stat('best', k.bestOf('climb.best'));
    k.stat('lives', S.lives);
}
