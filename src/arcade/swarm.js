// Swarm: a botnet flies in, curls into formation, then peels off in dives. Shoot
// it down. Gold command nodes take two hits and lead dives with an escort; shoot
// one mid-dive and it drops a patch that gives you a twin shot for a while.
import { setup, W, H } from './kit.js';

const COLS = 8, ROWS = 4, SX = 24, SY = 14, PY = 166;
// Per difficulty: lives, seconds between dives, chance a diver shoots, enemy bullet speed.
const TUNE = {
    easy: { lives: 5, dive: 3.4, shoot: 0.35, bullet: 90 },
    normal: { lives: 3, dive: 2.5, shoot: 0.55, bullet: 110 },
    hard: { lives: 2, dive: 1.8, shoot: 0.75, bullet: 130 },
};
// 9x7 sprites, two frames each: command node, drone, scout, and your ship.
const SPRITES = {
    node: [['x..xxx..x', '.xxxxxxx.', 'xx.xxx.xx', 'xxxxxxxxx', '.x.x.x.x.', 'x.......x', '.........'],
        ['...xxx...', 'xxxxxxxxx', 'xx.xxx.xx', 'xxxxxxxxx', '.x.x.x.x.', '.x.....x.', '.........']],
    drone: [['..x...x..', '...xxx...', '..xx.xx..', '.xxxxxxx.', 'x.xxxxx.x', 'x.x...x.x', '...x.x...'],
        ['..x...x..', 'x..xxx..x', 'x.xx.xx.x', '.xxxxxxx.', '..xxxxx..', '..x...x..', '.x.....x.']],
    scout: [['.........', '...x.x...', '..xxxxx..', '.xx.x.xx.', '..xxxxx..', '.x..x..x.', '.........'],
        ['.........', '...x.x...', '..xxxxx..', 'xxx.x.xxx', '..xxxxx..', '..x.x.x..', '.........']],
    ship: [['....x....', '....x....', '...xxx...', '.x.xxx.x.', '.xxx.xxx.', 'xxxxxxxxx', 'x.x...x.x']],
};
const bez = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;
    const T = () => k.tune(TUNE);
    const stars = Array.from({ length: 36 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 8 + Math.random() * 20 }));

    function reset() {
        S = { mode: 'ready', wave: 0, lives: T().lives, score: 0, t: 0, x: W / 2, shots: [], bullets: [], drops: [], booms: [], twin: 0, dead: 0, safe: 0 };
        wave();
    }
    function wave() {
        S.wave++; S.diveT = 4; S.banner = 1.6; S.bullets = []; S.drops = [];
        const side = [[-12, 40, 150, 170, 30, 30], [W + 12, 40, 170, 170, 290, 30], [120, -12, 30, 140, 300, 120], [200, -12, 290, 140, 20, 120]];
        S.foes = [];
        // Four groups of eight, each on its own entry curve; wave 3+ mixes the order.
        for (let g = 0; g < 4; g++) for (let i = 0; i < 8; i++) {
            const n = g * 8 + i, r = n >> 3, c = n & 7;
            const row = S.wave >= 3 ? [1, 0, 3, 2][r] : r;
            S.foes.push({
                r: row, c, kind: row === 0 ? 'node' : row < 3 ? 'drone' : 'scout', hp: row === 0 ? 2 : 1,
                state: 'enter', t: -(g * 1.3 + i * 0.12), dur: 1.9, path: side[g], x: -20, y: -20,
            });
        }
        k.stat('wave', S.wave);
    }
    const slot = f => {
        const spread = 1 + Math.sin(S.t * 1.6) * 0.06;
        return [W / 2 + (f.c - 3.5) * SX * spread, 18 + f.r * SY * spread];
    };
    const value = f => (f.kind === 'node' ? 150 : f.kind === 'drone' ? 80 : 50) * (f.state === 'dive' ? 2 : 1);

    function fire() {
        const max = k.cheat ? 6 : 2;
        if (S.dead || S.shots.length >= max * (S.twin > 0 ? 2 : 1)) return;
        (S.twin > 0 ? [-4, 4] : [0]).forEach(o => S.shots.push({ x: S.x + o, y: PY - 6 }));
        k.sfx.move?.();
    }

    function startDive() {
        const ready = S.foes.filter(f => f.state === 'slot');
        if (!ready.length) return;
        const lead = ready[Math.random() * ready.length | 0];
        const group = [lead];
        // A command node brings up to two escorts from the row below.
        if (lead.kind === 'node') group.push(...ready.filter(f => f.r === 1 && Math.abs(f.c - lead.c) <= 1).slice(0, 2));
        group.forEach((f, i) => {
            const [sx, sy] = [f.x, f.y], side = f.c < 4 ? -1 : 1, tx = Math.max(20, Math.min(W - 20, S.x + (i - 1) * 14));
            f.state = 'dive'; f.t = -i * 0.15; f.dur = 2.4 - Math.min(0.8, S.wave * 0.08);
            f.path = [sx, sy, sx + side * 60, sy - 40, tx - side * 40, 150, tx + side * 30, H + 14];
            f.shots = Math.random() < T().shoot ? (S.wave > 3 ? 2 : 1) : 0;
        });
        k.sfx.select?.();
    }

    function hit() {
        if (S.dead || S.safe > 0) return;
        S.dead = 1.6; S.lives--; S.twin = 0;
        S.booms.push({ x: S.x, y: PY, t: 0, big: true });
        k.sfx.fail?.();
        k.say(S.lives ? `Hit. ${S.lives} left` : 'Ship lost');
    }

    function update(dt, held) {
        S.t += dt;
        if (S.banner > 0) S.banner -= dt;
        if (S.twin > 0) S.twin -= dt;
        if (S.safe > 0) S.safe -= dt;
        if (S.dead) {
            S.dead -= dt;
            if (S.dead <= 0) { S.dead = 0; if (S.lives <= 0) return over(); S.safe = 1.6; S.x = W / 2; }
        } else {
            const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
            S.x = Math.max(8, Math.min(W - 8, S.x + dir * 140 * dt));
            if (held.fire) { S.cool = (S.cool || 0) - dt; if (S.cool <= 0) { fire(); S.cool = 0.18; } }
        }

        S.foes.forEach(f => {
            const [sx, sy] = slot(f);
            if (f.state === 'slot') { f.x = sx; f.y = sy; return; }
            f.t += dt / f.dur;
            if (f.t < 0) return;
            const t = Math.min(1, f.t), p = f.path;
            if (f.state === 'enter') {
                f.x = bez(p[0], p[2], p[4], sx, t); f.y = bez(p[1], p[3], p[5], sy, t);
                if (t >= 1) f.state = 'slot';
            } else if (f.state === 'dive') {
                f.x = bez(p[0], p[2], p[4], p[6], t); f.y = bez(p[1], p[3], p[5], p[7], t);
                if (f.shots && t > 0.35 && Math.random() < dt * 2.5) {
                    f.shots--;
                    const a = Math.atan2(PY - f.y, S.x - f.x);
                    S.bullets.push({ x: f.x, y: f.y + 4, vx: Math.cos(a) * T().bullet * 0.6, vy: Math.max(60, Math.sin(a) * T().bullet) });
                }
                if (t >= 1) { f.state = 'return'; f.t = 0; f.dur = 1.2; f.path = [sx, -12, sx, 10]; }
            } else {
                f.x = sx; f.y = p[1] + (sy - p[1]) * t;
                if (t >= 1) f.state = 'slot';
            }
            if (f.state === 'dive' && !S.dead && Math.abs(f.x - S.x) < 8 && Math.abs(f.y - PY) < 6) { f.hp = 0; boom(f); hit(); }
        });

        S.diveT -= dt;
        if (S.diveT <= 0 && S.foes.every(f => f.state !== 'enter')) { S.diveT = T().dive * (0.6 + Math.random() * 0.8) / (1 + S.wave * 0.08); startDive(); }

        S.shots = S.shots.filter(s => {
            s.y -= 240 * dt;
            const f = S.foes.find(f => f.hp > 0 && f.t >= 0 && Math.abs(s.x - f.x) < 5 && Math.abs(s.y - f.y) < 5);
            if (f) {
                f.hp--;
                if (f.hp <= 0) {
                    S.score += value(f); boom(f);
                    if (f.kind === 'node' && f.state === 'dive') S.drops.push({ x: f.x, y: f.y });
                } else k.sfx.select?.();
                return false;
            }
            return s.y > -4;
        });
        S.foes = S.foes.filter(f => f.hp > 0);
        S.bullets = S.bullets.filter(b => {
            b.x += b.vx * dt; b.y += b.vy * dt;
            if (!S.dead && Math.abs(b.x - S.x) < 5 && b.y > PY - 4 && b.y < PY + 4) { hit(); return false; }
            return b.y < H && b.x > -4 && b.x < W + 4;
        });
        S.drops = S.drops.filter(d => {
            d.y += 50 * dt;
            if (!S.dead && Math.abs(d.x - S.x) < 8 && Math.abs(d.y - PY) < 6) { S.twin = 12; k.sfx.fixed?.(); k.say('Patch applied: twin shot'); return false; }
            return d.y < H;
        });
        S.booms = S.booms.filter(b => (b.t += dt) < 0.4);

        if (!S.foes.length && !S.dead) {
            if (S.wave === 5) k.unlock('swarmed');
            S.score += S.wave * 200;
            k.sfx.trophy?.();
            k.say(`Wave ${S.wave} cleared`);
            wave();
        }
    }
    function boom(f) { S.booms.push({ x: f.x, y: f.y, t: 0 }); k.sfx.fixed?.(); }

    function over() {
        S.mode = 'over';
        if (k.best('swarm.best', S.score)) k.stat('best', S.score);
        k.overlay('Botnet wins', S.wave > 5 ? 'Swarm thinned' : 'Overrun',
            `Reached wave ${S.wave} with ${S.score} points.${k.cheatNote()}`, 'Launch again');
    }

    function sprite(name, x, y, c, frame = 0) {
        const rows = SPRITES[name][frame % SPRITES[name].length];
        rows.forEach((row, j) => { for (let i = 0; i < 9; i++) if (row[i] === 'x') px(x - 4 + i, y - 3 + j, 1, 1, c); });
    }

    function draw(dt) {
        px(0, 0, W, H, C.bg);
        stars.forEach(s => { s.y = (s.y + s.v * dt) % H; px(s.x, s.y, 1, 1, s.v > 20 ? C.text3 : C.line); });
        const fr = Math.floor(S.t * 3) % 2;
        S.foes.forEach(f => {
            if (f.t < 0 && f.state === 'enter') return;
            const c = f.kind === 'node' ? (f.hp > 1 ? C.gold : C.bad) : f.kind === 'drone' ? C.text2 : C.text3;
            sprite(f.kind, f.x, f.y, c, f.state === 'slot' ? fr : 1);
        });
        S.shots.forEach(s => px(s.x, s.y, 1, 4, C.gold));
        S.bullets.forEach(b => px(b.x - 1, b.y, 2, 3, C.bad));
        S.drops.forEach(d => { px(d.x - 3, d.y - 2, 7, 5, C.gold); px(d.x - 1, d.y - 1, 3, 3, C.bg); });
        S.booms.forEach(b => {
            const r = (b.big ? 10 : 6) * b.t / 0.4;
            [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.4], [0, 1.4], [-1.4, 0], [1.4, 0]].forEach(([dx, dy]) => px(b.x + dx * r, b.y + dy * r, 2, 2, b.t < 0.2 ? C.gold : C.text3));
        });
        if (!S.dead && (S.safe <= 0 || Math.floor(S.t * 10) % 2)) sprite('ship', S.x, PY, S.twin > 0 ? C.gold : C.text);
        for (let i = 0; i < S.lives - (S.dead ? 0 : 1); i++) sprite('ship', 10 + i * 12, H - 5, C.text3);
        k.text(`${S.score}`, W - 6, 8, C.text2, 'right');
        if (S.twin > 0) k.text(`twin ${Math.ceil(S.twin)}`, W - 6, H - 6, C.gold, 'right');
        if (S.banner > 0 && S.mode === 'run') k.text(`Wave ${S.wave}`, W / 2, 100, C.gold, 'center', 16);
        if (k.cheat) k.text('rapid fire', 6, 8, C.gold);
    }

    const held = k.controls({
        ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
        ' ': 'fire', ArrowUp: 'fire', z: 'fire', p: 'pause', P: 'pause', Escape: 'pause',
    }, ['left', 'right', '|', 'fire']);
    k.onPress = n => {
        if (n === 'pause') return S.mode === 'paused' ? k.onGo() : pause();
        if (n === 'fire' && S.mode === 'run') { fire(); S.cool = 0.18; }
    };

    k.loop(dt => {
        if (S.mode === 'run') { update(dt, held); k.stat('score', S.score); k.stat('lives', S.lives); k.stat('wave', S.wave); }
        draw(S.mode === 'run' ? dt : 0);
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The swarm holds formation.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Rapid fire', () => k.say('Cheat on: rapid fire'));

    k.difficulty('swarm', () => { reset(); k.stat('best', k.bestOf('swarm.best')); k.stat('lives', S.lives); });
    reset();
    k.stat('best', k.bestOf('swarm.best'));
    k.stat('lives', S.lives);
}
