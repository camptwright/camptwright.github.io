// Packet Snake: you are a patch cable. Eat packets, grow, don't hit the walls or
// yourself. 32x18 grid of 10px cells.
import { setup, W, H } from './kit.js';

const CELL = 10, COLS = W / CELL, ROWS = H / CELL;
// Levels: every PER_LEVEL packets the floor plan changes. Walls are [x, y, w, h] in cells.
const PER_LEVEL = 8;
const LEVELS = [
    { name: 'Open floor', walls: [] },
    { name: 'Hot aisle', walls: [[4, 4, 24, 1], [4, 13, 24, 1]] },
    { name: 'Rack rows', walls: [[12, 2, 1, 6], [12, 11, 1, 5], [18, 2, 1, 6], [18, 11, 1, 5], [24, 2, 1, 6], [24, 11, 1, 5]] },
    { name: 'Cross-connect', walls: [[16, 1, 1, 7], [16, 11, 1, 6], [3, 4, 10, 1], [20, 14, 10, 1], [22, 4, 6, 1], [4, 14, 6, 1]] },
];
const cells = lv => new Set(LEVELS[lv].walls.flatMap(([x, y, w, h]) => Array.from({ length: w * h }, (_, i) => `${x + (i % w)},${y + (i / w | 0)}`)));
const SPEED = { easy: [0.16, 0.08, 0.002], normal: [0.13, 0.055, 0.003], hard: [0.1, 0.045, 0.004] };

const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };

export function start() {
    const k = setup();
    const { C, px } = k;
    let S;

    function reset() {
        const y = ROWS / 2 | 0;
        S = { mode: 'ready', score: 0, level: 0, food: null, dead: 0 };
        enter(0);
    }
    function enter(level) {
        const y = ROWS / 2 | 0;
        Object.assign(S, { level, walls: cells(level), snake: [{ x: 8, y }, { x: 7, y }, { x: 6, y }], dir: [1, 0], queue: [], acc: 0 });
        place();
        k.stat('level', level + 1);
    }
    function place() {
        let f;
        do f = { x: Math.random() * COLS | 0, y: Math.random() * ROWS | 0 };
        while (S.snake.some(s => s.x === f.x && s.y === f.y) || S.walls.has(`${f.x},${f.y}`));
        S.food = f;
    }
    const interval = () => { const [base, min, step] = k.tune(SPEED); return Math.max(min, base - S.score * step); };

    function turn(d) {
        if (S.mode !== 'run') return;
        const prev = S.queue.length ? S.queue[S.queue.length - 1] : S.dir;
        if (d[0] === -prev[0] && d[1] === -prev[1]) return;
        if (d[0] === prev[0] && d[1] === prev[1]) return;
        if (S.queue.length < 2) S.queue.push(d);
    }

    function step() {
        if (S.queue.length) S.dir = S.queue.shift();
        const head = S.snake[0];
        let x = head.x + S.dir[0], y = head.y + S.dir[1];
        if (k.cheat) { x = (x + COLS) % COLS; y = (y + ROWS) % ROWS; }
        const ate = S.food.x === x && S.food.y === y;
        const body = ate ? S.snake : S.snake.slice(0, -1);
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS || S.walls.has(`${x},${y}`) || body.some(s => s.x === x && s.y === y)) return over();
        S.snake.unshift({ x, y });
        if (ate) {
            S.score++;
            k.sfx.fixed?.();
            if (S.score === 25) k.unlock('cable');
            const next = Math.min(LEVELS.length - 1, S.score / PER_LEVEL | 0);
            if (next !== S.level) { enter(next); k.say(`Level ${next + 1}: ${LEVELS[next].name}`); S.banner = 1.4; }
            else place();
        } else S.snake.pop();
    }

    function over() {
        S.mode = 'over';
        k.sfx.fail?.();
        const isBest = k.best('snake.best', S.score);
        if (isBest) k.stat('best', S.score);
        k.say(`Unplugged. ${S.score} packets.`);
        k.overlay('Link down', S.score >= 25 ? 'Cable management' : S.score >= 10 ? 'Good throughput' : 'Unplugged',
            `${S.score} packets delivered, reached level ${S.level + 1} (${LEVELS[S.level].name}).${isBest ? ' New best.' : ''}${k.cheatNote()}`, 'Plug back in');
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) px(x * CELL + 4, y * CELL + 4, 1, 1, C.surface2);
        if (k.cheat) { px(0, 0, W, 1, C.gold); px(0, H - 1, W, 1, C.gold); }
        else { px(0, 0, W, 1, C.line); px(0, H - 1, W, 1, C.line); px(0, 0, 1, H, C.line); px(W - 1, 0, 1, H, C.line); }

        for (const c of S.walls) { const [x, y] = c.split(',').map(Number); px(x * CELL, y * CELL, CELL, CELL, C.surface2); px(x * CELL + 1, y * CELL + 1, CELL - 2, 1, C.line); }

        const blink = Math.floor(performance.now() / 300) % 2 === 0;
        px(S.food.x * CELL + 2, S.food.y * CELL + 2, 6, 6, C.gold);
        if (blink) px(S.food.x * CELL + 4, S.food.y * CELL + 4, 2, 2, C.bg);

        S.snake.forEach((s, i) => {
            const c = i === 0 ? C.text : C.text2;
            px(s.x * CELL + 1, s.y * CELL + 1, 8, 8, c);
            const n = S.snake[i + 1];
            if (n && Math.abs(n.x - s.x) + Math.abs(n.y - s.y) === 1) {
                // Bridge to the next segment, so it reads as one cable.
                px(Math.min(s.x, n.x) * CELL + (n.x !== s.x ? 9 : 3), Math.min(s.y, n.y) * CELL + (n.y !== s.y ? 9 : 3), n.x !== s.x ? 2 : 4, n.y !== s.y ? 2 : 4, C.text2);
            }
        });
        // The connector on the head
        const h = S.snake[0];
        px(h.x * CELL + 3, h.y * CELL + 3, 4, 4, C.gold);
        if (S.banner > 0) k.text(`Level ${S.level + 1}: ${LEVELS[S.level].name}`, W / 2, 14, C.gold, 'center', 16);
    }

    k.loop(dt => {
        if (S.mode === 'run') {
            S.acc += dt;
            if (S.banner > 0) S.banner -= dt;
            while (S.acc >= interval() && S.mode === 'run') { S.acc -= interval(); step(); }
            k.stat('score', S.score);
            k.stat('speed', `${Math.round(1 / interval())}/s`);
        }
        draw();
    });

    k.onGo = () => {
        if (S.mode === 'paused') { S.mode = 'run'; k.hide(); return; }
        reset(); S.mode = 'run'; k.hide(); k.sfx.select?.();
    };
    function pause() { if (S.mode === 'run') { S.mode = 'paused'; k.overlay('Paused', 'Paused', 'The cable waits.', 'Resume'); } }
    k.onHide = pause;
    k.onCheat('Walls wrap around', () => k.say('Cheat on: walls wrap around'));

    document.addEventListener('keydown', e => {
        if (!k.mine(e)) return;
        const d = DIRS[e.key] || DIRS[e.key.toLowerCase()];
        if (d && S.mode === 'run') { e.preventDefault(); turn(d); }
        else if (e.key === 'p' || e.key === 'Escape') S.mode === 'paused' ? k.onGo() : pause();
    });

    // Swipe on touch screens
    let sx = 0, sy = 0;
    k.cv.style.touchAction = 'none';
    k.cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
    k.cv.addEventListener('pointerup', e => {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
        turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
    });

    k.difficulty('snake', () => { reset(); k.stat('best', k.bestOf('snake.best')); });
    reset();
    k.stat('best', k.bestOf('snake.best'));
}
