// Builds the encrypted Filing Late asset list behind the code box on /quests/filing-late.html.
//
//   FL_CODE='your code' node scripts/filing-late.mjs ../filing-late
//
// Reads every data/**/*.tres in the game repo (plus its scenes, shaders and design docs),
// turns them into one JSON list, and encrypts it with the code (PBKDF2 -> AES-GCM).
// Only the ciphertext is written: public/vault/filing-late.json. The code is never stored.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { webcrypto as crypto } from 'node:crypto';
import { marked } from 'marked';

const repo = resolve(process.argv[2] || '../filing-late');
const code = process.env.FL_CODE;
if (!code || code.length < 8) { console.error('Set FL_CODE to the code (8+ characters).'); process.exit(1); }
if (!existsSync(join(repo, 'project.godot'))) { console.error(`Not a Godot project: ${repo}`); process.exit(1); }

// Only what git tracks, so local scratch files never leak in.
const tracked = execFileSync('git', ['-C', repo, 'ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const commit = execFileSync('git', ['-C', repo, 'log', '-1', '--format=%h %cs %s'], { encoding: 'utf8' }).trim();

// ---------------------------------------------------------------- .tres parser
// Values: "str", &"name", numbers, true/false, Color(...), Array[...]([...]),
// PackedStringArray(...), PackedColorArray(...), ExtResource("id"), SubResource("id").
function readValue(src, i) {
    let depth = 0, inStr = false, j = i;
    for (; j < src.length; j++) {
        const c = src[j];
        if (inStr) { if (c === '\\') j++; else if (c === '"') inStr = false; continue; }
        if (c === '"') inStr = true;
        else if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) depth--;
        else if (c === '\n' && depth === 0) break;
    }
    return [src.slice(i, j).trim(), j];
}

const hex = n => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0');
const toHex = (r, g, b) => `#${hex(r)}${hex(g)}${hex(b)}`;

function parseValue(v, ctx) {
    let m;
    if ((m = v.match(/^&?"((?:[^"\\]|\\.)*)"$/s))) return m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
    if (v === 'true' || v === 'false') return v === 'true';
    if (/^-?[\d.]+(e-?\d+)?$/.test(v)) return Number(v);
    if ((m = v.match(/^Vector3\(([^)]*)\)$/))) return m[1].split(',').map(x => +x).join(' × ') + ' m';
    if ((m = v.match(/^Color\(([^)]*)\)$/))) { const [r, g, b] = m[1].split(',').map(Number); return { color: toHex(r, g, b) }; }
    if ((m = v.match(/^PackedColorArray\(([^)]*)\)$/))) {
        const n = m[1].split(',').map(Number).filter(x => !Number.isNaN(x)), out = [];
        for (let k = 0; k + 3 < n.length + 1; k += 4) out.push({ color: toHex(n[k], n[k + 1], n[k + 2]) });
        return out;
    }
    if ((m = v.match(/^PackedStringArray\((.*)\)$/s))) return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]);
    if ((m = v.match(/^Array\[[^\]]*\]\(\[(.*)\]\)$/s)) || (m = v.match(/^\[(.*)\]$/s))) {
        const inner = m[1].trim();
        if (!inner) return [];
        return inner.split(/,\s*(?=&?"|ExtResource|SubResource|-?\d)/).map(x => parseValue(x.trim(), ctx));
    }
    if ((m = v.match(/^SubResource\("([^"]+)"\)$/))) return ctx.sub[m[1]] ?? null;
    if ((m = v.match(/^ExtResource\("([^"]+)"\)$/))) { const p = ctx.ext[m[1]]; return p ? basename(p).replace(/\.\w+$/, '') : null; }
    return v;
}

function parseTres(file) {
    const src = readFileSync(file, 'utf8');
    const ctx = { ext: {}, sub: {} };
    for (const m of src.matchAll(/\[ext_resource[^\]]*path="([^"]+)"[^\]]*id="([^"]+)"/g)) ctx.ext[m[2]] = m[1];
    const sections = src.split(/^\[/m).slice(1);
    let resource = {};
    for (const sec of sections) {
        const head = sec.slice(0, sec.indexOf(']'));
        const body = sec.slice(sec.indexOf(']') + 1);
        if (!/^(sub_resource|resource)\b/.test(head)) continue;
        const obj = {};
        let i = 0;
        while (i < body.length) {
            const m = /^([a-z_0-9]+) = /m.exec(body.slice(i));
            if (!m) break;
            const start = i + m.index + m[0].length;
            const [raw, end] = readValue(body, start);
            if (m[1] !== 'script') obj[m[1]] = parseValue(raw, ctx);
            i = end;
        }
        if (head.startsWith('sub_resource')) ctx.sub[head.match(/id="([^"]+)"/)[1]] = obj;
        else resource = obj;
    }
    return resource;
}

// ---------------------------------------------------------------- enums from the game's scripts
const ENUM = {
    plan: ['Humanoid', 'Quadruped', 'Bird', 'Blob', 'Ghost', 'Drone', 'Harvester', 'Vault', 'Form'],
    head: ['Box', 'Round', 'Big'],
    slot: ['Primary', 'Secondary', 'Specialty', 'Tool'],
    mode: ['Hitscan', 'Projectile', 'Charge beam', 'Cone blast', 'Flag view', 'Deploy turret', 'Rally'],
    rarity: ['Default', 'Common', 'Rare', 'Class'],
    shape: ['Capsule', 'Box', 'Sphere'],
    behavior: ['Chaser', 'Kiter', 'Charger', 'Flyer', 'Boss', 'Sniper', 'Bomber', 'Healer', 'Burrower', 'Shielder', 'Scanner'],
    tier: ['Common', 'Uncommon', 'Rare', 'Boss', 'Cursed', 'Equipment'],
};
const words = s => String(s).replace(/_/g, ' ');

// The look sub-resource is the art brief for a character: body plan, colours, hat, extras.
function look(l = {}) {
    if (!l || typeof l !== 'object') return {};
    const out = { facts: [], colors: [] };
    out.facts.push(['Body', ENUM.plan[l.plan ?? 0]]);
    if (l.head != null) out.facts.push(['Head', ENUM.head[l.head]]);
    if (l.hat) out.facts.push(['Hat', words(l.hat)]);
    if (l.extras?.length) out.facts.push(['Extras', l.extras.map(words).join(', ')]);
    if (l.height && l.height !== 1) out.facts.push(['Height', `×${l.height}`]);
    if (l.bulk && l.bulk !== 1) out.facts.push(['Bulk', `×${l.bulk}`]);
    for (const k of ['suit', 'shirt', 'skin', 'hair', 'accent', 'trousers']) if (l[k]?.color) out.colors.push([k, l[k].color]);
    return out;
}
const colorsOf = (r, keys) => keys.filter(k => r[k]?.color).map(k => [words(k.replace(/_color$/, '')), r[k].color]);
const fact = (label, v) => (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) ? null : [label, Array.isArray(v) ? v.map(words).join(', ') : String(v)];

function load(dir) {
    return tracked.filter(f => f.startsWith(`data/${dir}/`) && f.endsWith('.tres'))
        .map(f => ({ file: f, ...parseTres(join(repo, f)) }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.display_name ?? a.id).localeCompare(String(b.display_name ?? b.id)));
}

const entry = (r, desc, facts = [], colors = [], extra = {}) => ({
    id: String(r.id ?? basename(r.file, '.tres')),
    name: r.display_name ?? words(r.id ?? basename(r.file, '.tres')),
    desc: Array.isArray(desc) ? desc.filter(Boolean) : [desc].filter(Boolean),
    facts: facts.filter(Boolean), colors, file: r.file, ...extra,
});

// ---------------------------------------------------------------- categories
const stages = load('stages');
const sections = [];

sections.push({ id: 'maps', title: 'Maps', note: 'Stages, in schedule order', items: stages.map(r => entry(r, [r.setting, r.task_name && `Objective: ${r.task_name}`], [
    fact('Schedule', r.schedule), fact('Landmark', r.landmark && words(r.landmark)), fact('Boss', r.boss && words(r.boss)),
    fact('Floor / wall / ceiling', [r.floor_texture, r.wall_texture, r.ceiling_texture].filter(Boolean).map(words).join(' / ')),
    fact('Trim', r.trim_texture && words(r.trim_texture)), fact('Props', r.prop_kinds), fact('Room shapes', r.room_shapes),
    fact('Task item', r.task_item), fact('Signs', r.sign_words?.join(' · ')), fact('Indoors', r.indoors ? 'yes' : undefined),
], [...colorsOf(r, ['floor_color', 'wall_color', 'trim_color', 'accent_color', 'sky_color', 'ambient_color', 'fog_color', 'sun_color']),
    ...(r.prop_colors || []).map((c, i) => [`prop ${i + 1}`, c.color])])) });

sections.push({ id: 'variants', title: 'Stage variants', note: 'Modifiers a stage can roll', items: load('stage_variants').map(r => entry(r, r.description)) });

sections.push({ id: 'classes', title: 'Classes', note: 'Playable characters', items: load('classes').map(r => {
    const l = look(r.look);
    return entry(r, [r.tagline, r.movement_note], [...l.facts, fact('Secondary', r.secondary && words(r.secondary)), fact('Specialty', r.specialty && words(r.specialty))],
        [...colorsOf(r, ['color']).map(([, c]) => ['class', c]), ...l.colors]);
}) });

const BEHAVIOR_NOTE = r => [r.summon_count && `summons ${r.summon_count}`, r.split_into && `splits into ${r.split_count ?? 2} ${words(r.split_into)}`, r.charge_range && 'charges', r.ring_count && `fires rings of ${r.ring_count}`, r.burst_count && `bursts of ${r.burst_count}`, r.hover_height && 'hovers'].filter(Boolean).join(', ');
sections.push({ id: 'enemies', title: 'Enemies', note: 'Bosses are the stages’ boss ids', items: load('enemies').map(r => {
    const l = look(r.look);
    const bossOf = stages.filter(s => s.boss === r.id).map(s => s.display_name);
    return entry(r, [bossOf.length && `Boss of ${bossOf.join(', ')}`, BEHAVIOR_NOTE(r) && `Moves: ${BEHAVIOR_NOTE(r)}`], [
        fact('Behavior', ENUM.behavior[r.behavior ?? 0]), ...l.facts, fact('Size', r.size && `×${r.size}`), fact('Health', r.max_health), fact('Shape', r.shape != null ? ENUM.shape[r.shape] : undefined),
        fact('Beak', r.has_beak ? 'yes' : undefined), fact('Horns', r.has_horns ? 'yes' : undefined), fact('Hat', r.has_hat && !l.facts.some(f => f[0] === 'Hat') ? 'yes' : undefined),
    ], [...colorsOf(r, ['body_color', 'head_color', 'projectile_color']), ...l.colors], { boss: bossOf.length > 0 });
}) });

sections.push({ id: 'elites', title: 'Elite affixes', note: 'Tints and auras on elite enemies', items: load('elites').map(r => entry(r, null, [fact('From stage', r.min_stage), fact('Radius', r.radius)], colorsOf(r, ['color']))) });

sections.push({ id: 'weapons', title: 'Weapons', note: 'Grouped by slot', items: load('weapons').sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)).map(r => entry(r, [r.flavor, r.grade_perk && `Perk: ${r.grade_perk}`], [
    fact('Slot', ENUM.slot[r.slot ?? 0]), fact('Fires', ENUM.mode[r.mode ?? 0]), fact('Rarity', ENUM.rarity[r.rarity ?? 1]),
    fact('Model size', r.model_size), fact('Price', r.price),
], colorsOf(r, ['color']))) });

sections.push({ id: 'items', title: 'Items', note: 'Grouped by tier', items: load('items').sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0)).map(r => entry(r, [r.pickup_text, r.description], [fact('Tier', ENUM.tier[r.tier ?? 0]), fact('Effect', r.effect && words(r.effect))])) });

sections.push({ id: 'sets', title: 'Item sets', note: 'Synergies', items: load('item_sets').map(r => entry(r, r.description, [fact('Items', r.items)])) });
sections.push({ id: 'upgrades', title: 'Team upgrades', note: 'The benefits wall', items: load('team_upgrades').map(r => entry(r, r.description, [fact('Max level', r.max_level)], colorsOf(r, ['color']))) });
sections.push({ id: 'statuses', title: 'Filing statuses', note: 'Difficulty', items: load('filing_statuses').map(r => entry(r, r.description, [], colorsOf(r, ['color']))) });
sections.push({ id: 'modes', title: 'Game modes', items: load('modes').map(r => entry(r, r.description)) });

// Things to model or texture that only appear as names inside the stages.
const uniq = key => [...new Set(stages.flatMap(s => [].concat(s[key] ?? [])).filter(Boolean))].sort();
sections.push({ id: 'props', title: 'Props and textures', note: 'Collected from every stage', items: [
    { id: 'props', name: 'Props', desc: [], facts: [['', uniq('prop_kinds').map(words).join(', ')]], colors: [] },
    { id: 'landmarks', name: 'Landmarks', desc: [], facts: [['', uniq('landmark').map(words).join(', ')]], colors: [] },
    { id: 'textures', name: 'Textures', desc: [], facts: [['', [...new Set(['floor_texture', 'wall_texture', 'ceiling_texture', 'trim_texture'].flatMap(k => uniq(k)))].map(words).join(', ')]], colors: [] },
    { id: 'rooms', name: 'Room shapes', desc: [], facts: [['', uniq('room_shapes').map(words).join(', ')]], colors: [] },
    { id: 'task-items', name: 'Task items', desc: [], facts: [['', uniq('task_item').map(words).join(', ')]], colors: [] },
] });

const visual = load('visual')[0] || {};
sections.push({ id: 'files', title: 'Scenes and shaders', note: 'Tracked .tscn and .gdshader files', items: [
    { id: 'scenes', name: 'Scenes', desc: [], facts: tracked.filter(f => f.endsWith('.tscn')).map(f => ['', f]), colors: [] },
    { id: 'shaders', name: 'Shaders', desc: [], facts: tracked.filter(f => f.endsWith('.gdshader')).map(f => ['', f]), colors: [] },
    { id: 'look', name: 'PS1 look settings', desc: [], facts: [fact('Pixel height', visual.pixel_height), fact('Colour levels', visual.color_levels), fact('Dither', visual.dither), fact('Vertex snap', visual.vertex_snap)].filter(Boolean), colors: [] },
] });

const docs = ['content-models.md', 'ui-direction.md']
    .filter(d => tracked.includes(`docs/${d}`))
    .map(d => ({ id: d.replace('.md', ''), title: readFileSync(join(repo, 'docs', d), 'utf8').match(/^# (.+)$/m)?.[1] ?? d, html: marked.parse(readFileSync(join(repo, 'docs', d), 'utf8')) }));

const data = { commit, built: new Date().toISOString().slice(0, 10), sections, docs };
if (process.env.FL_DUMP) writeFileSync(process.env.FL_DUMP, JSON.stringify(data, null, 1)); // plain copy for checking, keep it out of the repo

// ---------------------------------------------------------------- encrypt
const ITER = 600000;
const b64 = buf => Buffer.from(buf).toString('base64');
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data)));

const out = resolve(import.meta.dirname, '../public/vault/filing-late.json');
mkdirSync(resolve(out, '..'), { recursive: true });
writeFileSync(out, JSON.stringify({ v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) }));
const count = sections.reduce((n, s) => n + s.items.length, 0);
console.log(`Encrypted ${count} entries in ${sections.length} sections (+${docs.length} docs) from ${commit} -> public/vault/filing-late.json`);
