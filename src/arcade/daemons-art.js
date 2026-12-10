// Generated art for Daemons. A daemon's sprite grows from noise seeded by its
// evolution line, so a line keeps its silhouette as it gets bigger, and the stage adds
// limbs and detail. People are drawn from a few rectangles and a palette.
import { TYPE_COLOR, typesOf, rootOf, stageOf, hash, LEGENDS } from './daemons-data.js';

const mix = n => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0; };
function noise(seed) {
    const r = (x, y) => mix(seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) / 4294967296;
    const s = t => t * t * (3 - 2 * t);
    return (x, y) => {
        const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
        const a = r(xi, yi), b = r(xi + 1, yi), c = r(xi, yi + 1), d = r(xi + 1, yi + 1);
        return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
    };
}
export function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f))));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
const INK = '#16140f', EYE = '#f4efe3';

function mask(sp) {
    const stage = stageOf(sp), legend = LEGENDS.includes(sp);
    const n = legend ? 28 : 16 + stage * 4, half = n / 2;
    const line = hash(rootOf(sp)), own = hash(sp);
    const nz = noise(line), nz2 = noise(own);
    const tall = 0.7 + (line % 60) / 100;
    let m = Array.from({ length: n }, () => Array(n).fill(0));
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < half; x++) {
        const u = (half - x - 0.5) / (half - 1), v = ((y + 0.5) / n) * 2 - 1;
        const d = (u * u) / tall + v * v * tall;
        const val = 1 - d + (nz(u * 2.5, v * 2.5 + 7) - 0.5) * 0.9 + (nz2(u * 4, v * 4) - 0.5) * 0.25 * stage;
        m[y][x] = m[y][n - 1 - x] = val > 0.32 ? 1 : 0;
    }
    // Smooth into a blob: a few rounds of cellular automaton.
    for (let pass = 0; pass < 2; pass++) {
        const next = m.map(r => r.slice());
        for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
            let c = 0;
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) c += m[y + j][x + i];
            next[y][x] = c >= 5 || (m[y][x] && c >= 3) ? 1 : 0;
        }
        m = next;
    }
    // Limbs: legs down to the floor, arms out to the side, horns up. More with each stage.
    const bits = own ^ line, set = (x, y) => { if (x > 0 && x < n - 1 && y > 0 && y < n - 1) { m[y][x] = 1; m[y][n - 1 - x] = 1; } };
    const rows = m.map((r, y) => r.some(Boolean) ? y : -1).filter(y => y >= 0);
    const top = rows[0] ?? 2, bottom = rows.at(-1) ?? n - 3;
    const width = y => { const xs = m[y].map((v, x) => v ? x : -1).filter(x => x >= 0); return xs.length ? [xs[0], xs.at(-1)] : null; };
    if (bits & 1 || stage) {   // legs
        const lx = Math.round(half - 2 - (bits >> 3) % Math.max(1, half / 3));
        for (let y = bottom; y < n - 1; y++) set(lx, y), set(lx - 1, y);
    }
    if ((bits >> 1) & 1 || stage > 1 || legend) {   // arms
        const ay = Math.round(top + (bottom - top) * 0.45), w = width(ay);
        if (w) for (let i = 1; i <= 2 + stage; i++) set(w[0] - i, ay + (i > 2 ? 1 : 0));
    }
    if ((bits >> 2) & 1 || legend) {   // horns or ears
        const w = width(top + 1);
        if (w) { const hx = Math.min(half - 2, w[0] + 1); for (let i = 1; i <= 2 + stage; i++) set(hx - (i >> 1), top + 1 - i); }
    }
    if (legend) for (let y = top; y < bottom; y += 3) { const w = width(y); if (w) set(w[0] - 1, y); }   // spines
    // Stand on the bottom edge.
    const last = Math.max(...m.map((r, y) => (r.some(Boolean) ? y : 0)));
    const drop = n - 2 - last;
    if (drop > 0) m = [...Array.from({ length: drop }, () => Array(n).fill(0)), ...m.slice(0, n - drop)];
    return m;
}

const CACHE = {};
// { front, back, n }: canvases n x n.
export function sprite(sp) {
    if (CACHE[sp]) return CACHE[sp];
    const m = mask(sp), n = m.length, [t1, t2] = typesOf(sp);
    const body = TYPE_COLOR[t1], accent = t2 ? TYPE_COLOR[t2] : shade(body, 1.35);
    const pat = noise(hash(sp) ^ 99), line = hash(rootOf(sp));
    const on = (x, y) => y >= 0 && y < n && x >= 0 && x < n && m[y][x];
    const draw = back => {
        const cv = document.createElement('canvas'); cv.width = cv.height = n;
        const g = cv.getContext('2d');
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            if (!on(x, y)) {
                if (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1)) { g.fillStyle = INK; g.fillRect(x, y, 1, 1); }
                continue;
            }
            const u = Math.abs(x - n / 2 + 0.5) / (n / 2), v = y / n;
            const spot = (line & 8) ? pat(x / 3, y / 3) > 0.62 : (u < 0.3 && v > 0.5);
            let c = spot !== back ? accent : body;
            if (back && spot) c = shade(body, 0.85);
            if (!on(x, y + 1)) c = shade(c, 0.7); else if (!on(x, y - 1)) c = shade(c, 1.25); else if (x > n / 2 && !on(x + 1, y)) c = shade(c, 0.85);
            g.fillStyle = c; g.fillRect(x, y, 1, 1);
        }
        if (!back) {
            // Eyes, about a quarter of the way down the body, on solid cells.
            const rows = m.map((r, y) => (r.some(Boolean) ? y : -1)).filter(y => y >= 0);
            let ey = rows[0] + Math.max(2, Math.round((rows.at(-1) - rows[0]) * 0.28));
            const ex = Math.round(n / 2 - 2 - (line % 3 === 0 ? 1 : 0) - stageOf(sp) * 0.5);
            while (ey < n - 2 && !(on(ex, ey) && on(ex + 1, ey + 1))) ey++;
            for (const x of [ex, n - 2 - ex]) {
                g.fillStyle = EYE; g.fillRect(x, ey, 2, 2);
                g.fillStyle = INK; g.fillRect(x + (x < n / 2 ? 1 : 0), ey + 1, 1, 1);
            }
            if (line & 16) { g.fillStyle = INK; g.fillRect(n / 2 - 1, ey + 3, 2, 1); }   // mouth
        }
        return cv;
    };
    return (CACHE[sp] = { front: draw(false), back: draw(true), n });
}

// A person 16 tall facing u/d/l/r, walking frame 0/1. look: { hair, shirt, pants, skin, hat }
export function person(g, x, y, dir, frame, look) {
    const p = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
    const skin = look.skin || '#d9a77c', hair = look.hair || '#3a2f25', shirt = look.shirt, pants = look.pants || '#2f3340';
    const step = frame ? 1 : 0;
    // legs
    if (dir === 'l' || dir === 'r') { p(6, 12, 2, 3 + (step ? 0 : 1), pants); p(8, 12, 2, 3 + step, pants); p(5 + (step ? 0 : 2), 15, 3, 1, INK); }
    else { p(5, 12, 2, step ? 3 : 4, pants); p(9, 12, 2, step ? 4 : 3, pants); p(5, step ? 15 : 15, 2, 1, INK); p(9, 15, 2, 1, INK); }
    // body and arms
    p(4, 7, 8, 6, shirt); p(4, 12, 8, 1, shade(shirt, 0.7));
    if (dir === 'l' || dir === 'r') p(dir === 'l' ? 8 : 6, 8 + step, 2, 4, shade(shirt, 0.8));
    else { p(3, 8, 1, 4 - step, shade(shirt, 0.8)); p(12, 8, 1, 3 + step, shade(shirt, 0.8)); p(3, 12 - step, 1, 1, skin); p(12, 11 + step, 1, 1, skin); }
    // head
    p(4, 1, 8, 7, skin);
    if (dir === 'u') p(4, 1, 8, 7, hair);
    else if (dir === 'd') { p(4, 1, 8, 3, hair); p(4, 4, 1, 2, hair); p(11, 4, 1, 2, hair); p(6, 5, 1, 1, INK); p(9, 5, 1, 1, INK); }
    else { p(4, 1, 8, 3, hair); const back = dir === 'l' ? 9 : 4; p(back, 3, 3, 4, hair); p(dir === 'l' ? 5 : 10, 5, 1, 1, INK); }
    if (look.hat) { p(3, 0, 10, 2, look.hat); if (dir !== 'u') p(dir === 'l' ? 1 : dir === 'r' ? 11 : 4, 2, dir === 'd' ? 8 : 4, 1, shade(look.hat, 0.7)); }
    p(4, 1, 8, 1, shade(dir === 'u' ? hair : look.hat || hair, 1.15));
}

// A hook: the capture device. Drawn at x, y, about 8x8.
export function hook(g, x, y, open = 0) {
    const p = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x + a), Math.round(y + b), w, h); };
    p(1, 0 - open, 6, 1, INK); p(0, 1 - open, 8, 3, '#d4a23c'); p(0, 4, 8, 1, INK); p(0, 5, 8, 2, '#e9e4d6'); p(1, 7, 6, 1, INK);
    p(3, 3, 2, 3, INK); p(3, 4, 2, 1, '#e9e4d6');
}
