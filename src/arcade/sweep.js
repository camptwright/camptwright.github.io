// Bug Sweep: find the clean lines in a 16x10 codebase without running into a bug.
// Numbers count the bugs next to a line; breakpoints mark the ones you suspect.
// Built from real buttons, so it works with a keyboard and a screen reader.
import { setup } from './kit.js';

const COLS = 16, ROWS = 10;
const BUG_COUNT = { easy: 14, normal: 22, hard: 32 };

export function start() {
    const k = setup();
    const board = document.querySelector('[data-g="board"]');
    const flagBtn = document.querySelector('[data-g="flagmode"]');
    let S, cells = [], timer = 0;
    const BUGS = () => k.tune(BUG_COUNT);

    const idx = (x, y) => y * COLS + x;
    const around = i => {
        const x = i % COLS, y = i / COLS | 0, out = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if ((dx || dy) && nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS) out.push(idx(nx, ny));
        }
        return out;
    };

    function build() {
        board.innerHTML = '';
        cells = [];
        for (let y = 0; y < ROWS; y++) {
            const row = document.createElement('div');
            row.setAttribute('role', 'row');
            for (let x = 0; x < COLS; x++) {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'cell';
                b.setAttribute('role', 'gridcell');
                b.tabIndex = -1;
                const i = idx(x, y);
                b.addEventListener('click', () => { focusCell(i); S.flagMode ? flag(i) : reveal(i); });
                b.addEventListener('contextmenu', e => { e.preventDefault(); focusCell(i); flag(i); });
                let press;
                b.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') press = setTimeout(() => { press = 'done'; flag(i); }, 420); });
                b.addEventListener('pointerup', () => { if (press !== 'done') clearTimeout(press); });
                b.addEventListener('click', e => { if (press === 'done') { e.stopImmediatePropagation(); press = null; } }, true);
                row.appendChild(b);
                cells.push(b);
            }
            board.appendChild(row);
        }
    }

    function reset() {
        S = { mode: 'ready', bug: new Array(COLS * ROWS).fill(false), open: new Array(COLS * ROWS).fill(false), flag: new Array(COLS * ROWS).fill(false), seeded: false, t: 0, cursor: S?.cursor ?? idx(7, 4), flagMode: S?.flagMode ?? false };
        cells.forEach((_, i) => paint(i));
        hud();
    }

    function seed(safe) {
        const keep = new Set([safe, ...around(safe)]);
        let n = 0;
        while (n < BUGS()) {
            const i = Math.random() * COLS * ROWS | 0;
            if (!S.bug[i] && !keep.has(i)) { S.bug[i] = true; n++; }
        }
        S.seeded = true;
    }
    const count = i => around(i).filter(j => S.bug[j]).length;

    function paint(i) {
        const b = cells[i], x = i % COLS + 1, y = (i / COLS | 0) + 1;
        b.className = 'cell';
        b.textContent = '';
        let label;
        if (S.open[i]) {
            b.classList.add('open');
            if (S.bug[i]) { b.classList.add('bug'); b.textContent = 'x'; label = 'bug'; }
            else { const n = count(i); if (n) { b.textContent = n; b.dataset.n = n; } label = n ? `${n} bugs nearby` : 'clean'; }
        } else if (S.flag[i]) { b.classList.add('flag'); b.textContent = '●'; label = 'breakpoint'; }
        else if (S.mode === 'over' && S.bug[i]) { b.classList.add('bug', 'open'); b.textContent = 'x'; label = 'bug'; }
        else label = 'unchecked';
        b.setAttribute('aria-label', `Line ${y}, column ${x}: ${label}`);
        b.tabIndex = i === S.cursor ? 0 : -1;
    }

    function focusCell(i) {
        const prev = S.cursor;
        S.cursor = i;
        cells[prev].tabIndex = -1;
        cells[i].tabIndex = 0;
        cells[i].focus();
    }

    function startRun() { if (S.mode === 'ready') { S.mode = 'run'; k.hide(); focusCell(S.cursor); } }

    function reveal(i) {
        if (S.mode === 'ready') startRun();
        if (S.mode !== 'run' || S.flag[i]) return;
        if (!S.seeded) seed(i);
        if (S.open[i]) return chord(i);
        if (S.bug[i]) { S.open[i] = true; return over(false, i); }
        const stack = [i];
        while (stack.length) {
            const j = stack.pop();
            if (S.open[j] || S.flag[j]) continue;
            S.open[j] = true;
            paint(j);
            if (count(j) === 0) stack.push(...around(j));
        }
        k.sfx.move?.();
        k.say(cells[i].getAttribute('aria-label'));
        hud();
        if (S.open.every((o, j) => o || S.bug[j])) over(true);
    }
    // Clicking an open number with all its breakpoints placed opens the rest around it.
    function chord(i) {
        const n = count(i), near = around(i);
        if (!n || near.filter(j => S.flag[j]).length !== n) return;
        near.forEach(j => { if (!S.open[j] && !S.flag[j] && S.mode === 'run') reveal(j); });
    }

    function flag(i) {
        if (S.mode === 'ready') startRun();
        if (S.mode !== 'run' || S.open[i]) return;
        S.flag[i] = !S.flag[i];
        paint(i);
        k.sfx.select?.();
        k.say(cells[i].getAttribute('aria-label'));
        hud();
    }

    function hud() {
        k.stat('left', BUGS() - S.flag.filter(Boolean).length);
        k.stat('time', `${Math.floor(S.t)}s`);
    }

    function over(won, hit) {
        S.mode = 'over';
        cells.forEach((_, i) => paint(i));
        if (hit != null) cells[hit].classList.add('hit');
        const t = Math.floor(S.t);
        if (won) {
            k.sfx.trophy?.();
            k.unlock('zerobugs');
            if (k.best('sweep.best', t, true)) k.stat('best', `${t}s`);
        } else k.sfx.fail?.();
        k.say(won ? `Board clear in ${t} seconds` : 'Hit a bug');
        k.overlay(won ? 'Ship it' : 'Segfault', won ? 'Zero known bugs' : 'Found one the hard way',
            won ? `Every clean line checked in ${t} s.${k.cheatNote()}` : `That line was a bug. ${S.open.filter(Boolean).length - 1} lines checked first.${k.cheatNote()}`,
            'New codebase');
    }

    board.addEventListener('keydown', e => {
        const i = S.cursor, x = i % COLS, y = i / COLS | 0;
        const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (move) {
            e.preventDefault();
            const nx = Math.min(COLS - 1, Math.max(0, x + move[0])), ny = Math.min(ROWS - 1, Math.max(0, y + move[1]));
            focusCell(idx(nx, ny));
        } else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); flag(i); }
        else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); S.flagMode ? flag(i) : reveal(i); }
    });

    flagBtn.addEventListener('click', () => {
        S.flagMode = !S.flagMode;
        flagBtn.setAttribute('aria-pressed', String(S.flagMode));
    });

    k.loop(dt => {
        if (S.mode === 'run' && !document.hidden) {
            S.t += dt;
            if ((timer += dt) > 0.25) { timer = 0; hud(); }
        }
    });

    k.onGo = () => { reset(); S.mode = 'run'; k.hide(); focusCell(S.cursor); k.sfx.select?.(); };
    k.onCheat('Debugger attached', () => {
        if (!S.seeded) seed(S.cursor);
        S.bug.map((b, i) => (b && !S.flag[i] ? i : -1)).filter(i => i >= 0).sort(() => Math.random() - 0.5).slice(0, 3)
            .forEach(i => { S.flag[i] = true; paint(i); });
        if (S.mode === 'ready') startRun();
        hud();
    });

    const showBest = () => { const b = k.bestOf('sweep.best', null); k.stat('best', b == null ? '–' : `${b}s`); };
    build();
    k.difficulty('sweep', () => { reset(); showBest(); });
    reset();
    showBest();
}
