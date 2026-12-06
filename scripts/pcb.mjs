// Turns a KiCad board file into a small JSON model for the 3D board viewer.
// node scripts/pcb.mjs <board.kicad_pcb> <out.json>
// Keeps only what the viewer draws: the outline, copper traces, vias, pads,
// a body box per part (from its fab or courtyard outline) and silkscreen text.
import { readFileSync, writeFileSync } from 'node:fs';

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: node scripts/pcb.mjs <board.kicad_pcb> <out.json>'); process.exit(1); }

// ---------------------------------------------------------------- S-expression parser
function parse(text) {
    let i = 0;
    const read = () => {
        while (/\s/.test(text[i])) i++;
        if (text[i] === '(') {
            i++;
            const list = [];
            for (;;) {
                while (/\s/.test(text[i])) i++;
                if (text[i] === ')') { i++; return list; }
                list.push(read());
            }
        }
        if (text[i] === '"') {
            let s = '';
            i++;
            while (text[i] !== '"') { if (text[i] === '\\') i++; s += text[i++]; }
            i++;
            return s;
        }
        let s = '';
        while (!/[\s()]/.test(text[i])) s += text[i++];
        return s;
    };
    return read();
}
const kids = (n, name) => n.filter(c => Array.isArray(c) && c[0] === name);
const kid = (n, name) => kids(n, name)[0];
const nums = (n, name) => (kid(n, name) || []).slice(1).map(Number);
const layer = n => kid(n, 'layer')?.[1];
const r2 = v => Math.round(v * 100) / 100;

const pcb = parse(readFileSync(src, 'utf8'));

// ---------------------------------------------------------------- Outline
const edge = [];
for (const g of [...kids(pcb, 'gr_rect'), ...kids(pcb, 'gr_line')]) {
    if (layer(g) !== 'Edge.Cuts') continue;
    edge.push(nums(g, 'start'), nums(g, 'end'));
}
if (!edge.length) throw new Error('No Edge.Cuts outline found');
const minX = Math.min(...edge.map(p => p[0])), maxX = Math.max(...edge.map(p => p[0]));
const minY = Math.min(...edge.map(p => p[1])), maxY = Math.max(...edge.map(p => p[1]));
const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
// Board coordinates are centred on the board, in mm, y pointing down as in KiCad.
const P = (x, y) => [r2(x - cx), r2(y - cy)];
const thickness = Number(kid(kid(pcb, 'general'), 'thickness')?.[1] ?? 1.6);

// ---------------------------------------------------------------- Copper
const side = l => (l?.startsWith('B.') ? 'B' : 'F');
const tracks = kids(pcb, 'segment').map(s => [...P(...nums(s, 'start')), ...P(...nums(s, 'end')), r2(nums(s, 'width')[0]), side(layer(s))]);
const vias = kids(pcb, 'via').map(v => [...P(...nums(v, 'at')), r2(nums(v, 'size')[0]), r2(nums(v, 'drill')[0])]);

// ---------------------------------------------------------------- Parts
// Rough body heights in mm by footprint library, so the board reads true to life.
const KINDS = [
    [/^MountingHole/, 'hole', 0],
    [/C_0805|C_0603|C_1206/, 'cap', 0.8],
    [/C_1210/, 'cap', 1.6],
    [/R_0805|R_0603|R_1206/, 'res', 0.5],
    [/^Package_SO|^Package_DIP|^Package_QFP/, 'ic', 1.6],
    [/^Diode_SMD/, 'diode', 2.2],
    [/^Inductor/, 'inductor', 6],
    [/LED_D3\.0/, 'led', 5],
    [/LED_D5\.0/, 'led', 8],
    [/Pin_?Header/, 'header', 8.5],
    [/TerminalBlock/, 'terminal', 9.5],
    [/Fuse/, 'fuse', 9],
    [/Crystal/, 'crystal', 4],
    [/Molex/, 'molex', 9.5],
    [/^Button_Switch/, 'button', 5],
];

function bbox(fp, layers) {
    const pts = [];
    for (const g of fp) {
        if (!Array.isArray(g) || !layers.includes(layer(g))) continue;
        if (g[0] === 'fp_line' || g[0] === 'fp_rect') pts.push(nums(g, 'start'), nums(g, 'end'));
        else if (g[0] === 'fp_circle') {
            const [x, y] = nums(g, 'center'), [ex, ey] = nums(g, 'end');
            const r = Math.hypot(ex - x, ey - y);
            pts.push([x - r, y - r], [x + r, y + r]);
        } else if (g[0] === 'fp_poly') (kid(g, 'pts') || []).slice(1).forEach(p => pts.push(p.slice(1).map(Number)));
    }
    if (pts.length < 2) return null;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

const pads = [], parts = [];
for (const fp of kids(pcb, 'footprint')) {
    const lib = fp[1].split(':').pop();
    const [fx, fy, frot = 0] = nums(fp, 'at');
    const s = side(layer(fp));
    const prop = name => kids(fp, 'property').find(p => p[1] === name)?.[2];
    const th = (kid(fp, 'attr') || []).includes('through_hole');
    const a = (frot * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    // KiCad rotations are counter-clockwise on screen with y pointing down.
    const place = (x, y) => [fx + x * cos + y * sin, fy - x * sin + y * cos];

    let pbox = null;
    for (const p of kids(fp, 'pad')) {
        const type = p[2], shape = p[3];
        const [px, py, prot = 0] = nums(p, 'at');
        const [w, h] = nums(p, 'size');
        const drill = nums(p, 'drill')[0] || 0;
        if (type === 'np_thru_hole' && !drill) continue;
        const [gx, gy] = place(px, py);
        pads.push([...P(gx, gy), r2(w), r2(h), Math.round(prot), shape === 'circle' || shape === 'oval' ? 1 : 0, type === 'smd' ? s : 'T', r2(drill)]);
        const half = Math.max(w, h) / 2;
        pbox = pbox ? [Math.min(pbox[0], px - half), Math.min(pbox[1], py - half), Math.max(pbox[2], px + half), Math.max(pbox[3], py + half)]
            : [px - half, py - half, px + half, py + half];
    }

    const [, kind, height] = KINDS.find(([re]) => re.test(fp[1])) || [null, 'part', 2];
    if (kind === 'hole') continue;
    const body = bbox(fp, [`${s}.Fab`]) || bbox(fp, [`${s}.CrtYd`]) || pbox;
    if (!body) continue;
    const [bx, by] = place((body[0] + body[2]) / 2, (body[1] + body[3]) / 2);
    parts.push({
        ref: prop('Reference'), value: prop('Value'), lib, kind, side: s, th,
        at: P(bx, by), rot: Math.round(frot), w: r2(body[2] - body[0]), d: r2(body[3] - body[1]), h: height,
    });
}

const text = kids(pcb, 'gr_text').filter(t => /SilkS/.test(layer(t))).map(t => {
    const [x, y, rot = 0] = nums(t, 'at');
    const size = nums(kid(kid(t, 'effects'), 'font'), 'size')[0] || 1;
    return { text: t[1], at: P(x, y), rot, size, side: side(layer(t)) };
});

const model = { w: r2(maxX - minX), h: r2(maxY - minY), thickness, tracks, vias, pads, parts, text };
writeFileSync(out, JSON.stringify(model));
console.log(`${out}: ${model.w}x${model.h} mm, ${parts.length} parts, ${pads.length} pads, ${tracks.length} traces, ${vias.length} vias`);
