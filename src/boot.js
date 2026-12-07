// Boot screen for the rack: a nod to the handheld startup logo. The letters of
// the word drop in behind a sweeping blob, a gold wave runs through every
// letter, a chime plays (if sound is on), then it fades to the 3D rack once
// that has loaded.
// Once per browser session; skipped for reduced motion; any tap or key skips it.

// force: play even if already seen or reduced motion is on (the preview page uses it).
// ready: the rack is already on screen, so don't wait for it.
const WORD = 'CAMP.DEV';
const MARK = 'camptwright.github.io';

export function boot(stage, { force = false, ready: isReady = false } = {}) {
    if (!stage) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let seen = false;
    try { seen = sessionStorage.getItem('cw.booted') === '1'; } catch {}
    if (!force && (reduced || seen)) return;
    try { sessionStorage.setItem('cw.booted', '1'); } catch {}
    stage.querySelector('.boot')?.remove();
    const letters = [...WORD].map((ch, i) => (ch === ' ' ? '<span class="sp"> </span>' : `<span style="--i:${i}">${ch}</span>`)).join('');
    const el = document.createElement('div');
    el.className = 'boot';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="boot-logo"><span class="boot-blob"></span><div class="boot-word">${letters}</div></div>
        <p class="boot-mark">${MARK}</p><p class="boot-wait">Loading rack</p>`;
    stage.appendChild(el);

    let ready = isReady, timeUp = false, done = false;
    const timers = [];
    const finish = () => {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout);
        el.classList.add('out');
        setTimeout(() => el.remove(), 450);
    };
    const check = () => { if (ready && timeUp) finish(); else if (timeUp) el.classList.add('waiting'); };
    stage.addEventListener('rack-ready', () => { ready = true; check(); }, { once: true });
    timers.push(setTimeout(() => window.cwSfx?.boot?.(), 1750));
    timers.push(setTimeout(() => { timeUp = true; check(); }, 2900));
    timers.push(setTimeout(() => { ready = true; check(); }, 8000)); // never hold the page hostage
    el.addEventListener('pointerdown', finish);
    stage.addEventListener('keydown', finish, { once: true });
}
