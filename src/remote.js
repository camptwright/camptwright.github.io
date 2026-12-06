// The retired gyro remote, rebuilt from memory and its firmware: a black,
// wand-shaped shell with one button on top. Inside, an ESP32-S3 Feather with
// an external antenna, an MPU6050 gyro board and a lithium-ion cell.
// "Look inside" turns the shell to glass.
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Shape } from 'three';
import { viewer } from './viewer.js';

const S = 0.02; // scene units per millimetre
const L = 150, W = 36, H = 28; // shell, mm

function roundedRect(w, h, r) {
    const s = new Shape();
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return s;
}

export function start(stage) {
    const v = viewer(stage, {
        name: 'Gyro remote',
        role: 'Retired August 2026. Flicks changed modes over Bluetooth',
        yaw: -0.9, pitch: 0.45,
    });
    const remote = new Group();
    v.root.add(remote);
    // mm in, scene units out; the remote's nose points to -z.
    const box = (w, h, d, color, x, y, z, parent, extra) => {
        const m = new Mesh(new BoxGeometry(w * S, h * S, d * S), v.mat(color, extra));
        m.position.set(x * S, y * S, z * S);
        parent.add(m);
        return m;
    };
    const cyl = (r, len, color, x, y, z, parent, seg = 12) => {
        const m = new Mesh(new CylinderGeometry(r * S, r * S, len * S, seg), v.mat(color));
        m.position.set(x * S, y * S, z * S);
        parent.add(m);
        return m;
    };

    // ---------------------------------------------------------------- Shell
    const bevel = 7;
    const geo = new ExtrudeGeometry(roundedRect((W - bevel * 2) * S, (H - bevel * 2) * S, 4 * S), {
        depth: (L - bevel * 2) * S, bevelEnabled: true, bevelThickness: bevel * S, bevelSize: bevel * S, bevelSegments: 3, curveSegments: 4,
    });
    geo.translate(0, 0, -(L - bevel * 2) * S / 2);
    const shellMat = v.mat(0x2e3033, { transparent: true });
    const shell = new Mesh(geo, shellMat);
    remote.add(shell);
    v.pick(shell, 'Gyro remote', 'ESP32-S3 and an MPU6050 inside. Flick left, right, up or down to change modes');
    const shellPick = shell.raycast.bind(shell);

    // The one button, near the nose
    const button = new Group();
    cyl(7.5, 1.2, 0x0f1010, 0, H / 2 + 0.2, -42, button, 16);
    cyl(6, 2.4, 0x2a2b2d, 0, H / 2 + 1.2, -42, button, 16);
    remote.add(button);
    v.pick(button, 'The button', 'Wired to pin D9. Each press goes to the Pi over Bluetooth');

    // ---------------------------------------------------------------- Inside
    const inside = new Group();
    remote.add(inside);

    // ESP32-S3 Feather: black board, module with a metal can and a JST battery jack
    const feather = new Group();
    box(23, 1.6, 51, 0x2a2e33, 0, -2, -30, feather);
    box(18, 1, 25, 0x1d2a20, 0, -0.7, -40, feather);
    box(15, 2.4, 16, 0xb9bcbf, 0, 0.9, -38, feather);
    box(6, 4, 5, 0xe8e4d8, 7, 0.8, -8, feather);
    box(5, 1.6, 4, 0xb9bcbf, -6, -0.4, -10, feather);
    // Tactile switch under the button
    box(6, 3.5, 6, 0x202124, 0, H / 2 - 3.5, -42, feather);
    cyl(0.6, 10, 0x9a2a2a, 3, 6, -42, feather, 6).rotation.z = 0.25;
    inside.add(feather);
    v.pick(feather, 'ESP32-S3 Feather', 'Reads the gyro 50 times a second and sends gestures over Bluetooth LE');

    // External antenna on a thin coax lead, along the nose
    const antenna = new Group();
    box(6, 0.4, 28, 0x9b6a24, 9, 6, -55, antenna);
    const lead = cyl(0.5, 22, 0x2b2b2b, 7, 2, -44, antenna, 6);
    lead.rotation.x = Math.PI / 2;
    lead.rotation.z = 0.35;
    inside.add(antenna);
    v.pick(antenna, 'Antenna', 'External 2.4 GHz antenna for the Bluetooth link');

    // MPU6050 board
    const gyro = new Group();
    box(16, 1.6, 21, 0x23418f, 0, -2, 6, gyro);
    box(4, 1, 4, 0x111111, 0, -0.7, 6, gyro);
    inside.add(gyro);
    v.pick(gyro, 'MPU6050', 'Gyroscope and accelerometer. A flick past 200 degrees per second counts as a gesture');

    // Lithium-ion cell in the handle
    const cell = new Group();
    box(28, 7, 52, 0x8d959c, 0, -6, 42, cell);
    box(20, 0.3, 30, 0xc9a13a, 0, -2.4, 42, cell);
    box(6, 1, 8, 0xd8d0b0, 0, -6, 14, cell);
    inside.add(cell);
    v.pick(cell, 'Li-ion cell', 'Charged through the Feather’s USB port');

    // ---------------------------------------------------------------- Look inside
    const xray = document.querySelector('[data-xray]');
    xray?.addEventListener('click', () => {
        const on = xray.getAttribute('aria-pressed') !== 'true';
        xray.setAttribute('aria-pressed', String(on));
        const mat = shell.material;
        mat.opacity = on ? 0.28 : 1;
        mat.depthWrite = !on;
        // Let the pointer reach the parts through the glass.
        shell.raycast = on ? () => {} : shellPick;
        window.cwSfx?.move?.();
    });

    v.fit(0.85);
}
