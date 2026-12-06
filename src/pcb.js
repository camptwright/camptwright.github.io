// The capstone boards in 3D, built from the real KiCad files: scripts/pcb.mjs
// turns each .kicad_pcb into /models/*.json (outline, traces, pads, vias, a body
// box per part and the silkscreen), and this draws it. Copper is painted onto the
// board faces as a texture; parts are low-poly boxes and cylinders on top.
import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, SRGBColorSpace } from 'three';
import { viewer } from './viewer.js';

const S = 0.05; // scene units per millimetre
const PX_MM = 10; // texture pixels per millimetre

// What each part is, from the build guides in the capstone repo.
const BOARDS = {
    hat: {
        file: '/models/fsae-hat.json',
        idle: ['Pi HAT', '65 x 59.5 mm, 39 parts. Plugs onto the Raspberry Pi 4'],
        leds: { LED1: 0x4fd06a, LED2: 0x4a8cff },
        parts: {
            U1: ['MCP2515 CAN controller', 'Reads the car’s CAN bus and talks SPI to the Pi'],
            U2: ['SN65HVD230 transceiver', '3.3 V CAN transceiver, the side that touches the bus'],
            U3: ['MP1584 buck converter', 'Steps the car’s 12 V down to 5 V for the Pi'],
            L1: ['33 µH inductor', 'Output inductor for the buck converter'],
            D1: ['SS34 Schottky diode', 'Reverse-polarity protection on the 12 V input'],
            D2: ['SS34 Schottky diode', 'Freewheeling diode for the buck converter'],
            F1: ['3 A fuse', 'Input protection on the 12 V line'],
            Y1: ['8 MHz crystal', 'Clock for the CAN controller'],
            J1: ['40-pin socket', 'Plugs onto the Raspberry Pi 4 GPIO header'],
            J2: ['Molex Micro-Fit, 8 pin', 'Harness to the driver controls board'],
            J3: ['GPS header', 'Mount for a SparkFun NEO-M9N GPS module'],
            J4: ['CAN terminal', 'CAN high and CAN low from the car'],
            J5: ['Power terminal', '12 V and ground from the car'],
            J6: ['2-pin header', 'Spare auxiliary connection'],
            J7: ['Display header', '5 V and USB touch for the 4.3 inch display'],
            JP1: ['Termination jumper', 'Switches the 120 Ω CAN termination in or out'],
            LED1: ['Green LED', 'Power status'],
            LED2: ['Blue LED', 'CAN status'],
            R1: ['330 Ω resistor', 'Current limit for the power LED'],
            R2: ['330 Ω resistor', 'Current limit for the CAN LED'],
            R3: ['120 Ω resistor', 'CAN bus termination'],
            R4: ['10 kΩ resistor', 'Pull-up on the CAN controller’s reset line'],
            R_FB1: ['100 kΩ resistor', 'Upper feedback resistor, sets the buck to 5 V'],
            R_FB2: ['19.1 kΩ resistor', 'Lower feedback resistor, sets the buck to 5 V'],
            C7: ['22 µF capacitor', 'Buck converter input'],
            C8: ['22 µF capacitor', 'Buck converter output'],
        },
    },
    controls: {
        file: '/models/fsae-controls.json',
        idle: ['Driver controls', '38 x 40 mm, 16 parts. Buttons on the front, everything else on the back'],
        leds: { LED3: 0x4fd06a, LED4: 0x4a8cff, LED5: 0xff4d4d },
        parts: {
            SW1: ['Select button', 'Changes the dashboard screen'],
            SW2: ['Record button', 'Starts and stops data logging'],
            SW3: ['Navigate button', 'Moves through the dashboard'],
            LED3: ['Green LED', 'Power'],
            LED4: ['Blue LED', 'CAN traffic'],
            LED5: ['Red LED', 'Recording'],
            J6: ['Molex Micro-Fit, 8 pin', 'Harness back to the Pi HAT'],
        },
    },
};

const COLORS = {
    mask: '#1f4d2b', trace: '#2e6b3a', copper: '#d0ad55', hole: '#0b0c0a', silk: '#ecebe4', edge: 0x8c8458,
    cap: 0xb59a6b, res: 0x1c1c1a, ic: 0x1a1b19, diode: 0x22231f, inductor: 0x3a3b37, header: 0x161714,
    terminal: 0x2f7d45, molex: 0x1d1e1b, crystal: 0xc9ccc8, fuse: 0xd9d6cc, button: 0x1b1c19, part: 0x444640,
};

// Paints one side of the board: mask, traces, pads, vias and silkscreen.
function paint(m, side) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(m.w * PX_MM);
    cv.height = Math.round(m.h * PX_MM);
    const g = cv.getContext('2d');
    // Millimetres from the board centre, as in the JSON. Both faces are painted
    // as seen from the top; the texture mapping puts the back one the right way round.
    g.setTransform(PX_MM, 0, 0, PX_MM, cv.width / 2, cv.height / 2);
    g.fillStyle = COLORS.mask;
    g.fillRect(-m.w / 2, -m.h / 2, m.w, m.h);

    g.strokeStyle = COLORS.trace;
    g.lineCap = 'round';
    for (const [x1, y1, x2, y2, w, s] of m.tracks) {
        if (s !== side) continue;
        g.lineWidth = w;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    for (const [x, y, w, h, rot, round, s, drill] of m.pads) {
        if (s !== side && s !== 'T') continue;
        g.save();
        g.translate(x, y);
        g.rotate((-rot * Math.PI) / 180);
        g.fillStyle = COLORS.copper;
        if (round) { g.beginPath(); g.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); }
        else g.fillRect(-w / 2, -h / 2, w, h);
        if (drill) { g.fillStyle = COLORS.hole; g.beginPath(); g.arc(0, 0, drill / 2, 0, Math.PI * 2); g.fill(); }
        g.restore();
    }
    for (const [x, y, size, drill] of m.vias) {
        g.fillStyle = COLORS.copper; g.beginPath(); g.arc(x, y, size / 2, 0, Math.PI * 2); g.fill();
        g.fillStyle = COLORS.hole; g.beginPath(); g.arc(x, y, drill / 2, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = COLORS.silk;
    g.textAlign = 'left';
    g.textBaseline = 'bottom';
    for (const t of m.text) {
        if (t.side !== side) continue;
        g.save();
        g.translate(...t.at);
        g.rotate((-t.rot * Math.PI) / 180);
        g.font = `bold ${t.size * 1.25}px ui-monospace, monospace`;
        g.fillText(t.text, 0, 0);
        g.restore();
    }
    const tex = new CanvasTexture(cv);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function part(v, p, ledColors) {
    const g = new Group();
    const add = (geo, color, y = 0, x = 0, z = 0, extra) => {
        const mesh = new Mesh(geo, v.mat(color, extra));
        mesh.position.set(x, y, z);
        g.add(mesh);
        return mesh;
    };
    const w = p.w * S, d = p.d * S, h = p.h * S;
    if (p.kind === 'led') {
        const r = Math.min(w, d) / 2;
        const c = ledColors[p.ref] ?? 0xffd060;
        add(new CylinderGeometry(r * 0.85, r * 0.85, h * 0.85, 10), c, h * 0.425, 0, 0, { emissive: c, emissiveIntensity: 0.35 });
        add(new CylinderGeometry(r, r, h * 0.12, 10), c, h * 0.06);
    } else if (p.kind === 'button') {
        add(new BoxGeometry(w, h * 0.6, d), COLORS.button, h * 0.3);
        add(new CylinderGeometry(w * 0.3, w * 0.3, h * 0.4, 10), 0x2a2b27, h * 0.8);
    } else if (p.kind === 'fuse') {
        // Two clips holding a glass cartridge
        add(new BoxGeometry(w * 0.14, h * 0.7, d * 0.9), 0xb7b9b4, h * 0.35, -w * 0.38);
        add(new BoxGeometry(w * 0.14, h * 0.7, d * 0.9), 0xb7b9b4, h * 0.35, w * 0.38);
        const glass = add(new CylinderGeometry(d * 0.42, d * 0.42, w * 0.95, 10), COLORS.fuse, h * 0.62);
        glass.rotation.z = Math.PI / 2;
    } else if (p.kind === 'crystal') {
        add(new BoxGeometry(w, h, d), COLORS.crystal, h / 2);
    } else {
        add(new BoxGeometry(w, h, d), COLORS[p.kind] ?? COLORS.part, h / 2);
        if (p.kind === 'ic') add(new CylinderGeometry(0.4 * S * 2, 0.4 * S * 2, 0.02, 8), 0x55574f, h + 0.005, -w / 2 + 0.06, -d / 2 + 0.06);
        if (p.kind === 'terminal') add(new BoxGeometry(w * 0.9, h * 0.2, d * 0.3), 0x9ea19a, h * 0.85, 0, d * 0.2);
    }
    return g;
}

function build(v, m, b) {
    const board = new Group();
    const t = m.thickness * S;
    const sideMat = v.mat(COLORS.edge);
    const top = v.mat(0xffffff, { map: paint(m, 'F') });
    const bottom = v.mat(0xffffff, { map: paint(m, 'B') });
    top.map.flipY = false;
    bottom.map.flipY = true;
    // Box faces: +x, -x, +y (top), -y (bottom), +z, -z
    board.add(new Mesh(new BoxGeometry(m.w * S, t, m.h * S), [sideMat, sideMat, top, bottom, sideMat, sideMat]));

    for (const p of m.parts) {
        const g = part(v, p, b.leds);
        // KiCad y points down the page; the board's near edge is +z here.
        g.position.set(p.at[0] * S, p.side === 'F' ? t / 2 : -t / 2, p.at[1] * S);
        g.rotation.y = (p.rot * Math.PI) / 180;
        if (p.side === 'B') g.rotation.x = Math.PI;
        board.add(g);
        const info = b.parts[p.ref] ?? [`${p.ref} · ${p.value}`, p.kind === 'cap' ? 'Capacitor' : p.kind === 'res' ? 'Resistor' : p.lib];
        v.pick(g, info[0], `${p.ref} · ${info[1]}`);
    }
    return board;
}

export async function start(stage) {
    const v = viewer(stage, { yaw: -0.4, pitch: 0.75 });
    const cache = {};
    const pickers = document.querySelectorAll('[data-board]');
    const flipBtn = document.querySelector('[data-flip]');
    let flipped = false;

    async function show(id) {
        const b = BOARDS[id];
        cache[id] ??= await fetch(b.file).then(r => r.json());
        v.clear();
        v.root.add(build(v, cache[id], b));
        v.idle = b.idle;
        v.say(...b.idle);
        v.fit(0.9);
        pickers.forEach(el => el.setAttribute('aria-pressed', String(el.dataset.board === id)));
    }
    pickers.forEach(el => el.addEventListener('click', () => { window.cwSfx?.select?.(); show(el.dataset.board); }));
    flipBtn?.addEventListener('click', () => {
        flipped = !flipped;
        v.turn(0, flipped ? -Math.PI : Math.PI);
        flipBtn.setAttribute('aria-pressed', String(flipped));
        window.cwSfx?.move?.();
    });
    await show('hat');
}
