// Load Balancer: requests arrive from the internet and pass the router. Point the
// router at one of three servers; each request adds load, load drains over time,
// and a server pushed past 100% falls over for a few seconds. Sticky requests are
// numbered and must reach that server. Dropped requests spend the error budget.
import { setup, W, H } from './kit.js';

const LANES = [70, 160, 250], ROUTER_Y = 78, SERVER_Y = 136, SRC_Y = 12;
const PER_LEVEL = 25;
// Per difficulty: arrival rate, load drained per second, drops allowed.
const TUNE = { easy: { rate: 0.8, drain: 22, budget: 8 }, normal: { rate: 1, drain: 18, budget: 5 }, hard: { rate: 1.25, drain: 15, budget: 3 } };
// Each level mixes in more heavy and sticky requests.
const LEVELS = [
    { name: 'Quiet night', heavy: 0, sticky: 0 },
    { name: 'Morning traffic', heavy: 0.15, sticky: 0.1 },
    { name: 'Launch day', heavy: 0.25, sticky: 0.2 },
    { name: 'Front page', heavy: 0.35, sticky: 0.3 },
];

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);

    function reset() {
        S = { mode: 'ready', t: 0, aim: 1, reqs: [], acc: 0.6, served: 0, drops: 0, level: 0, banner: 0,
            servers: LANES.map(() => ({ load: 0, down: 0, flash: 0 })) };
        k.stat('level', 1);
    }
    const lv = () => LEVELS[S.level];
    const rate = () => (1.1 + S.t * 0.025) * T().rate;
    const drain = () => T().drain * (k.cheat ? 2 : 1);

    function spawn() {
        const heavy = Math.random() < lv().heavy;
        const sticky = Math.random() < lv().sticky ? (Math.random() * 3 | 0) : null;
        S.reqs.push({ x: 160, y: SRC_Y, lane: null, heavy, sticky, v: 52 + S.t * 0.4 });
    }

    function drop(why) {
        S.drops++;
        k.sfx.fail?.();
        k.say(why);
        if (S.drops >= T().budget) over();
    }

    function update(dt) {
        S.t += dt;
        S.acc -= dt * rate();
        if (S.acc <= 0) { spawn(); S.acc += 1; }

        S.servers.forEach(s => {
            s.load = Math.max(0, s.load - drain() * dt);
            s.flash -= dt;
            if (s.down > 0 && (s.down -= dt) <= 0) { s.down = 0; s.load = 30; k.say('Server back up'); }
        });

        for (const r of S.reqs) {
            if (r.lane == null) {
                r.y += r.v * dt;
                if (r.y >= ROUTER_Y) { r.y = ROUTER_Y; r.lane = S.aim; k.sfx.move?.(); }
            } else {
                // From the router, head for the server on a straight line.
                const tx = LANES[r.lane], ty = SERVER_Y, dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy);
                const step = r.v * 1.3 * dt;
                if (d <= step) { r.done = true; arrive(r); } else { r.x += dx / d * step; r.y += dy / d * step; }
            }
        }
        S.reqs = S.reqs.filter(r => !r.done);
        if (S.mode !== 'run') return;
        const next = Math.min(LEVELS.length - 1, S.served / PER_LEVEL | 0);
        if (next !== S.level) { S.level = next; S.banner = 1.6; k.stat('level', next + 1); k.sfx.trophy?.(); k.say(`Level ${next + 1}: ${lv().name}`); }
        if (S.banner > 0) S.banner -= dt;
    }

    function arrive(r) {
        const s = S.servers[r.lane];
        if (r.sticky != null && r.sticky !== r.lane) return drop(`Session lost: that request belonged to server ${r.sticky + 1}`);
        if (s.down) return drop(`Server ${r.lane + 1} is down`);
        s.load += r.heavy ? 34 : 18;
        s.flash = 0.15;
        if (s.load > 100) { s.down = 3; s.load = 100; k.sfx.fail?.(); drop(`Server ${r.lane + 1} fell over`); return; }
        S.served++;
        if (S.served % 10 === 0) k.sfx.fixed?.();
    }

    function over() {
        if (S.mode === 'over') return;
        S.mode = 'over';
        const isBest = k.best('balance.best', S.served);
        if (isBest) k.stat('best', S.served);
        k.overlay('Error budget spent', S.served >= 100 ? 'Five nines, nearly' : S.served >= 40 ? 'Holding steady' : 'Pager going off',
            `${S.served} requests served, reached level ${S.level + 1} (${lv().name}).${isBest ? ' New best.' : ''}${k.cheatNote()}`, 'Take traffic again');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        // The internet: a cloud of dots at the top
        for (let i = 0; i < 9; i++) px(132 + i * 6, SRC_Y - 6 + (i % 3) * 2, 4, 2, C.surface2);
        k.text('internet', 160, SRC_Y + 6, C.text3, 'center');
        px(159, SRC_Y + 12, 2, ROUTER_Y - SRC_Y - 16, C.surface2);

        // Router and its aim
        px(144, ROUTER_Y - 6, 32, 12, C.surface2);
        px(144, ROUTER_Y - 6, 32, 1, C.line);
        k.text('lb', 160, ROUTER_Y, C.text2, 'center');
        LANES.forEach((x, i) => {
            const aimed = i === S.aim, steps = 14;
            for (let s = 1; s < steps; s += 2) {
                const f = s / steps;
                px(160 + (x - 160) * f, ROUTER_Y + 6 + (SERVER_Y - ROUTER_Y - 8) * f, 2, 2, aimed ? C.gold : C.surface2);
            }
        });

        // Servers with load bars
        S.servers.forEach((s, i) => {
            const x = LANES[i] - 26, y = SERVER_Y;
            px(x, y, 52, 34, s.down ? C.surface : C.surface2);
            px(x, y, 52, 1, s.flash > 0 ? C.text : C.line);
            k.text(`srv ${i + 1}`, x + 6, y + 8, s.down ? C.text3 : C.text, 'left');
            if (s.down) k.text('down', x + 46, y + 8, C.bad, 'right');
            const w = Math.round(44 * Math.min(1, s.load / 100));
            px(x + 4, y + 20, 44, 6, C.bg);
            px(x + 4, y + 20, w, 6, s.load > 80 ? C.bad : s.load > 55 ? C.gold : C.text2);
        });

        // Requests
        for (const r of S.reqs) {
            const size = r.heavy ? 6 : 4;
            px(r.x - size / 2, r.y - size / 2, size, size, r.sticky != null ? C.gold : C.text);
            if (r.sticky != null) k.text(String(r.sticky + 1), r.x + 6, r.y, C.gold, 'left');
        }

        // Error budget pips
        for (let i = 0; i < T().budget; i++) px(6 + i * 7, H - 6, 5, 3, i < S.drops ? C.bad : C.text3);
        if (S.banner > 0) k.text(`Level ${S.level + 1}: ${lv().name}`, W / 2, 44, C.gold, 'center', 16);
    }

    k.loop(dt => {
        if (S.mode === 'run') { update(dt); k.stat('served', S.served); k.stat('drops', `${S.drops}/${T().budget}`); }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'Traffic held at the edge.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Autoscaling', () => k.say('Cheat on: servers shed load twice as fast'));

    const aim = i => { if (S.mode === 'run') S.aim = Math.max(0, Math.min(2, i)); };
    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const lane = { 1: 0, 2: 1, 3: 2, a: 0, s: 1, d: 2, ArrowDown: 1 }[e.key];
        if (lane != null && S.mode === 'run') { e.preventDefault(); aim(lane); }
        else if (e.key === 'ArrowLeft' && S.mode === 'run') { e.preventDefault(); aim(S.aim - 1); }
        else if (e.key === 'ArrowRight' && S.mode === 'run') { e.preventDefault(); aim(S.aim + 1); }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });
    k.cv.style.touchAction = 'none';
    k.cv.addEventListener('pointerdown', e => {
        const r = k.cv.getBoundingClientRect();
        aim(Math.floor((e.clientX - r.left) / r.width * 3));
    });

    k.difficulty('balance', () => { reset(); k.stat('best', k.bestOf('balance.best')); k.stat('drops', `0/${T().budget}`); });
    reset();
    k.stat('best', k.bestOf('balance.best'));
    k.stat('drops', `0/${T().budget}`);
}
