// Chiptune music for the arcade: a square lead, a quiet pulse arpeggio, a triangle bass
// and noise drums, scheduled just ahead on the Web Audio clock. A song is a chord
// progression plus a seed: the melody is composed from them on first play, so every
// tune is original and costs one line of data. Short jingles are written out as notes.
// Plays only while the site's sound toggle is on.

const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10],
};
// One bar of sixteenths each: [start, length].
const RHYTHMS = [
    [[0, 4], [4, 2], [6, 2], [8, 4], [12, 4]],
    [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]],
    [[0, 6], [6, 2], [8, 6], [14, 2]],
    [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]],
    [[0, 2], [2, 2], [4, 2], [6, 2], [8, 8]],
    [[0, 4], [4, 4], [8, 2], [10, 2], [12, 2], [14, 2]],
];
const CADENCE = [[0, 4], [4, 4], [8, 8]];
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = m => 440 * 2 ** ((m - 69) / 12);
const midi = s => NAMES[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12 * (+s.at(-1) + 1);

function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Song -> { steps: [{ lead, arp, bass, hat, kick, snare }], dt }
function compose(d) {
    const dt = 60 / d.bpm / 4;
    if (d.notes) {
        // Jingle: "C5 2 E5 2 - 4" is note and length in sixteenths; '-' rests.
        const steps = [], parse = (str, key) => {
            const t = str.trim().split(/\s+/);
            let at = 0;
            for (let i = 0; i < t.length; i += 2) {
                const len = +t[i + 1];
                (steps[at] ||= {})[key] = t[i] === '-' ? null : [midi(t[i]), len];
                at += len;
            }
            return at;
        };
        const n = Math.max(parse(d.notes, 'lead'), d.bass ? parse(d.bass, 'bass') : 0);
        for (let i = 0; i < n; i++) steps[i] ||= {};
        return { steps, dt };
    }
    const r = rng(d.seed), sc = SCALES[d.scale || 'major'];
    const pitch = deg => d.root + 12 * Math.floor(deg / 7) + sc[((deg % 7) + 7) % 7];
    const bars = d.prog.length * 2, steps = [];
    const motifs = [RHYTHMS[r() * 6 | 0], RHYTHMS[r() * 6 | 0]];
    // A contour is a degree offset per note, from the chord root; reusing it over new
    // chords makes the melody repeat as a sequence, which is what makes it hum-able.
    const contour = rh => { let p = 7; return rh.map(([s]) => (p = s % 8 === 0 ? [7, 9, 11, 14][r() * 4 | 0] : Math.max(4, Math.min(16, p + [-2, -1, 1, 2][r() * 4 | 0])))); };
    const contours = [contour(motifs[0]), contour(motifs[1]), contour(motifs[0]), contour(motifs[1])];
    for (let b = 0; b < bars; b++) {
        const c = d.prog[b % d.prog.length], half = b >= d.prog.length ? 2 : 0;
        const cad = b % 4 === 3;
        const rh = cad ? CADENCE : motifs[b % 2], ct = cad ? [9, 11, 7] : contours[half + (b % 2)];
        const bar = Array.from({ length: 16 }, () => ({}));
        rh.forEach(([s, len], i) => { bar[s].lead = [pitch(c + ct[i]), len]; });
        const root = pitch(c) - 12;
        const bass = {
            drive: [0, 2, 4, 6, 8, 10, 12, 14].map((s, i) => [s, root + (i % 2 ? 12 : 0), 2]),
            march: [[0, root, 4], [4, pitch(c + 4) - 12, 4], [8, root, 4], [12, pitch(c + 4) - 12, 4]],
            walk: [0, 2, 4, 5].map((o, i) => [i * 4, pitch(c + o) - 12, 4]),
            calm: [[0, root, 8], [8, pitch(c + 4) - 12, 8]],
        }[d.bass || 'calm'];
        bass.forEach(([s, m, len]) => { bar[s].bass = [m, len]; });
        if (d.arp) for (let s = 0; s < 16; s += d.bass === 'calm' ? 2 : 1) bar[s].arp = pitch(c + [0, 2, 4, 7][(s >> (d.bass === 'calm' ? 1 : 0)) % 4]) + 12;
        if (d.drums) for (let s = 0; s < 16; s += 2) {
            bar[s].hat = 1;
            if (d.drums === 'rock') { if (s % 8 === 0) bar[s].kick = 1; if (s % 8 === 4) bar[s].snare = 1; }
        }
        steps.push(...bar);
    }
    return { steps, dt };
}

let ctx = null, out = null, noise = null, cur = null, timer = null;
const cache = new Map();
const soundOn = () => !!window.cwSfx?.on;

function audio() {
    if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        out = ctx.createGain(); out.gain.value = 0.1; out.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
}
function tone(type, m, t, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(hz(m), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.setValueAtTime(vol, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function hit(t, vol, len, freq, type = 'highpass') {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + len + 0.01);
}
function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.15);
}

function tick() {
    if (!cur) return;
    if (!soundOn()) {
        cur.t = null;
        // A jingle can't wait for sound to come back on.
        if (!cur.loop) { const then = cur.then; cur = null; then?.(); }
        return;
    }
    audio();
    const { steps, dt } = cur.song;
    if (cur.t == null || cur.t < ctx.currentTime) cur.t = ctx.currentTime + 0.05;
    while (cur.t < ctx.currentTime + 0.15) {
        const s = steps[cur.step], t = cur.t;
        if (s.lead) tone('square', s.lead[0], t, s.lead[1] * dt * 0.92, 0.16);
        if (s.arp) tone('square', s.arp, t, dt * 0.8, 0.035);
        if (s.bass) tone('triangle', s.bass[0], t, s.bass[1] * dt * 0.95, 0.32);
        if (s.hat) hit(t, 0.06, 0.03, 7000);
        if (s.snare) hit(t, 0.12, 0.09, 1800, 'bandpass');
        if (s.kick) kick(t);
        cur.t += dt;
        if (++cur.step >= steps.length) {
            if (cur.loop) cur.step = 0;
            else { const then = cur.then; cur = null; setTimeout(() => then?.(), dt * 1000); return; }
        }
    }
}

// play(name, def): loop a song; does nothing if it is already playing.
// jingle(name, def, then): play once, then call then (straight away if sound is off).
export const music = {
    playing: null,
    play(name, def) {
        if (this.playing === name && cur) return;
        this.playing = name;
        if (!cache.has(name)) cache.set(name, compose(def));
        cur = { song: cache.get(name), step: 0, t: null, loop: true };
        timer ||= setInterval(tick, 25);
    },
    jingle(name, def, then) {
        if (!cache.has(name)) cache.set(name, compose(def));
        this.playing = null;
        cur = { song: cache.get(name), step: 0, t: null, loop: false, then };
        timer ||= setInterval(tick, 25);
        if (!soundOn()) tick();
    },
    stop() { cur = null; this.playing = null; },
};

// One-shot sound effect over the music: [[midi, seconds, slide?], ...] played in turn.
export function blip(seq, type = 'square', vol = 0.12) {
    if (!soundOn()) return;
    audio();
    let t = ctx.currentTime + 0.01;
    for (const [m, d, slide] of seq) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(hz(m), t);
        if (slide) o.frequency.exponentialRampToValueAtTime(hz(m + slide), t + d);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02);
        t += d;
    }
}
export function crunch(len = 0.15, vol = 0.3) {
    if (!soundOn()) return;
    audio();
    hit(ctx.currentTime + 0.01, vol, len, 900, 'lowpass');
}
