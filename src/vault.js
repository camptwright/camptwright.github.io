// The Filing Late studio list: an encrypted JSON file (scripts/filing-late.mjs) that only opens
// with the right code. The code derives the AES key in the browser; nothing is sent anywhere.
const SRC = '/vault/filing-late.json';
const KEEP = 'cw.fl';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

async function open(code) {
    const box = await fetch(SRC, { cache: 'no-store' }).then(r => r.json());
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: bytes(box.salt), iterations: box.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.iv) }, key, bytes(box.ct)); // throws on a wrong code
    return JSON.parse(new TextDecoder().decode(plain));
}

function item(it) {
    const facts = it.facts.map(([k, v]) => k ? `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>` : `<dd class="wide">${esc(v)}</dd>`).join('');
    const colors = it.colors.map(([k, c]) => `<span class="swatch-chip"><i style="background:${esc(c)}"></i>${esc(k)} <code>${esc(c)}</code></span>`).join('');
    return `<article class="asset" data-search="${esc([it.name, it.id, ...it.desc, ...it.facts.flat()].join(' ').toLowerCase())}">
        <h4>${esc(it.name)}${it.boss ? ' <span class="asset-tag">Boss</span>' : ''}</h4>
        ${it.desc.map(d => `<p>${esc(d)}</p>`).join('')}
        ${facts ? `<dl>${facts}</dl>` : ''}
        ${colors ? `<div class="swatch-row">${colors}</div>` : ''}
        ${it.file ? `<p class="asset-file">${esc(it.file)}</p>` : ''}
    </article>`;
}

function render(out, data, lock) {
    const total = data.sections.reduce((n, s) => n + s.items.length, 0);
    out.innerHTML = `
        <div class="vault-head">
            <p class="small-note">${total} entries from <code>${esc(data.commit)}</code>, built ${esc(data.built)}</p>
            <button class="chip-btn" type="button" data-vault-lock>Lock</button>
        </div>
        <input class="vault-filter" type="search" placeholder="Filter" aria-label="Filter assets" data-vault-filter>
        <nav class="vault-jump" aria-label="Asset sections">${data.sections.map(s => `<a href="#fl-${s.id}">${esc(s.title)} <span>${s.items.length}</span></a>`).join('')}${data.docs.map(d => `<a href="#fl-doc-${d.id}">${esc(d.title)}</a>`).join('')}</nav>
        ${data.sections.map(s => `<section class="vault-section" id="fl-${s.id}">
            <h3>${esc(s.title)}${s.note ? ` <span>${esc(s.note)}</span>` : ''}</h3>
            <div class="asset-grid">${s.items.map(item).join('')}</div>
        </section>`).join('')}
        ${data.docs.map(d => `<details class="vault-doc" id="fl-doc-${d.id}"><summary>${esc(d.title)}</summary><div class="post">${d.html}</div></details>`).join('')}`;

    const filter = out.querySelector('[data-vault-filter]');
    filter.addEventListener('input', () => {
        const q = filter.value.trim().toLowerCase();
        out.querySelectorAll('.vault-section').forEach(sec => {
            let shown = 0;
            sec.querySelectorAll('.asset').forEach(a => { const hit = !q || a.dataset.search.includes(q); a.hidden = !hit; shown += hit; });
            sec.hidden = !shown;
        });
    });
    out.querySelector('[data-vault-lock]').addEventListener('click', lock);
}

export function start(root) {
    const form = root.querySelector('[data-vault-form]');
    const input = form.querySelector('input');
    const msg = root.querySelector('[data-vault-msg]');
    const out = root.querySelector('[data-vault-out]');

    const lock = () => {
        localStorage.removeItem(KEEP);
        out.hidden = true; out.innerHTML = '';
        form.hidden = false; input.value = ''; msg.textContent = '';
    };

    async function tryCode(code, quiet) {
        msg.textContent = quiet ? '' : 'Checking…';
        try {
            const data = await open(code);
            localStorage.setItem(KEEP, code);
            form.hidden = true; msg.textContent = '';
            render(out, data, lock);
            out.hidden = false;
        } catch {
            if (quiet) { localStorage.removeItem(KEEP); return; }
            msg.textContent = 'That code doesn’t open it.';
            input.select();
        }
    }

    form.addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) tryCode(input.value, false); });
    const saved = localStorage.getItem(KEEP);
    if (saved) tryCode(saved, true);
}
