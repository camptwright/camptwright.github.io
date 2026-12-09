// Uptime: a 90-second on-call shift. Packets travel from the internet through a
// tunnel to six services. Services warn, then go down; restarting drops traffic
// for a moment, so timing matters. Drawn at 320x180 and scaled up pixelated.

import { setup } from './arcade/kit.js';

const W = 320, H = 180, SHIFT = 90;
// Per difficulty: how often services fail, how fast traffic grows, and the warning time.
const TUNE = { easy: { fail: 0.65, traffic: 0.8, warn: 2.2 }, normal: { fail: 1, traffic: 1, warn: 1.6 }, hard: { fail: 1.45, traffic: 1.2, warn: 1.1 } };
const SERVICES = ['adjutant', 'dashboard', 'grafana', 'jellyfin', 'kuma', 'wellthread'];
const laneY = i => 26 + i * 24;
const TUNNEL = { x0: 118, x1: 150, y0: 12, y1: 160 };
const SVC_X = 232;
const RESTART_S = 0.9, TUNNEL_RESTART_S = 1.4;

export function startGame() {
    const cv = document.getElementById('game');
    const g = cv.getContext('2d');
    const $ = k => document.querySelector(`[data-g="${k}"]`);
    const ui = { uptime: $('uptime'), time: $('time'), incidents: $('incidents'), best: $('best'), overlay: $('overlay'), title: $('title'), speaker: $('speaker'), body: $('body'), go: $('go'), announce: $('announce') };
    const sfx = window.cwSfx || {};
    // Only the difficulty picker comes from the shared kit; Uptime predates it.
    const k = setup();
    const T = () => k.tune(TUNE);
    const WARN = () => T().warn;
    const store = {
        get(k, d) { try { return JSON.parse(localStorage.getItem('cw.' + k)) ?? d; } catch { return d; } },
        set(k, v) { try { localStorage.setItem('cw.' + k, JSON.stringify(v)); } catch {} },
    };

    // Colours come from the page skin.
    let C = {};
    function palette() {
        const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
        C = { bg: css('--bg'), surface: css('--surface'), surface2: css('--surface-2'), line: css('--line-2'), text: css('--text'), text2: css('--text-2'), text3: css('--text-3'), gold: css('--gold'), ok: css('--ok'), bad: '#c8664f' };
    }
    palette();
    new MutationObserver(palette).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    let S, cheat = null;
    function reset() {
        S = {
            mode: 'ready', early: 0, t: 0, spawnAcc: 0,
            delivered: 0, dropped: 0, incidents: 0, repairTimes: [],
            packets: [], falling: [],
            svc: SERVICES.map(name => ({ name, state: 'up', timer: 0, since: 0, flash: 0 })),
            tunnel: { state: 'up', timer: 0, since: 0 },
            spike: 0, lastAnnounce: 0,
        };
    }
    reset();
    const showBest = () => { const b = store.get(k.key('uptime.best'), null); ui.best.textContent = b != null ? b + '%' : '–'; };
    showBest();

    // ---------------------------------------------------------------- Rules
    const rate = t => (2.5 + t * 0.06) * T().traffic * (S.spike > 0 ? 2 : 1);
    const speed = t => 55 + t * 0.5;
    const failRate = t => (0.012 + t * 0.0007) * T().fail;
    const tunnelRate = t => (t > 15 ? 0.006 * T().fail : 0);

    function say(msg) {
        if (S.t - S.lastAnnounce < 1) return;
        S.lastAnnounce = S.t;
        ui.announce.textContent = msg;
    }

    function restart(i) {
        const s = S.svc[i];
        if (S.mode !== 'run' || s.state === 'up' || s.state === 'restart') return;
        S.repairTimes.push(S.t - s.since);
        // Caught while warning: a graceful restart that keeps serving. Caught late: a cold start.
        s.graceful = s.state === 'warn';
        if (s.graceful) S.early++;
        s.state = 'restart'; s.timer = RESTART_S;
        sfx.select?.();
    }
    function restartTunnel() {
        const tn = S.tunnel;
        if (S.mode !== 'run' || (tn.state !== 'down' && tn.state !== 'warn')) return;
        S.repairTimes.push(S.t - tn.since);
        tn.graceful = tn.state === 'warn';
        if (tn.graceful) S.early++;
        tn.state = 'restart'; tn.timer = TUNNEL_RESTART_S;
        sfx.select?.();
    }

    function update(dt) {
        S.t += dt;
        const t = S.t;
        if ((t > 30 && t < 30 + dt) || (t > 65 && t < 65 + dt)) { S.spike = 5; say('Traffic spike'); }
        S.spike = Math.max(0, S.spike - dt);

        // Spawn
        S.spawnAcc += rate(t) * dt;
        while (S.spawnAcc >= 1) {
            S.spawnAcc -= 1;
            S.packets.push({ lane: Math.random() * 6 | 0, x: 44, v: speed(t) * (0.9 + Math.random() * 0.2), through: false });
        }

        // Cheat: warnings restart themselves.
        if (cheat) {
            S.svc.forEach((s, i) => { if (s.state === 'warn' && s.timer < WARN() - 0.3) restart(i); });
            if (S.tunnel.state === 'warn' && S.tunnel.timer < WARN() - 0.3) restartTunnel();
        }

        // Service lifecycle: up -> warn -> down; restart -> up
        S.svc.forEach(s => {
            s.flash = Math.max(0, s.flash - dt);
            if (s.state === 'up' && Math.random() < failRate(t) * dt) { s.state = 'warn'; s.timer = WARN(); s.since = t; S.incidents++; }
            else if (s.state === 'warn' && (s.timer -= dt) <= 0) { s.state = 'down'; sfx.fail?.(); say(`${s.name} is down`); }
            else if (s.state === 'restart' && (s.timer -= dt) <= 0) { s.state = 'up'; sfx.fixed?.(); }
        });
        const tn = S.tunnel;
        if (tn.state === 'up' && Math.random() < tunnelRate(t) * dt) { tn.state = 'warn'; tn.timer = WARN(); tn.since = t; S.incidents++; }
        else if (tn.state === 'warn' && (tn.timer -= dt) <= 0) { tn.state = 'down'; sfx.fail?.(); say('Tunnel is down'); }
        else if (tn.state === 'restart' && (tn.timer -= dt) <= 0) { tn.state = 'up'; sfx.fixed?.(); }

        // Packets
        const drop = p => { S.dropped++; S.falling.push({ x: p.x, y: laneY(p.lane), vy: -20, life: 1 }); };
        S.packets = S.packets.filter(p => {
            p.x += p.v * dt;
            if (!p.through && p.x >= TUNNEL.x0) {
                p.through = true;
                if (tn.state === 'down' || (tn.state === 'restart' && !tn.graceful)) { drop(p); return false; }
            }
            if (p.x >= SVC_X) {
                const s = S.svc[p.lane];
                if (s.state === 'up' || s.state === 'warn' || (s.state === 'restart' && s.graceful)) { S.delivered++; s.flash = 0.12; } else drop(p);
                return false;
            }
            return true;
        });
        S.falling = S.falling.filter(f => { f.vy += 160 * dt; f.y += f.vy * dt; f.life -= dt; return f.life > 0; });

        if (t >= SHIFT) end();
    }

    // ---------------------------------------------------------------- Drawing
    const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
    function text(str, x, y, c, align = 'left') {
        g.font = '12px VT323'; g.textAlign = align; g.textBaseline = 'middle';
        g.fillStyle = c; g.fillText(str, Math.round(x), Math.round(y));
    }

    function draw() {
        px(0, 0, W, H, C.bg);
        const blink = Math.floor(performance.now() / 250) % 2 === 0;

        // Lanes
        for (let i = 0; i < 6; i++) for (let x = 46; x < SVC_X; x += 6) px(x, laneY(i), 2, 1, C.surface2);

        // Internet
        [[10, 80, 30, 20], [16, 72, 18, 10], [6, 86, 38, 10]].forEach(([x, y, w, h]) => px(x, y, w, h, C.surface2));
        text('internet', 25, 110, C.text3, 'center');

        // Tunnel
        const tn = S.tunnel;
        const tc = tn.state === 'up' ? C.gold : tn.state === 'restart' ? C.text2 : tn.state === 'warn' ? (blink ? C.gold : C.surface2) : (blink ? C.bad : C.surface2);
        px(TUNNEL.x0, TUNNEL.y0, TUNNEL.x1 - TUNNEL.x0, TUNNEL.y1 - TUNNEL.y0, C.surface);
        px(TUNNEL.x0, TUNNEL.y0, TUNNEL.x1 - TUNNEL.x0, 2, tc);
        px(TUNNEL.x0, TUNNEL.y1 - 2, TUNNEL.x1 - TUNNEL.x0, 2, tc);
        for (let y = TUNNEL.y0 + 6; y < TUNNEL.y1 - 4; y += 8) px(TUNNEL.x0 + 4, y, TUNNEL.x1 - TUNNEL.x0 - 8, 1, C.surface2);
        text(tn.state === 'down' || tn.state === 'warn' ? 'T: restart' : tn.state === 'restart' ? 'restarting' : 'tunnel', (TUNNEL.x0 + TUNNEL.x1) / 2, TUNNEL.y1 + 10, tn.state === 'down' ? C.bad : C.text3, 'center');

        // Services
        S.svc.forEach((s, i) => {
            const y = laneY(i);
            px(SVC_X, y - 9, 80, 18, s.flash > 0 ? C.surface2 : C.surface);
            const led = s.state === 'up' ? C.ok : s.state === 'warn' ? (blink ? C.gold : C.surface2) : s.state === 'restart' ? C.text2 : (blink ? C.bad : C.surface2);
            px(SVC_X + 4, y - 2, 4, 4, led);
            text(`${i + 1} ${s.name}`, SVC_X + 12, y, s.state === 'down' ? C.bad : C.text2);
            if (s.state === 'restart') px(SVC_X, y + 8, 80 * (1 - s.timer / RESTART_S), 1, C.gold);
            if (s.state === 'warn') px(SVC_X, y + 8, 80 * (s.timer / WARN()), 1, C.gold);
        });

        // Packets
        S.packets.forEach(p => px(p.x - 1, laneY(p.lane) - 1, 3, 3, C.text));
        S.falling.forEach(f => px(f.x - 1, f.y - 1, 3, 3, C.bad));

        if (S.spike > 0) text('traffic spike', (TUNNEL.x0 + TUNNEL.x1) / 2, 5, C.gold, 'center');
    }

    function hud() {
        const total = S.delivered + S.dropped;
        ui.uptime.textContent = (total ? (S.delivered / total) * 100 : 100).toFixed(1) + '%';
        const left = Math.max(0, Math.ceil(SHIFT - S.t));
        ui.time.textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`;
        ui.incidents.textContent = S.incidents;
    }

    // ---------------------------------------------------------------- Flow
    let last = 0, raf = 0;
    function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000 || 0);
        last = now;
        if (S.mode === 'run') { update(dt); hud(); }
        draw();
        raf = requestAnimationFrame(frame);
    }

    function overlay(speaker, title, body, button) {
        ui.speaker.textContent = speaker;
        ui.title.textContent = title;
        ui.body.textContent = body;
        ui.go.textContent = button;
        if (k.diffBox) k.diffBox.hidden = speaker === 'Paused';
        ui.overlay.hidden = false;
        ui.go.focus();
    }

    function start() {
        if (S.mode === 'paused') { S.mode = 'run'; ui.overlay.hidden = true; cv.focus(); return; }
        reset();
        S.mode = 'run';
        ui.overlay.hidden = true;
        cv.focus();
        sfx.select?.();
    }

    function pause() {
        if (S.mode !== 'run') return;
        S.mode = 'paused';
        overlay('Paused', 'Paused', 'The pager can wait. Briefly.', 'Resume');
    }

    function end() {
        S.mode = 'over';
        const total = S.delivered + S.dropped;
        const up = total ? (S.delivered / total) * 100 : 100;
        const mttr = S.repairTimes.length ? S.repairTimes.reduce((a, b) => a + b, 0) / S.repairTimes.length : 0;
        const grade = up >= 99 ? 'Five nines energy' : up >= 95 ? 'Solid on-call' : up >= 85 ? 'Pager fatigue' : 'Postmortem required';
        const key = k.key('uptime.best');
        const best = store.get(key, null);
        const score = Number(up.toFixed(1));
        if (!cheat) {
            if (best == null || score > best) { store.set(key, score); ui.best.textContent = score + '%'; }
            if (k.diff !== 'easy') {
                window.cwUnlock?.('oncall');
                if (up >= 99) window.cwUnlock?.('nines');
            }
        }
        overlay('Shift over', grade,
            `${score}% uptime across ${S.incidents} incidents, ${S.early} caught before they went down. Mean time to restart: ${mttr.toFixed(1)} s.${cheat ? ` Cheat on (${cheat}): this shift doesn't count.` : ''}`,
            'Another shift');
    }

    ui.go.addEventListener('click', start);
    k.difficulty('uptime', () => { reset(); showBest(); });
    document.addEventListener('keydown', e => {
        if (e.target.closest?.('.nav')) return;
        const k = e.key.toLowerCase();
        if (k >= '1' && k <= '6') { restart(+k - 1); e.preventDefault(); }
        else if (k === 't') restartTunnel();
        else if (k === 'p' || k === 'escape') S.mode === 'paused' ? start() : pause();
    });
    cv.addEventListener('pointerdown', e => {
        const r = cv.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
        if (x >= SVC_X - 4) {
            const i = Math.round((y - 26) / 24);
            if (i >= 0 && i < 6) restart(i);
        } else if (x >= TUNNEL.x0 - 8 && x <= TUNNEL.x1 + 8) restartTunnel();
    });
    document.addEventListener('cw:konami', e => {
        e.preventDefault();
        cheat = e.detail.label = 'Self-healing services';
        ui.announce.textContent = 'Cheat on: services restart themselves';
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

    document.fonts.load('12px VT323').finally(() => { raf = requestAnimationFrame(frame); });
}
