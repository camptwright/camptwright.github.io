// Shared 3D viewer for the quest pages: the same 1/3-resolution, nearest-neighbour
// look as the rack, plus drag to turn, hover (or tap) to name a part, and arrow
// keys for keyboard users. The model modules build into `root` and register
// the parts people can point at with `pick(object, name, role)`.
import { AmbientLight, Box3, Color, DirectionalLight, Group, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, Sphere, Vector2, WebGLRenderer } from 'three';

const PIX = 3;

export function viewer(stage, { name = '', role = '', yaw = -0.5, pitch = 0.7 } = {}) {
    const nameEl = stage.querySelector('[data-unit-name]');
    const roleEl = stage.querySelector('[data-unit-role]');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hint = stage.querySelector('.hint');
    if (hint && !matchMedia('(hover: hover)').matches) hint.innerHTML = 'Drag to turn<br>Tap a part';

    const renderer = new WebGLRenderer({ antialias: false, alpha: true });
    renderer.setPixelRatio(1);
    stage.prepend(renderer.domElement);
    stage.querySelector('.rack-fallback')?.setAttribute('hidden', '');

    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, 0.05, 100);
    scene.add(new AmbientLight(0xffffff, 1.1));
    const key = new DirectionalLight(0xfff1d6, 2.4);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const rim = new DirectionalLight(0xc8d6ff, 0.6);
    rim.position.set(-3, -1, -2);
    scene.add(rim);

    const root = new Group();
    scene.add(root);
    const pickables = [];
    const v = {
        scene, root, camera,
        idle: [name, role],
        mat: (color, extra = {}) => new MeshLambertMaterial({ color, flatShading: true, ...extra }),
        // Registers something people can point at. Its meshes get their own
        // materials so the hover glow only lights that part.
        pick(obj, n, r) {
            obj.userData.info = [n, r];
            obj.traverse(m => { if (m.material) m.material = m.material.clone(); });
            pickables.push(obj);
            return obj;
        },
        clear() {
            pickables.length = 0;
            hovered = null;
            root.clear();
        },
        // zoom < 1 frames tighter, for long thin models whose bounding sphere is mostly air.
        fit(zoom = 1) {
            const sphere = new Box3().setFromObject(root).getBoundingSphere(new Sphere());
            radius = (sphere.radius || 1) * zoom;
            resize();
        },
        turn(dYaw, dPitch) { aim.yaw += dYaw; aim.pitch += dPitch; touched = performance.now(); },
        say(n, r) { nameEl.textContent = n; roleEl.textContent = r; },
    };

    // ---------------------------------------------------------------- Pointing and turning
    const ray = new Raycaster();
    const ptr = new Vector2(9, 9);
    const aim = { yaw, pitch };
    let cur = { yaw, pitch }, hovered = null, drag = null, touched = 0, radius = 1;

    const toPtr = e => {
        const r = stage.getBoundingClientRect();
        ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    stage.addEventListener('pointerdown', e => {
        toPtr(e);
        drag = { x: e.clientX, y: e.clientY, moved: 0 };
        stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', e => {
        toPtr(e);
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.x = e.clientX; drag.y = e.clientY;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        v.turn(dx * 0.01, dy * 0.01);
    });
    const end = () => { drag = null; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !drag) ptr.set(9, 9); });
    stage.style.touchAction = 'pan-y';
    stage.addEventListener('keydown', e => {
        const d = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
        if (!d) return;
        e.preventDefault();
        v.turn(...d);
    });

    function setHover(obj) {
        if (obj === hovered) return;
        const glow = (o, hex) => o?.traverse(m => m.material?.emissive?.setHex(hex));
        glow(hovered, 0x000000);
        hovered = obj;
        glow(obj, 0x3a3010);
        stage.style.cursor = obj ? 'help' : drag ? 'grabbing' : 'grab';
        if (!obj) { v.say(...v.idle); return; }
        v.say(...obj.userData.info);
        window.cwSfx?.move?.();
    }

    // ---------------------------------------------------------------- Size and loop
    function resize() {
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(Math.max(1, Math.round(w / PIX)), Math.max(1, Math.round(h / PIX)), false);
        camera.aspect = w / h;
        // Back the camera off until the model's bounding sphere fits both ways.
        const half = (camera.fov * Math.PI) / 360;
        const fitH = radius / Math.sin(half);
        const fitW = radius / Math.sin(Math.atan(Math.tan(half) * camera.aspect));
        camera.position.set(0, 0, Math.max(fitH, fitW) * 1.02);
        camera.lookAt(0, 0, 0);
        camera.near = camera.position.z / 50;
        camera.far = camera.position.z * 4;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(stage);

    let visible = true;
    new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(stage);

    let last = performance.now();
    renderer.setAnimationLoop(() => {
        const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!visible) return;
        // A slow turntable spin until someone takes the wheel.
        if (!reduced && !drag && !hovered && now - touched > 2500) aim.yaw += dt * 0.25;
        aim.pitch = Math.max(-Math.PI, Math.min(Math.PI, aim.pitch));
        cur.yaw += (aim.yaw - cur.yaw) * 0.12;
        cur.pitch += (aim.pitch - cur.pitch) * 0.12;
        root.rotation.set(cur.pitch, cur.yaw, 0, 'XYZ');

        ray.setFromCamera(ptr, camera);
        let o = drag?.moved > 4 ? null : ray.intersectObjects(pickables, true)[0]?.object;
        while (o && !pickables.includes(o)) o = o.parent;
        setHover(o || null);
        renderer.render(scene, camera);
    });
    v.say(...v.idle);
    return v;
}

// Reads a skin colour from the page, for accents that follow the skin.
export const cssColor = name => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#c8a951');
