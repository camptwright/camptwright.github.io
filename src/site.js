// Shared behaviour: menu, sound, achievements, skins, Konami code, file select, copy email.
(function () {
    'use strict';

    const store = {
        get(k, d) { try { return JSON.parse(localStorage.getItem('cw.' + k)) ?? d; } catch { return d; } },
        set(k, v) { try { localStorage.setItem('cw.' + k, JSON.stringify(v)); } catch {} },
    };

    // ---------------------------------------------------------------- Sound (off by default)
    let ctx = null;
    let soundOn = store.get('sound', false);
    function tone(freq, start, dur, vol = 0.04) {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = freq;
        g.gain.setValueAtTime(vol, ctx.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + start);
        o.stop(ctx.currentTime + start + dur + 0.02);
    }
    const sfx = {
        get on() { return soundOn; },   // arcade music checks this
        move()   { if (soundOn) tone(880, 0, 0.03, 0.02); },
        select() { if (soundOn) { tone(660, 0, 0.05); tone(990, 0.05, 0.07); } },
        trophy() { if (soundOn) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.12)); },
        fail()   { if (soundOn) { tone(220, 0, 0.08, 0.03); tone(165, 0.08, 0.12, 0.03); } },
        fixed()  { if (soundOn) { tone(784, 0, 0.05, 0.025); tone(1175, 0.05, 0.08, 0.025); } },
        note(f)  { if (soundOn) tone(f, 0, 0.22, 0.03); },
        boot()   { if (soundOn) { tone(1047, 0, 0.09, 0.03); tone(1397, 0.09, 0.09, 0.03); tone(2093, 0.18, 0.5, 0.025); } },
    };
    window.cwSfx = sfx;

    const soundBtn = document.querySelector('[data-sound]');
    if (soundBtn) {
        soundBtn.setAttribute('aria-pressed', String(soundOn));
        soundBtn.addEventListener('click', () => {
            soundOn = !soundOn;
            store.set('sound', soundOn);
            soundBtn.setAttribute('aria-pressed', String(soundOn));
            sfx.select();
        });
    }
    document.querySelectorAll('[data-sfx]').forEach(el => {
        el.addEventListener('mouseenter', sfx.move);
        el.addEventListener('click', sfx.select);
    });

    // ---------------------------------------------------------------- Achievements
    const ACH = {
        start:    ['Pressed start', 'Began a new game'],
        files:    ['Save scummer', 'Loaded every save file'],
        rack:     ['Rack inspector', 'Looked at every machine in the rack'],
        lore:     ['Lore hunter', 'Read a full quest page'],
        explorer: ['Explorer', 'Reached the end of the map'],
        channel:  ['Opened a channel', 'Copied the email address'],
        konami:   ['Old school', 'Entered the code'],
        respawn:  ['Respawned', 'Got lost and came back'],
        hidden:   ['Hidden hardware', 'Found the machine that is not in the rack'],
        cable:    ['Cable management', 'Ate 25 packets in Packet Snake'],
        halfrack: ['Half rack', 'Stacked 21U in Rack & Stack'],
        zerobugs: ['Zero known bugs', 'Cleared a board in Bug Sweep'],
        hardened: ['Nothing listening', 'Closed every port in Firewall'],
        roundtrip: ['Round trip', 'Beat the host in Ping'],
        warmcache: ['Warm cache', 'Filled Cache Hit with 10 misses or fewer'],
        ratelimited: ['Rate limited', 'Cleared wave 3 in Rate Limit'],
        greenbuild: ['Green build', 'Ran 1000 m in CI Runner'],
        rootshell: ['Root shell', 'Typed 35 WPM at 95% accuracy in Root Shell'],
        topshelf: ['Top shelf', 'Reached the top of every floor in Cable Tray'],
        swarmed:  ['Swarm cleared', 'Cleared wave 5 in Swarm'],
        shipped:  ['Shipped it', 'Beat the monolith at the end of Hotfix'],
        sysadmin: ['Root access', 'Beat the Root council in Daemons'],
    };
    const got = new Set(store.get('ach', []).filter(id => ACH[id]));

    // Skins unlock at achievement counts; Handheld comes from the Konami code.
    const SKINS = {
        default: { name: 'Phosphor', need: 0 },
        amber:   { name: 'Amber', need: 3 },
        neon:    { name: 'Neon district', need: 6 },
        visor:   { name: 'Visor', need: 12 },
        dmg:     { name: 'Handheld', need: 'konami' },
    };
    const skinOpen = id => { const n = SKINS[id].need; return n === 'konami' ? got.has('konami') : got.size >= n; };
    // The arcade (its page and every game) stays locked until the Konami code is entered.
    const playOpen = () => got.has('konami');

    // Toasts queue up, so an achievement and the skin it unlocks both show.
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.innerHTML = '<span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg></span><span><small></small><strong></strong></span>';
    document.body.appendChild(toast);
    const queue = [];
    let showing = false;
    function notify(label, title) {
        queue.push([label, title]);
        if (!showing) next();
    }
    function next() {
        const item = queue.shift();
        if (!item) { showing = false; return; }
        showing = true;
        toast.querySelector('small').textContent = item[0];
        toast.querySelector('strong').textContent = item[1];
        toast.classList.add('show');
        sfx.trophy();
        setTimeout(() => { toast.classList.remove('show'); setTimeout(next, 400); }, 3400);
    }

    function applySkin(id) {
        const root = document.documentElement;
        [...root.classList].filter(c => c.startsWith('skin-')).forEach(c => root.classList.remove(c));
        if (id !== 'default') root.classList.add('skin-' + id);
        store.set('skin', id);
        renderSkins();
    }

    function renderSkins() {
        const box = document.querySelector('[data-skins]');
        if (!box) return;
        const current = store.get('skin', 'default');
        box.innerHTML = Object.entries(SKINS).map(([id, s]) => {
            const open = skinOpen(id);
            const need = s.need === 'konami' ? 'Secret' : `${s.need} achievements`;
            return `<button class="skin" data-skin="${id}" ${open ? '' : 'disabled'} aria-pressed="${current === id}">
                <span class="swatch swatch-${id}" aria-hidden="true"></span>
                <span class="skin-name">${open ? s.name : 'Locked'}</span>
                <span class="skin-need">${open ? (current === id ? 'Equipped' : 'Equip') : need}</span></button>`;
        }).join('');
        box.querySelectorAll('[data-skin]:not([disabled])').forEach(b => b.addEventListener('click', () => { applySkin(b.dataset.skin); sfx.select(); }));
    }

    function render() {
        document.querySelectorAll('[data-ach-count]').forEach(el => el.textContent = `${got.size}/${Object.keys(ACH).length}`);
        document.querySelectorAll('[data-play-link]').forEach(el => { el.hidden = !playOpen(); });
        renderSkins();
        const list = document.querySelector('[data-ach-list]');
        if (!list) return;
        // Earned ones get a row each; the rest share one compact strip so the list stays short.
        const hidden = Object.keys(ACH).filter(id => !got.has(id)).length;
        list.innerHTML = Object.entries(ACH).filter(([id]) => got.has(id)).map(([, [t, d]]) =>
            `<li class="got"><span class="ico" aria-hidden="true">★</span><span><span class="t">${t}</span><br><span class="d">${d}</span></span></li>`
        ).join('') + (hidden ? `<li class="ach-locked"><span class="ach-tiles" aria-hidden="true">${'<i></i>'.repeat(hidden)}</span><span class="d">${hidden} still hidden</span></li>` : '');
    }

    function unlock(id) {
        if (!ACH[id] || got.has(id)) return;
        const skinsBefore = Object.keys(SKINS).filter(skinOpen);
        got.add(id);
        store.set('ach', [...got]);
        notify('Achievement unlocked', ACH[id][0]);
        Object.keys(SKINS).filter(k => skinOpen(k) && !skinsBefore.includes(k)).forEach(k => notify('Skin unlocked', SKINS[k].name));
        render();
    }
    window.cwUnlock = unlock;
    render();

    document.querySelectorAll('[data-unlock]').forEach(el =>
        el.addEventListener('click', () => unlock(el.dataset.unlock)));

    // ---------------------------------------------------------------- Konami code
    // In a game: a cheat for that game. Anywhere else: the Handheld skin and the way into the arcade.
    const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    const recent = [];
    // How much of the code the latest presses match, for the lock screen's progress lights.
    const progress = () => {
        for (let n = Math.min(recent.length, code.length); n > 0; n--)
            if (recent.slice(-n).join() === code.slice(0, n).join()) return n;
        return 0;
    };
    function press(key) {
        recent.push(key);
        if (recent.length > code.length) recent.shift();
        const n = progress();
        document.querySelectorAll('[data-code-light]').forEach((el, i) => el.classList.toggle('on', i < n));
        if (n === code.length) { recent.length = 0; konami(); }
    }
    document.addEventListener('keydown', e => {
        // Held keys repeat and modifiers fire their own events; neither should break the sequence.
        if (e.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'].includes(e.key)) return;
        if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
        if (e.target.closest?.('[data-pad]') && (e.key === 'Enter' || e.key === ' ')) return; // the click handles it
        press(e.code === 'KeyB' ? 'b' : e.code === 'KeyA' ? 'a' : e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });

    // ---------------------------------------------------------------- Arcade lock
    // Game pages show a locked cabinet instead, with a pad for touch screens.
    // The pre-paint script in vite.config.js sets .arcade-locked so nothing flashes.
    const gated = document.querySelector('main.game-page');
    const root = document.documentElement;
    if (!gated) root.classList.remove('arcade-locked');
    else if (!playOpen()) {
        root.classList.add('arcade-locked');
        const lock = document.createElement('section');
        lock.className = 'arcade-lock';
        const keys = [['ArrowUp', '\u2191', 'Up'], ['ArrowDown', '\u2193', 'Down'], ['ArrowLeft', '\u2190', 'Left'], ['ArrowRight', '\u2192', 'Right'], ['b', 'B', 'B'], ['a', 'A', 'A']];
        lock.innerHTML = `<p class="speaker">Insert coin</p>
            <h1>The arcade is locked</h1>
            <p>Fifteen games about servers, bugs and botnets are behind this door. The oldest cheat code in gaming opens it. Type it on any page, or tap it in below.</p>
            <div class="code-lights" aria-hidden="true">${code.map(() => '<span data-code-light></span>').join('')}</div>
            <div class="code-pad" role="group" aria-label="Code pad">${keys.map(([k, label, name]) =>
                `<button type="button" class="pad-key${k.length === 1 ? ' pad-ab' : ''}${k === 'b' ? ' pad-gap' : ''}" data-pad="${k}" aria-label="${name}">${label}</button>`).join('')}</div>
            <a class="link-quiet" href="/">\u25c2 Back to the title screen</a>`;
        gated.prepend(lock);
        lock.querySelectorAll('[data-pad]').forEach(b => b.addEventListener('click', () => { sfx.move(); press(b.dataset.pad); }));
    }
    function openArcade() {
        root.classList.remove('arcade-locked');
        document.querySelector('.arcade-lock')?.remove();
        notify('Arcade unlocked', 'Fifteen games, and the code is a cheat in each');
        document.dispatchEvent(new Event('cw:arcade-open'));
    }

    let cheatDialog;
    function konami() {
        const wasLocked = root.classList.contains('arcade-locked');
        unlock('konami');
        sfx.select();
        if (wasLocked) { openArcade(); return; }
        const ev = new CustomEvent('cw:konami', { cancelable: true, detail: {} });
        if (!document.dispatchEvent(ev)) { notify('Cheat on', ev.detail.label); return; }
        const on = store.get('skin', 'default') !== 'dmg';
        applySkin(on ? 'dmg' : 'default');
        if (!cheatDialog) {
            cheatDialog = document.createElement('dialog');
            cheatDialog.className = 'cheat-dialog';
            cheatDialog.setAttribute('aria-labelledby', 'cheat-title');
            cheatDialog.innerHTML = `<p class="speaker">Code accepted</p>
                <h2 id="cheat-title">The arcade is open</h2>
                <p data-cheat-body></p>
                <div class="cheat-actions"><a class="btn-start" href="/arcade.html" data-sfx>Enter the arcade</a>
                <button class="link-quiet" type="button" data-cheat-close>Stay here</button></div>`;
            document.body.appendChild(cheatDialog);
            cheatDialog.querySelector('[data-cheat-close]').addEventListener('click', () => cheatDialog.close());
            cheatDialog.addEventListener('click', e => { if (e.target === cheatDialog) cheatDialog.close(); });
        }
        cheatDialog.querySelector('[data-cheat-body]').textContent = (on
            ? 'Handheld skin on. Enter the code again to switch it off.'
            : 'Handheld skin off. Enter the code again to bring it back.')
            + ' Fifteen games are waiting, and the code works as a cheat inside each one.';
        if (!cheatDialog.open) cheatDialog.showModal();
        cheatDialog.querySelector('.btn-start').focus();
    }

    // ---------------------------------------------------------------- Mobile menu
    const nav = document.querySelector('.nav');
    const menuBtn = document.querySelector('.nav-menu');
    if (nav && menuBtn) {
        menuBtn.addEventListener('click', () => {
            const open = nav.classList.toggle('open');
            menuBtn.setAttribute('aria-expanded', String(open));
        });
        nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => {
            nav.classList.remove('open');
            menuBtn.setAttribute('aria-expanded', 'false');
        }));
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && nav.classList.contains('open')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.focus(); }
        });
    }

    // Nav cursor follows the section in view
    // On other pages: the matching page link, or Quests for quest pages.
    const navLinks = [...document.querySelectorAll('.nav-links a')];
    const p = location.pathname;
    const here = p.startsWith('/quests/') ? '/#quests' : (p.startsWith('/games/')) ? '/arcade.html' : p;
    navLinks.forEach(a => a.classList.toggle('cursor', a.getAttribute('href') === here));

    const links = navLinks.filter(a => a.hash);
    const sections = links.map(a => document.getElementById(a.hash.slice(1))).filter(Boolean);
    if (sections.length && document.getElementById('start')) {
        const io = new IntersectionObserver(entries => {
            entries.forEach(en => {
                if (!en.isIntersecting) return;
                links.forEach(a => a.classList.toggle('cursor', a.hash === '#' + en.target.id));
                if (en.target.id === 'contact') unlock('explorer');
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        sections.forEach(s => io.observe(s));
    }

    // ---------------------------------------------------------------- File select
    const slots = [...document.querySelectorAll('.slot')];
    const panes = [...document.querySelectorAll('.file-detail')];
    if (slots.length) {
        const seen = new Set();
        function pick(i, focus) {
            slots.forEach((s, j) => { s.setAttribute('aria-pressed', String(i === j)); s.tabIndex = i === j ? 0 : -1; });
            panes.forEach((p, j) => p.hidden = i !== j);
            if (focus) slots[i].focus();
            seen.add(i);
            if (seen.size === slots.length) unlock('files');
        }
        slots.forEach((s, i) => {
            s.addEventListener('click', () => pick(i));
            s.addEventListener('keydown', e => {
                const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!d) return;
                e.preventDefault();
                sfx.move();
                pick((i + d + slots.length) % slots.length, true);
            });
        });
        pick(slots.findIndex(s => s.getAttribute('aria-pressed') === 'true'));
    }

    // ---------------------------------------------------------------- Copy email
    document.querySelectorAll('[data-copy]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const aside = btn.querySelector('.aside');
            try {
                await navigator.clipboard.writeText(btn.dataset.copy);
                if (aside) aside.textContent = 'Copied';
                unlock('channel');
            } catch {
                window.location.href = 'mailto:' + btn.dataset.copy;
            }
            setTimeout(() => { if (aside) aside.textContent = 'Click to copy'; }, 2000);
        });
    });

    // ---------------------------------------------------------------- Quest page: read to the end
    const endMark = document.querySelector('[data-quest-end]');
    if (endMark) {
        new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { unlock('lore'); o.disconnect(); } }).observe(endMark);
    }

    // ---------------------------------------------------------------- 404: any key respawns
    if (document.body.dataset.page === 'lost') {
        unlock('respawn');
        const home = () => { window.location.href = '/'; };
        setTimeout(() => {
            document.addEventListener('keydown', e => { if (!['Tab', 'Shift'].includes(e.key)) home(); });
            document.addEventListener('click', home);
        }, 600);
    }
})();
