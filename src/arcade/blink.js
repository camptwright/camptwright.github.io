// Blinkenlights: the switch blinks its port lights in a sequence; repeat it.
// Each round adds one more blink, and every five rounds the playback speeds up.
import { setup, W, H } from './kit.js';

const NOTES = [262, 330, 392, 523, 659, 784];
// Per difficulty: how many ports, and how long each blink stays lit.
const TUNE = { easy: { ports: 4, on: 0.55 }, normal: { ports: 4, on: 0.42 }, hard: { ports: 6, on: 0.32 } };
const LEVELS = ['Idle link', 'Light traffic', 'Busy port', 'Broadcast storm'];

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);
    const ports = () => T().ports;
    const level = () => Math.min(LEVELS.length - 1, (S.seq.length - 1) / 5 | 0);
    const onTime = () => T().on * Math.pow(0.85, level());
    const portX = i => { const n = ports(), w = 34, gap = 12, x0 = (W - (n * w + (n - 1) * gap)) / 2; return x0 + i * (w + gap); };

    function reset() {
        S = { mode: 'ready', seq: [], pos: 0, phase: 'idle', timer: 0, lit: -1, litT: 0, shown: 0, banner: 0 };
        hud();
    }
    function hud() {
        k.stat('round', S.seq.length);
        k.stat('level', S.seq.length ? level() + 1 : 1);
    }
    function addStep() {
        S.seq.push(Math.random() * ports() | 0);
        S.phase = 'show'; S.shown = 0; S.pos = 0; S.timer = 0.6;
        if (S.seq.length > 1 && (S.seq.length - 1) % 5 === 0) { S.banner = 1.6; k.say(`Level ${level() + 1}: ${LEVELS[level()]}`); }
        hud();
    }
    function light(i, t) { S.lit = i; S.litT = t; k.sfx.note?.(NOTES[i]); }

    function press(i) {
        if (S.mode !== 'run' || S.phase !== 'input' || i >= ports()) return;
        light(i, 0.2);
        if (S.seq[S.pos] !== i) return over();
        S.pos++;
        if (S.pos === S.seq.length) {
            S.phase = 'wait'; S.timer = 0.7;
        }
    }

    function update(dt) {
        if (S.litT > 0 && (S.litT -= dt) <= 0) S.lit = -1;
        if (S.banner > 0) S.banner -= dt;
        if (S.phase === 'wait' && (S.timer -= dt) <= 0) addStep();
        if (S.phase === 'show' && (S.timer -= dt) <= 0) {
            if (S.shown < S.seq.length) { light(S.seq[S.shown++], onTime()); S.timer = onTime() + 0.14; }
            else { S.phase = 'input'; k.say('Your turn'); }
        }
    }

    function over() {
        S.mode = 'over';
        S.phase = 'idle';
        k.sfx.fail?.();
        const score = S.seq.length - 1;
        const isBest = k.best('blink.best', score);
        if (isBest) k.stat('best', score);
        k.overlay('Link flapped', score >= 12 ? 'Packet perfect' : score >= 6 ? 'Good memory' : 'Port mismatch',
            `You repeated ${score} blinks in a row before missing one.${isBest ? ' New best.' : ''}${k.cheatNote()}`, 'Power cycle');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        // The switch chassis
        px(16, 58, W - 32, 76, C.surface);
        px(16, 58, W - 32, 1, C.line);
        k.text('core-sw-01', 26, 68, C.text3, 'left');
        k.text(S.phase === 'show' ? 'watch' : S.phase === 'input' ? 'repeat' : '', W - 26, 68, S.phase === 'input' ? C.gold : C.text3, 'right');
        const hint = k.cheat && S.phase === 'input' ? S.seq[S.pos] : -1;
        for (let i = 0; i < ports(); i++) {
            const x = portX(i), on = S.lit === i;
            px(x, 84, 34, 26, C.bg);                       // the port
            px(x + 6, 92, 22, 12, C.surface2);              // the jack opening
            px(x + 4, 78, 8, 4, on ? C.gold : i === hint ? C.text3 : C.surface2);   // link light
            px(x + 22, 78, 8, 4, on ? C.ok : C.surface2);   // activity light
            k.text(String(i + 1), x + 17, 120, on ? C.text : C.text3, 'center');
        }
        // Progress through the current sequence
        const n = S.seq.length;
        for (let i = 0; i < n; i++) px(W / 2 - n * 3 + i * 6, 146, 4, 4, S.phase === 'input' && i < S.pos ? C.gold : C.surface2);
        if (S.banner > 0) k.text(`Level ${level() + 1}: ${LEVELS[level()]}`, W / 2, 36, C.gold, 'center', 16);
    }

    k.loop(dt => { if (S.mode === 'run') update(dt); else if (S.litT > 0 && (S.litT -= dt) <= 0) S.lit = -1; draw(); });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.(); addStep();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The lights hold still.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Port labels', () => k.say('Cheat on: the next port glows faintly'));

    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const n = Number(e.key);
        if (n >= 1 && n <= 6 && S.mode === 'run') { e.preventDefault(); press(n - 1); }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    k.cv.style.touchAction = 'manipulation';
    k.cv.addEventListener('pointerdown', e => {
        const r = k.cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
        if (y < 60 || y > 134) return;
        for (let i = 0; i < ports(); i++) if (x >= portX(i) - 4 && x <= portX(i) + 38) return press(i);
    });

    k.difficulty('blink', () => { reset(); k.stat('best', k.bestOf('blink.best')); });
    reset();
    k.stat('best', k.bestOf('blink.best'));
}
