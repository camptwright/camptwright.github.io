// Title-screen rack: low-poly Three.js scene rendered at 1/3 resolution and
// upscaled with nearest-neighbour, so it reads as 3D with handheld-era pixels.
import { AmbientLight, BoxGeometry, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, Vector2, WebGLRenderer } from 'three';

const stage = document.querySelector('[data-rack]');
const nameEl = document.querySelector('[data-unit-name]');
const roleEl = document.querySelector('[data-unit-role]');
const fallback = document.querySelector('.rack-fallback');
const hint = document.querySelector('[data-rack-hint]');
if (hint && !matchMedia('(hover: hover)').matches) hint.innerHTML = 'Tap a machine<br>Tap again to jump';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PIX = 3;
const U = 0.088;

const MACHINES = {
    linux1: { name: 'Linux server', role: 'Docker services behind Cloudflare Tunnels', href: '#quests' },
    linux2: { name: 'Linux server', role: 'Docker services, metrics and logs', href: '#quests' },
    mac:    { name: 'Mac mini', role: 'macOS host on the home network', href: '#quests' },
    pi:     { name: 'Raspberry Pi 4B', role: 'Drives the LED matrix display', href: '/quests/gyro-matrix.html' },
};
const REAL = Object.keys(MACHINES);
// Not real machines: blank panels hide the gaming PC, which launches the game.
MACHINES.blank = { name: 'Blank panel', role: 'Nothing here' };
MACHINES.pc = { name: 'Gaming PC', role: 'Not in the rack, but it counts. Click for the arcade', href: '/arcade.html' };
const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('cw.' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('cw.' + k, JSON.stringify(v)); } catch {} },
};

function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

try {
    const renderer = new WebGLRenderer({ antialias: false, alpha: true });
    renderer.setPixelRatio(1);
    stage.appendChild(renderer.domElement);
    if (fallback) fallback.hidden = true;

    const scene = new Scene();
    const camera = new PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 0.25, 5.6);
    camera.lookAt(0, 0, 0);

    scene.add(new AmbientLight(0xffffff, 1.1));
    const key = new DirectionalLight(0xfff1d6, 2.4);
    key.position.set(2.5, 3, 3);
    scene.add(key);
    const rim = new DirectionalLight(0xc8d6ff, 0.5);
    rim.position.set(-3, 1, -2);
    scene.add(rim);

    const mat = (color, extra = {}) => new MeshLambertMaterial({ color, flatShading: true, ...extra });
    const M = {
        frame:  mat(0x2c3029),
        plate:  mat(0x353a31),
        server: mat(0x4a5045),
        bay:    mat(0x181a16),
        mac:    mat(0x9ea18f),
        board:  mat(0x3d5a37),
        chip:   mat(0x141512),
    };

    const rack = new Group();
    scene.add(rack);
    const box = (w, h, d, m, x = 0, y = 0, z = 0, parent = rack) => {
        const mesh = new Mesh(new BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
    };

    // Frame: four posts, top and bottom plates, little feet
    const W = 1.1, D = 0.95, H = 22 * U;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(0.06, H + 0.08, 0.06, M.frame, sx * W / 2, 0, sz * D / 2));
    box(W + 0.06, 0.05, D + 0.06, M.frame, 0, H / 2 + 0.05, 0);
    box(W + 0.06, 0.05, D + 0.06, M.frame, 0, -H / 2 - 0.05, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(0.08, 0.06, 0.08, M.chip, sx * (W / 2 - 0.02), -H / 2 - 0.1, sz * (D / 2 - 0.02)));

    const leds = [];
    const pickables = [];
    function led(color, x, y, z, parent, blink = true) {
        const m = new MeshBasicMaterial({ color });
        const l = box(0.025, 0.018, 0.01, m, x, y, z, parent);
        l.userData = { on: color, phase: Math.random() * 10, rate: 0.6 + Math.random() * 2.2, blink };
        leds.push(l);
        return l;
    }

    let slot = H / 2; // fill from the top, in rack units
    function place(units) { const top = slot; slot -= units * U; return top - (units * U) / 2; }

    function blank(units) {
        const y = place(units);
        const g = new Group(); g.position.y = y; rack.add(g);
        const face = box(W - 0.1, units * U - 0.012, 0.03, M.plate.clone(), 0, 0, D / 2 - 0.04, g);
        g.userData = { id: 'blank', face };
        pickables.push(g);
    }

    function server(id) {
        const y = place(2);
        const g = new Group(); g.position.y = y; rack.add(g);
        const face = box(W - 0.1, 2 * U - 0.014, D - 0.12, M.server.clone(), 0, 0, 0, g);
        for (let i = 0; i < 6; i++) box(0.11, 0.05, 0.02, M.bay, -0.36 + i * 0.13, 0.01, D / 2 - 0.05, g);
        for (let i = 0; i < 6; i++) led(i % 3 === 0 ? 0xc8a951 : 0x8fb573, -0.36 + i * 0.13, -0.055, D / 2 - 0.045, g);
        box(0.05, 0.05, 0.02, M.bay, 0.43, 0, D / 2 - 0.05, g);
        led(0x8fb573, 0.43, 0, D / 2 - 0.035, g, false);
        g.userData = { id, face };
        pickables.push(g);
    }

    function shelf(units, id, build) {
        const y = place(units);
        const g = new Group(); g.position.y = y; rack.add(g);
        const tray = box(W - 0.1, 0.02, D - 0.12, M.plate.clone(), 0, -units * U / 2 + 0.02, 0, g);
        build(g, -units * U / 2 + 0.03);
        g.userData = { id, face: tray };
        pickables.push(g);
    }

    blank(1);
    server('linux1');
    blank(1);
    server('linux2');
    blank(2);
    shelf(2, 'mac', (g, floor) => {
        box(0.42, 0.075, 0.42, M.mac, -0.18, floor + 0.04, 0.15, g);
        led(0xe8ecd8, -0.18 + 0.17, floor + 0.04, 0.15 + 0.215, g, false);
    });
    shelf(2, 'pi', (g, floor) => {
        box(0.26, 0.016, 0.18, M.board, 0.18, floor + 0.012, 0.2, g);
        box(0.06, 0.03, 0.06, M.chip, 0.14, floor + 0.035, 0.2, g);
        box(0.05, 0.04, 0.07, M.mac, 0.29, floor + 0.035, 0.16, g);
        box(0.05, 0.04, 0.07, M.mac, 0.29, floor + 0.035, 0.25, g);
        led(0xb5644f, 0.07, floor + 0.026, 0.28, g, false);
        led(0x8fb573, 0.09, floor + 0.026, 0.28, g);
        // cable to the LED matrix, running off the back
        box(0.015, 0.015, 0.5, M.chip, 0.05, floor + 0.02, -0.12, g);
    });
    while (slot - U > -H / 2 + 1e-6) blank(1);

    // Hidden: a gaming tower beside the rack, revealed by knocking on blank panels.
    const pc = new Group();
    const PH = 0.86;
    pc.position.set(W / 2 + 0.36, -H / 2 - 0.13 + PH / 2, 0.05);
    const pcFace = box(0.34, PH, 0.78, M.server.clone(), 0, 0, 0, pc);
    box(0.012, PH - 0.1, 0.01, new MeshBasicMaterial({ color: 0xc8a951 }), -0.13, 0, 0.395, pc);
    [0.22, 0.02, -0.18].forEach(y => box(0.18, 0.16, 0.01, M.bay, 0.03, y, 0.393, pc));
    led(0xc8a951, 0.12, PH / 2 - 0.05, 0.395, pc, false);
    pc.userData = { id: 'pc', face: pcFace };
    pc.visible = false;
    rack.add(pc);
    function revealPc(announce) {
        if (pc.visible) return;
        pc.visible = true;
        pickables.push(pc);
        rack.position.x = -0.2;
        if (typeof resize === 'function' && stage.clientWidth) resize();
        if (announce) window.cwUnlock?.('hidden');
    }
    if (store.get('pc')) revealPc(false);
    let knocks = 0;

    // ---------------------------------------------------------------- Interaction
    const ray = new Raycaster();
    const ptr = new Vector2(9, 9);
    let aimX = 0, aimY = 0, hovered = null;
    const seen = new Set();

    stage.addEventListener('pointermove', e => {
        const r = stage.getBoundingClientRect();
        ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
        ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
        aimX = ptr.x; aimY = ptr.y;
    });
    stage.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { ptr.set(9, 9); aimX = 0; aimY = 0; } });
    // Touch has no hover: the first tap selects a machine, a second tap on it jumps.
    let armed = null;
    stage.addEventListener('pointerdown', e => {
        armed = hovered;
        if (e.pointerType === 'touch') {
            const r = stage.getBoundingClientRect();
            ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
            ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
        }
    });
    function activate(g) {
        const id = g.userData.id;
        window.cwSfx?.select();
        if (id === 'blank') {
            if (pc.visible) return;
            knocks++;
            if (knocks === 2) roleEl.textContent = 'Something is behind this one';
            if (knocks >= 3) {
                store.set('pc', true);
                revealPc(true);
                nameEl.textContent = MACHINES.pc.name;
                roleEl.textContent = 'Found it. Click the tower to play';
            }
            return;
        }
        const href = MACHINES[id].href;
        if (href.startsWith('#')) document.querySelector(href)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        else location.href = href;
    }
    stage.addEventListener('click', e => {
        if (!hovered) return;
        if (e.pointerType === 'touch' && armed !== hovered) return;
        activate(hovered);
    });

    // Keyboard: arrows move between machines, Enter opens one.
    let forced = null;
    stage.addEventListener('keydown', e => {
        const list = pickables.filter(g => g.userData.id !== 'blank');
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (d) {
            e.preventDefault();
            const i = forced ? list.indexOf(forced) : (d > 0 ? -1 : 0);
            forced = list[(i + d + list.length) % list.length];
        } else if ((e.key === 'Enter' || e.key === ' ') && forced) {
            e.preventDefault();
            activate(forced);
        }
    });
    stage.addEventListener('blur', () => { forced = null; });
    stage.addEventListener('pointermove', () => { forced = null; });

    function setHover(g) {
        if (g === hovered) return;
        if (hovered) hovered.userData.face.material.emissive.setHex(0x000000);
        hovered = g;
        stage.style.cursor = g ? 'pointer' : '';
        if (!g) {
            nameEl.textContent = 'Homelab';
            roleEl.textContent = '4 machines, segmented subnets';
            return;
        }
        g.userData.face.material.emissive.setHex(0x2a2410);
        const m = MACHINES[g.userData.id];
        if (g.userData.id === 'blank' && knocks === 2 && !pc.visible) { nameEl.textContent = m.name; roleEl.textContent = 'Something is behind this one'; window.cwSfx?.move(); return; }
        nameEl.textContent = m.name;
        roleEl.textContent = m.role;
        window.cwSfx?.move();
        if (REAL.includes(g.userData.id)) seen.add(g.userData.id);
        if (seen.size === REAL.length) window.cwUnlock?.('rack');
    }

    // ---------------------------------------------------------------- LEDs follow the page skin
    function recolor() {
        const gold = new Color(css('--gold')).getHex(), ok = new Color(css('--ok')).getHex();
        leds.forEach(l => {
            const on = l.userData.on;
            l.userData.color = on === 0xc8a951 ? gold : on === 0x8fb573 ? ok : on;
        });
    }
    new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    recolor();

    // ---------------------------------------------------------------- Size and loop
    function resize() {
        const w = stage.clientWidth, h = stage.clientHeight;
        renderer.setSize(Math.max(1, Math.round(w / PIX)), Math.max(1, Math.round(h / PIX)), false);
        camera.aspect = w / h;
        camera.position.z = (w / h < 0.9 ? 6.2 : 4.3) * (pc.visible ? 1.18 : 1);
        camera.position.y = pc.visible ? 0.1 : 0.25;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(stage);
    resize();

    let visible = true;
    new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(stage);

    let yaw = -0.35, pitch = 0.12, ready = false;
    const t0 = performance.now();
    renderer.setAnimationLoop(() => {
        if (!visible) return;
        const t = (performance.now() - t0) / 1000;
        const idle = reduced ? 0 : Math.sin(t * 0.25) * 0.08;
        yaw += ((-0.35 + aimX * 0.45 + idle) - yaw) * 0.06;
        pitch += ((0.12 - aimY * 0.12) - pitch) * 0.06;
        rack.rotation.set(pitch, yaw, 0);

        leds.forEach(l => {
            const u = l.userData;
            const on = !u.blink || reduced || Math.sin(t * u.rate * 3 + u.phase) > -0.35;
            l.material.color.setHex(on ? u.color : 0x20231d);
        });

        if (forced) setHover(forced);
        else {
            ray.setFromCamera(ptr, camera);
            const hit = ray.intersectObjects(pickables, true)[0];
            let g = hit?.object;
            while (g && !pickables.includes(g)) g = g.parent;
            setHover(g || null);
        }

        renderer.render(scene, camera);
        if (!ready) { ready = true; stage.dispatchEvent(new Event('rack-ready')); }
    });
} catch (err) {
    console.warn('Rack scene unavailable', err);
    if (fallback) fallback.hidden = false;
    stage.dispatchEvent(new Event('rack-ready'));
}
