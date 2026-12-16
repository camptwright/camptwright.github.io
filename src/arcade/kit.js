// Shared plumbing for the arcade games: colours from the page skin, saved bests,
// the overlay, HUD stats, the frame loop and the Konami cheat. Canvas games draw
// at 320x180 and are scaled up pixelated by CSS.

export const W = 320, H = 180;
const PAD_LABEL = { left: '◂', right: '▸', up: '▴', down: '▾', pause: 'II' };

export function setup() {
    const cv = document.getElementById('game');
    const g = cv?.getContext?.('2d') || null;
    const $ = k => document.querySelector(`[data-g="${k}"]`);
    const ui = { overlay: $('overlay'), speaker: $('speaker'), title: $('title'), body: $('body'), go: $('go'), announce: $('announce') };
    const store = {
        get(k, d) { try { return JSON.parse(localStorage.getItem('cw.' + k)) ?? d; } catch { return d; } },
        set(k, v) { try { localStorage.setItem('cw.' + k, JSON.stringify(v)); } catch {} },
    };

    const C = {};
    function palette() {
        const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
        Object.assign(C, { bg: css('--bg'), surface: css('--surface'), surface2: css('--surface-2'), line: css('--line-2'), text: css('--text'), text2: css('--text-2'), text3: css('--text-3'), gold: css('--gold'), ok: css('--ok'), bad: '#c8664f' });
    }
    palette();
    new MutationObserver(palette).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const game = {
        cv, g, C, store, ui, cheat: null, sfx: window.cwSfx || {},
        px(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); },
        text(str, x, y, c, align = 'left', size = 12) {
            g.font = `${size}px VT323`; g.textAlign = align; g.textBaseline = 'middle';
            g.fillStyle = c; g.fillText(str, Math.round(x), Math.round(y));
        },
        stat(k, v) { const el = $(k); if (el) el.textContent = v; },
        say(msg) { ui.announce.textContent = msg; },
        overlay(speaker, title, body, button) {
            ui.speaker.textContent = speaker; ui.title.textContent = title;
            ui.body.textContent = body; ui.go.textContent = button;
            if (game.diffBox) game.diffBox.hidden = speaker === 'Paused';   // no switching mid-run
            ui.overlay.hidden = false; ui.go.focus();
        },
        // The saved best for the current difficulty, or a dash.
        bestOf(base, d = '–') { return store.get(game.key(base), null) ?? d; },
        hide() { ui.overlay.hidden = true; (cv || document.querySelector('[data-g="board"]'))?.focus(); },
        // Difficulty: Easy / Normal / Hard, picked on the start screen and saved per game.
        // Normal keeps the original best-score key, so older saves still count.
        diff: 'normal',
        tune(t) { return t[game.diff] ?? t.normal; },
        key(base) { return game.diff === 'normal' ? base : `${base}.${game.diff}`; },
        difficulty(id, onChange) {
            game.diff = store.get(`${id}.diff`, 'normal');
            const box = document.createElement('div');
            box.className = 'diff-pick';
            box.setAttribute('role', 'group');
            box.setAttribute('aria-label', 'Difficulty');
            box.innerHTML = ['easy', 'normal', 'hard'].map(d =>
                `<button type="button" data-diff="${d}" aria-pressed="${d === game.diff}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('');
            ui.go.before(box);
            box.addEventListener('click', e => {
                const d = e.target.closest('[data-diff]')?.dataset.diff;
                if (!d || d === game.diff) return;
                game.diff = d; store.set(`${id}.diff`, d);
                box.querySelectorAll('[data-diff]').forEach(b => b.setAttribute('aria-pressed', b.dataset.diff === d));
                game.sfx.select?.();
                onChange?.(d);
            });
            game.diffBox = box;
        },
        // Cheated and Easy runs never unlock an achievement; cheated runs never save a best.
        unlock(id) { if (!game.cheat && game.diff !== 'easy') window.cwUnlock?.(id); },
        best(key, score, lowerWins = false) {
            key = game.key(key);
            const b = store.get(key, null);
            if (game.cheat || (!lowerWins && score <= 0)) return false;
            if (b == null || (lowerWins ? score < b : score > b)) { store.set(key, score); return true; }
            return false;
        },
        cheatNote() { return game.cheat ? ` Cheat on (${game.cheat}): this run doesn't count.` : ''; },
        // Keys the game should handle: not while typing in the nav, not Enter/Space on a focused button.
        mine(e) {
            if (e.target.closest?.('.nav, dialog')) return false;
            if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('button, a')) return false;
            return true;
        },
        loop(step) {
            let last = 0;
            const f = now => { const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; step(dt); requestAnimationFrame(f); };
            (document.fonts?.load('12px VT323') || Promise.resolve()).finally(() => requestAnimationFrame(f));
        },
        // Held controls by name, from the keyboard (map: key -> name) and, on touch
        // screens, an on-screen pad below the frame (pad: names, '|' splits the groups).
        // game.onPress(name) fires once per press.
        controls(map, pad = []) {
            const held = {};
            const recent = [];
            const typed = n => {
                recent.push(n); if (recent.length > 16) recent.shift();
                const s = ',' + recent.join();
                for (const c of game.codes || []) if (s.endsWith(',' + c.seq)) {
                    recent.length = 0;
                    if (!game.cheat?.includes(c.label)) game.cheat = game.cheat ? `${game.cheat}, ${c.label}` : c.label;
                    c.fn();
                    // Codes are entered on the pause screen, where the announce region can't be seen.
                    if (!ui.overlay.hidden) ui.body.textContent = ui.announce.textContent;
                }
            };
            const down = n => { if (!held[n]) { game.onPress?.(n); typed(n); } held[n] = true; };
            document.addEventListener('keydown', e => { const n = map[e.key]; if (!n || !game.mine(e)) return; e.preventDefault(); down(n); });
            document.addEventListener('keyup', e => { const n = map[e.key]; if (n) held[n] = false; });
            if (pad.length) {
                const box = document.createElement('div');
                box.className = 'touch-pad';
                box.innerHTML = pad.map(n => n === '|' ? '<span></span>' :
                    `<button type="button" data-pad-key="${n}" aria-label="${n}">${PAD_LABEL[n] || n}</button>`).join('');
                (cv || ui.overlay).closest('.game-frame').after(box);
                box.addEventListener('contextmenu', e => e.preventDefault());
                box.addEventListener('pointerdown', e => {
                    const b = e.target.closest('[data-pad-key]'); if (!b) return;
                    e.preventDefault(); b.releasePointerCapture?.(e.pointerId);
                    b.classList.add('on'); down(b.dataset.padKey);
                });
                // Sliding a thumb off a button lets go of it.
                const up = e => { const b = e.target.closest?.('[data-pad-key]'); if (b) { b.classList.remove('on'); held[b.dataset.padKey] = false; } };
                ['pointerup', 'pointercancel', 'pointerout'].forEach(t => box.addEventListener(t, up));
            }
            return held;
        },
        // A cheat entered as a sequence of the game's own control names (works on the touch pad too).
        // Like onCheat, using one marks the run as cheated.
        code(seq, label, fn) { (game.codes ??= []).push({ seq: seq.join(), label, fn }); },
        onCheat(label, fn) {
            document.addEventListener('cw:konami', e => {
                e.preventDefault();
                e.detail.label = label;
                game.konami = true;   // codes from code() also set game.cheat, so games test this for the Konami cheat
                if (!game.cheat?.includes(label)) game.cheat = game.cheat ? `${game.cheat}, ${label}` : label;
                fn?.();
            });
        },
    };
    ui.go.addEventListener('click', () => game.onGo?.());
    document.addEventListener('visibilitychange', () => { if (document.hidden) game.onHide?.(); });
    return game;
}
