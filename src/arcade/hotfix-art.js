// Hotfix art: sprites are written as text, one character per pixel, and painted once
// into small canvases. Tiles are painted per theme and world. Everything faces right;
// flipped copies are made for the other way.

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function paint(rows, pal) {
    const c = canvas(rows[0].length, rows.length), g = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return c;
}
function flip(src) {
    const c = canvas(src.width, src.height), g = c.getContext('2d');
    g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
    return c;
}
const pair = (rows, pal) => { const r = paint(rows, pal); return [flip(r), r]; };   // [left, right]

// ---- the developer
const HEAD = ['..hhhh..', '.hhhhhh.', '.hsssse.', '..ssss..'];
const SMALL = {
    stand: [...HEAD, '.kkkkk..', 'kkkkkkkk', 's.kkkk.s', '..pppp..', '.pp..pp.', '.oo..oo.'],
    run1: [...HEAD, '.kkkkk..', 'kkkkkkk.', '.kkkkks.', '..pppp..', 'pp...pp.', 'o.....oo'],
    run2: [...HEAD, '.kkkkk..', '.kkkkk..', '..kkks..', '..pppp..', '..ppp...', '..ooo...'],
    jump: ['..hhhh.s', '.hhhhhhk', '.hsssesk', '..ssss.k', '.kkkkkk.', 'skkkkk..', '..kkkk..', '.pppppp.', 'pp....pp', 'o......o'],
    skid: [...HEAD, '..kkkkk.', 'kkkkkkkk', 's.kkkk..', '.pppp...', 'pp..pp..', 'o...oo..'],
    die: ['s.hhhh.s', 'k.hhhh.k', 'kkseeskk', '.kssssk.', '..kkkk..', '..kkkk..', '..kkkk..', '..pppp..', '.pp..pp.', '.oo..oo.'],
};
const TOP = ['..hhhh..', '.hhhhhh.', '.hhhhhhh', '.hsssse.', '.hssssss', '..ssss..', '..kkkk..', '.kkkkkk.', 'kkkkkkkk', 'kkKkkKkk', 'kkkkkkkk', 's.kkkk.s', 's.kkkk.s'];
const BIG = {
    stand: [...TOP, '..pppp..', '.pppppp.', '.pp..pp.', '.pp..pp.', '.oo..ooo'],
    run1: [...TOP, '..pppp..', '.pppppp.', 'pp....pp', 'p......p', 'oo....oo'],
    run2: [...TOP, '..pppp..', '..ppp...', '..ppp...', '..ppp...', '..oooo..'],
    jump: ['..hhhh.s', '.hhhhhhk', '.hhhhhhk', '.hsssesk', '.hssssk.', '..ssssk.', '..kkkkk.', '.kkkkkk.', 'kkkkkk..', 'kkKkk...', 'kkkkkk..', 's.kkkk..', '..kkkk..', '.pppppp.', 'pp....pp', 'p......p', 'o......o', 'o......o'],
    skid: [...TOP.slice(0, 11), '..kkkk.s', 's.kkkk..', '.pppp...', 'pp..pp..', 'p...pp..', 'p....p..', 'oo...oo.'],
};
// Hoodie colours: plain, with the linter, and the root access flashes.
const SUITS = [
    { k: '#3f7cc4', K: '#2a5688', p: '#3a3a48' },
    { k: '#f2f0ea', K: '#e2763a', p: '#e2763a' },
    { k: '#e8b23a', K: '#9a6a14', p: '#6a3a1c' },
    { k: '#5fbf8a', K: '#2a6a48', p: '#20304a' },
    { k: '#e0564a', K: '#7a2a22', p: '#3a2a2a' },
];
const SKIN = { h: '#4a2f1e', s: '#f0c39a', e: '#1a1a22', o: '#4a3222' };

const P = {
    r: '#c84b3c', R: '#8a2c22', W: '#f4f0e8', e: '#16141a', d: '#3a2420', a: '#8a2c22',
    g: '#58b04a', G: '#2f7a2e', y: '#e8b23a', w: '#f4f4f4', n: '#3c4050', k: '#26222c',
    v: '#7a5bb0', s: '#f0c39a', h: '#2a2a32', p: '#2e3a52', o: '#2a1e18', c: '#7a4a24', b: '#5a3418',
    l: '#e2763a', t: '#9aa0aa', f: '#f4a340', F: '#e2572b', x: '#ffe9a8', m: '#8a909c', z: '#c0392b',
};
const ENEMY = {
    bug: [['..a....a..', '...a..a...', '.rrrrrrrr.', 'rrWerrWerr', 'rrrrrrrrrr', '.RRRRRRRR.', '.d.d..d.d.', 'd...dd...d'],
          ['..a....a..', '...a..a...', '.rrrrrrrr.', 'rrWerrWerr', 'rrrrrrrrrr', '.RRRRRRRR.', '.d.d..d.d.', '..d.dd.d..']],
    flat: [['.rrrrrrrr.', 'rWerrrrWer', 'RRRRRRRRRR', 'd.d.dd.d.d']],
    worm: [['.gg.......', 'gWeg......', 'gggg......', '.gg.......', '.Gg.......', '.GGgg.....', '..GGGgg...', '...GGGGgg.', '....GGGGGg', '.....GGGG.', '..y..y..y.', '.y..y..y..'],
           ['.gg.......', 'gWeg......', 'gggg......', '.gg.......', '.Gg.......', '.GGgg.....', '..GGGgg...', '...GGGGgg.', '....GGGGGg', '.....GGGG.', '.y..y..y..', '..y..y..y.']],
    wing: [['.gg.......', 'gWeg..ww..', 'gggg.wwww.', '.gg..wwww.', '.Gg...ww..', '.GGgg.....', '..GGGgg...', '...GGGGgg.', '....GGGGGg', '.....GGGG.', '..y..y..y.', '.y..y..y..'],
           ['.gg...ww..', 'gWeg.wwww.', 'gggg.wwww.', '.gg...w...', '.Gg.......', '.GGgg.....', '..GGGgg...', '...GGGGgg.', '....GGGGGg', '.....GGGG.', '.y..y..y..', '..y..y..y.']],
    coil: [['..gggggg..', '.gGGGGGGg.', 'gGgggggGGg', 'gGgGGGgGGg', 'gGgGgggGGg', 'gGGGGGGGg.', '.gggggggg.', '..yyyyyy..']],
    seg: [['.y..y..y..', '.yy.yy.yy.', 'rrrrrrrrr.', 'rWerrWerrr', 'rrrrrrrrrr', 'yrrrrrrrry', '.rrrrrrrr.', '.RRRRRRRR.', '.d.d..d.d.', 'd.d....d.d'],
          ['..y..y..y.', '.yy.yy.yy.', 'rrrrrrrrr.', 'rWerrWerrr', 'rrrrrrrrrr', 'yrrrrrrrry', '.rrrrrrrr.', '.RRRRRRRR.', '.d.d..d.d.', '..d.dd.d..']],
    packet: [['.nnnnnnnn.', 'nwnnnnnnwn', 'nnwnnnnwnn', 'nnnwnnwnnn', 'nnnnwwnnnn', 'nWennnnnnn', '.nnnnnnnn.']],
    cron: [['..kkkkkk..', '.kwwwwwwk.', 'kwwwkwwwwk', 'kwwwkwwwwk', 'kwwwkkkwwk', 'kwwwwwwwwk', 'kzzzzzzzzk', '.kWkWkWkk.', '..kkkkkk..', '....gg....', '..g.gg.g..', '.gg.gg.gg.', '..g.gg.g..', '....gg....'],
           ['..kkkkkk..', '.kwwwwwwk.', 'kwwwkwwwwk', 'kwwwkwwwwk', 'kwwwkkkwwk', 'kwwwwwwwwk', 'kwwwwwwwwk', '.kkkkkkkk.', '..kkkkkk..', '....gg....', '.g..gg..g.', '.gg.gg.gg.', '..g.gg.g..', '....gg....']],
    bubble: [['..FFFF..', '.FffffF.', 'FfxffxfF', 'FfefFefF', 'FffffffF', 'FFffffFF', '.FFFFFF.', '..F..F..']],
    reviewer: [['...hhhh...', '..hhhhhh..', '..kWkWk...', '..ssssss..', '...ssss...', '..vvvvvv..', '.vvvvvvvv.', 'svvvvvvvvs', '.vvvvvvvz.', '..vvvvv.z.', '..pppppp..', '..pp..pp..', '..pp..pp..', '.ooo..ooo.'],
               ['...hhhh...', '..hhhhhh..', '..kWkWk...', '..ssssss..', '...ssss...', '..vvvvvv.z', '.vvvvvvvsz', 'svvvvvvvv.', '.vvvvvvv..', '..vvvvv...', '..pppppp..', '..pp..pp..', '.pp...pp..', '.oo...ooo.']],
    npc: [['...hhhh...', '..hhhhhh..', '..hsssse..', '...ssss...', '..llllll..', '.llllllll.', 's.llllll.s', '..llllll..', '..pppppp..', '..pp..pp..', '..pp..pp..', '.ooo..ooo.']],
};
const ITEM = {
    coffee: ['.t..t...', '..t..t..', 'wwwwww..', 'wbbbbwww', 'wwwwww.w', 'wwwwwwww', '.wwwww..', '..www...'],
    lint: ['.llllll.', 'lffffffl', 'lfxffxfl', 'lffffffl', '.llllll.', '...gg...', '.g.gg.g.', '..ggg...'],
    root: ['..y..y..', 'yyyyyyyy', '..y..y..', '..y..y..', 'yyyyyyyy', '..y..y..'],
    backup: ['gggggggg', 'gwwwwwgg', 'gwwwwwgg', 'gggggggg', 'gg....gg', 'gg.kk.gg', 'gg.kk.gg', 'gggggggg'],
};

// Per theme: sky, floor [base, dark, light], brick [base, dark], block [base, dark, light],
// pipe [base, light, dark], hard [base, dark, light].
export const THEMES = {
    over: { sky: ['#86b6e0', '#e3a07c', '#1b2340'], floor: ['#b4703e', '#6e3f20', '#e0a46c'], brick: ['#c27a45', '#5e3218'], block: ['#e8b23a', '#7a4b12', '#fff1b8'],
        pipe: ['#2f9e7a', '#86e0b8', '#155c45'], hard: ['#a8643a', '#5e3218', '#d89a68'] },
    under: { sky: ['#07090f', '#0a0a12', '#080610'], floor: ['#3d6b98', '#1d3550', '#7aa4cc'], brick: ['#3d6b98', '#142a40'], block: ['#e8b23a', '#7a4b12', '#fff1b8'],
        pipe: ['#2f9e7a', '#86e0b8', '#155c45'], hard: ['#4a78a4', '#1d3550', '#88b0d8'] },
    sky: { sky: ['#9cc8ef', '#f0b48c', '#2c3c6a'], floor: ['#9aa4b4', '#5a6474', '#d4dae4'], brick: ['#c27a45', '#5e3218'], block: ['#e8b23a', '#7a4b12', '#fff1b8'],
        pipe: ['#2f9e7a', '#86e0b8', '#155c45'], hard: ['#8a94a4', '#4a5464', '#c4cad4'] },
    castle: { sky: ['#0c0b10', '#100a0a', '#0a0a14'], floor: ['#7a7a86', '#3c3c46', '#a8a8b4'], brick: ['#6a6a76', '#34343e'], block: ['#e8b23a', '#7a4b12', '#fff1b8'],
        pipe: ['#2f9e7a', '#86e0b8', '#155c45'], hard: ['#6e6e7a', '#34343e', '#9a9aa6'] },
};

// One 10x10 canvas per tile, painted with plain rects.
function tiles(T, world) {
    const out = {}, mk = (key, fn) => { const c = canvas(10, 10), g = c.getContext('2d'); const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }; fn(r); out[key] = c; };
    const [fb, fd, fl] = T.floor, [bb, bd] = T.brick, [kb, kd, kl] = T.block, [pb, pl, pd] = T.pipe, [hb, hd, hl] = T.hard;
    mk('#', r => { r(0, 0, 10, 10, fb); r(0, 9, 10, 1, fd); r(9, 0, 1, 10, fd); r(2, 4, 3, 1, fd); r(6, 7, 2, 1, fd); });
    mk('#top', r => { r(0, 0, 10, 10, fb); r(0, 0, 10, 2, fl); r(0, 9, 10, 1, fd); r(9, 2, 1, 8, fd); r(3, 5, 3, 1, fd); });
    mk('B', r => { r(0, 0, 10, 10, bb); r(0, 0, 10, 1, bd); r(0, 5, 10, 1, bd); r(2, 1, 1, 4, bd); r(7, 6, 1, 4, bd); r(0, 1, 2, 1, fl === '#7aa4cc' ? '#5a88b4' : '#d8945e'); });
    for (const [key, shine] of [['?0', kl], ['?1', kb]]) mk(key, r => {
        r(0, 0, 10, 10, kd); r(1, 1, 8, 8, kb); r(1, 1, 8, 1, shine);
        r(2, 4, 6, 2, kd); r(4, 3, 2, 4, kd); r(4, 4, 2, 2, kl);   // a commit: a dot on a line
    });
    mk('u', r => { r(0, 0, 10, 10, kd); r(1, 1, 8, 8, '#6a4a2a'); r(1, 1, 1, 1, kd); r(8, 1, 1, 1, kd); r(1, 8, 1, 1, kd); r(8, 8, 1, 1, kd); });
    mk('X', r => { r(0, 0, 10, 10, hb); r(0, 0, 10, 1, hl); r(0, 0, 1, 10, hl); r(0, 9, 10, 1, hd); r(9, 0, 1, 10, hd); r(3, 3, 4, 4, hd); r(4, 4, 2, 2, hb); });
    mk('[', r => { r(0, 0, 10, 10, pd); r(1, 1, 9, 8, pb); r(2, 2, 2, 6, pl); });
    mk(']', r => { r(0, 0, 10, 10, pd); r(0, 1, 9, 8, pb); r(6, 2, 1, 6, pd); });
    mk('{', r => { r(1, 0, 9, 10, pb); r(1, 0, 1, 10, pd); r(3, 0, 2, 10, pl); });
    mk('}', r => { r(0, 0, 9, 10, pb); r(8, 0, 1, 10, pd); r(5, 0, 1, 10, pd); });
    mk('>', r => { r(0, 0, 10, 10, pd); r(1, 0, 8, 10, pb); r(2, 0, 2, 10, pl); });
    mk('-', r => { r(0, 1, 10, 8, pb); r(0, 0, 10, 1, pd); r(0, 9, 10, 1, pd); r(0, 2, 10, 2, pl); });
    mk('T', r => { r(1, 0, 8, 10, '#2a2a32'); r(0, 2, 10, 6, '#3a3a44'); r(3, 3, 4, 4, '#e8b23a'); r(4, 4, 2, 2, '#2a2a32'); });
    mk('t', r => { r(2, 0, 6, 10, '#3a3a44'); r(2, 0, 1, 10, '#5a5a66'); r(7, 0, 1, 10, '#22222a'); });
    mk('_', r => { r(0, 0, 10, 3, '#8a5a2a'); r(0, 3, 10, 1, '#4a2e14'); r(2, 4, 1, 3, '#9a9aa6'); r(7, 4, 1, 3, '#9a9aa6'); r(0, 0, 10, 1, '#c08a4a'); });
    mk('c', r => { r(0, 1, 10, 9, '#f4f6fb'); r(0, 0, 10, 2, '#ffffff'); r(0, 8, 10, 2, '#c8d4e8'); r(2, 3, 2, 1, '#dce4f2'); });
    mk('i', r => { r(0, 0, 10, 10, world === 3 ? '#4a5a84' : '#c8d4e8'); r(4, 0, 1, 10, world === 3 ? '#3a4a70' : '#b0bfd8'); });
    mk('=', r => { r(0, 0, 10, 3, '#c0c4cc'); r(0, 3, 10, 1, '#6a7080'); r(1, 1, 1, 1, '#6a7080'); r(8, 1, 1, 1, '#6a7080'); });
    mk('~0', r => { r(0, 0, 10, 10, '#e2572b'); r(0, 0, 10, 2, '#f4a340'); r(2, 0, 3, 1, '#ffe9a8'); r(3, 5, 2, 1, '#f4a340'); });
    mk('~1', r => { r(0, 0, 10, 10, '#e2572b'); r(0, 0, 10, 2, '#f4a340'); r(6, 0, 3, 1, '#ffe9a8'); r(6, 6, 2, 1, '#f4a340'); });
    mk('^', r => { for (let i = 0; i < 3; i++) { r(i * 3 + 1, 5, 2, 5, '#9aa0aa'); r(i * 3 + 1, 3, 1, 2, '#d4dae4'); } });
    // The kill switch: a lever on a red box.
    mk('A', r => { r(1, 4, 8, 6, '#c0392b'); r(1, 4, 8, 1, '#e06a5a'); r(3, 6, 4, 2, '#2a2a32'); r(6, 0, 1, 6, '#d4dae4'); r(5, 0, 3, 2, '#f4f4f4'); });
    out.Y = out.X; out.F = out.u; out.Q = out.u; out.v = out['[']; out.e = out['[']; out.S = out.B; out.M = out.B; out.C = out['?0'];
    return out;
}

const cache = new Map();
export function art(theme, world) {
    const key = theme + world;
    if (cache.has(key)) return cache.get(key);
    const T = THEMES[theme];
    const tileset = tiles(T, world);
    const player = SUITS.map(suit => {
        const pal = { ...SKIN, ...suit };
        const set = rows => Object.fromEntries(Object.entries(rows).map(([n, r]) => [n, pair(r, pal)]));
        return { small: set(SMALL), big: set(BIG) };
    });
    const enemy = Object.fromEntries(Object.entries(ENEMY).map(([n, frames]) => [n, frames.map(f => pair(f, P))]));
    const item = Object.fromEntries(Object.entries(ITEM).map(([n, r]) => [n, paint(r, P)]));
    item.rootAlt = paint(ITEM.root, { y: '#fff1b8' });
    const a = { tiles: tileset, player, enemy, item, sky: T.sky[world - 1] };
    cache.set(key, a);
    return a;
}
