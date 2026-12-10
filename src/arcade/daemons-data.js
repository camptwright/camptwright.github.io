// Daemons game data: types, moves, species, items and music. All original: species
// are named after Unix daemons and processes, and their sprites are generated from
// those names (see daemons-art.js).

export const TYPES = ['BASE', 'NET', 'DISK', 'CPU', 'MEM', 'POWER', 'COOL', 'CRYPT', 'GLITCH', 'KERNEL'];
export const TYPE_COLOR = {
    BASE: '#a39d8f', NET: '#6fae7a', DISK: '#c99a4c', CPU: '#cf6a4f', MEM: '#9283c9',
    POWER: '#d9c34f', COOL: '#5ea3c4', CRYPT: '#4fa39a', GLITCH: '#b86aa4', KERNEL: '#b0836a',
};
// Attacking type: [super effective against], [not very effective against], [no effect on]
const CHART = {
    BASE: [[], ['DISK'], ['GLITCH']],
    NET: [['CPU', 'CRYPT'], ['NET', 'DISK', 'COOL'], []],
    DISK: [['NET', 'POWER'], ['DISK', 'MEM'], []],
    CPU: [['DISK', 'MEM'], ['CPU', 'COOL', 'KERNEL'], []],
    MEM: [['GLITCH', 'CRYPT'], ['MEM', 'CPU'], []],
    POWER: [['NET', 'COOL'], ['POWER', 'KERNEL'], ['DISK']],
    COOL: [['CPU', 'DISK'], ['COOL', 'MEM', 'KERNEL'], []],
    CRYPT: [['GLITCH', 'KERNEL'], ['CRYPT', 'POWER'], []],
    GLITCH: [['MEM', 'GLITCH'], ['CRYPT'], ['BASE']],
    KERNEL: [['KERNEL', 'BASE'], ['DISK', 'CRYPT'], []],
};
export const eff = (mt, ts) => ts.reduce((m, t) => m * (CHART[mt][0].includes(t) ? 2 : CHART[mt][1].includes(t) ? 0.5 : CHART[mt][2].includes(t) ? 0 : 1), 1);

// name: [type, power, accuracy, pp, effect, chance %]
// Effects: hot/leak/throt/hung inflict a status; atk-1 etc. lower the target;
// +atk1 etc. raise the user; heal, drain, recoil, prio, multi, crit, lvl (damage = level).
export const MOVES = {
    Signal: ['BASE', 40, 100, 35], Interrupt: ['BASE', 40, 100, 30, 'prio'], Retry: ['BASE', 18, 90, 20, 'multi'],
    Glare: ['BASE', 0, 100, 30, 'atk-1'], Harden: ['BASE', 0, 100, 30, '+def1'], Escalate: ['BASE', 0, 100, 20, '+atk2'],
    Restart: ['BASE', 0, 100, 10, 'heal'], 'Hard reset': ['BASE', 120, 100, 5, 'recoil'], Thrash: ['BASE', 50, 100, 0, 'recoil'],
    Ping: ['NET', 40, 100, 30], Latency: ['NET', 0, 95, 20, 'spd-2'], 'Packet storm': ['NET', 65, 95, 20],
    'Trace route': ['NET', 1, 100, 15, 'lvl'], Flood: ['NET', 90, 90, 10], Broadcast: ['NET', 110, 75, 5],
    Seek: ['DISK', 40, 100, 30], Defrag: ['DISK', 0, 100, 20, '+def2'], 'Write burst': ['DISK', 65, 95, 20],
    'Bad sector': ['DISK', 75, 90, 15, 'acc-1', 30], 'Head crash': ['DISK', 100, 85, 10, 'recoil'],
    Fork: ['CPU', 40, 100, 30], Overclock: ['CPU', 0, 100, 20, '+atk1spd1'], 'Spin loop': ['CPU', 65, 95, 20, 'hot', 10],
    'Thermal spike': ['CPU', 90, 100, 15, 'hot', 10], 'Fork bomb': ['CPU', 120, 85, 5, 'recoil'],
    'Cache hit': ['MEM', 40, 100, 30, 'prio'], 'Memory leak': ['MEM', 0, 90, 20, 'leak', 100], 'Page fault': ['MEM', 60, 100, 20, 'hung', 10],
    'Swap in': ['MEM', 60, 100, 15, 'drain'], 'Garbage collect': ['MEM', 0, 100, 10, 'heal'], 'Heap overflow': ['MEM', 90, 90, 10],
    Spark: ['POWER', 40, 100, 30, 'throt', 10], Brownout: ['POWER', 0, 90, 20, 'throt', 100],
    Surge: ['POWER', 90, 100, 15, 'throt', 10], 'Arc flash': ['POWER', 110, 70, 5, 'throt', 30],
    Chill: ['COOL', 40, 100, 30], Fog: ['COOL', 0, 100, 20, 'acc-1'], 'Coolant jet': ['COOL', 65, 100, 20],
    'Flash freeze': ['COOL', 90, 90, 10, 'hung', 10],
    Hash: ['CRYPT', 50, 100, 25], Lockout: ['CRYPT', 0, 90, 20, 'atk-2'], Salt: ['CRYPT', 60, 100, 20, 'def-1', 20],
    Encrypt: ['CRYPT', 75, 100, 15, 'crit'], 'Zero day': ['CRYPT', 100, 90, 10, 'crit'],
    Flicker: ['GLITCH', 40, 100, 30, 'acc-1', 20], 'Race condition': ['GLITCH', 60, 100, 20, 'prio'],
    Bitflip: ['GLITCH', 70, 100, 15, 'hung', 10], Segfault: ['GLITCH', 95, 100, 10],
    Syscall: ['KERNEL', 60, 100, 25], 'Kernel lock': ['KERNEL', 0, 75, 15, 'hung', 100],
    'Interrupt storm': ['KERNEL', 80, 100, 15], Panic: ['KERNEL', 120, 90, 5, 'recoil'],
};
// Each type's moves, in the order a daemon learns them.
const LEARN = {
    BASE: ['Signal', 'Glare', 'Retry', 'Interrupt', 'Harden', 'Escalate', 'Restart', 'Hard reset'],
    NET: ['Ping', 'Latency', 'Packet storm', 'Trace route', 'Flood', 'Broadcast'],
    DISK: ['Seek', 'Defrag', 'Write burst', 'Bad sector', 'Head crash'],
    CPU: ['Fork', 'Overclock', 'Spin loop', 'Thermal spike', 'Fork bomb'],
    MEM: ['Cache hit', 'Memory leak', 'Page fault', 'Swap in', 'Garbage collect', 'Heap overflow'],
    POWER: ['Spark', 'Brownout', 'Surge', 'Arc flash'],
    COOL: ['Chill', 'Fog', 'Coolant jet', 'Flash freeze'],
    CRYPT: ['Hash', 'Lockout', 'Salt', 'Encrypt', 'Zero day'],
    GLITCH: ['Flicker', 'Race condition', 'Bitflip', 'Segfault'],
    KERNEL: ['Syscall', 'Kernel lock', 'Interrupt storm', 'Panic'],
};

// name: [types, hp, attack, defence, speed, catch rate, 'evolves@level', registry entry]
export const SPECIES = {
    cron: ['CPU', 45, 52, 43, 65, 45, 'crond@16', 'Wakes on the minute, every minute. Gets cranky when a job overruns.'],
    crond: ['CPU', 58, 64, 58, 80, 45, 'anacron@36', 'Keeps a long table of chores. Its tail flickers on every tick.'],
    anacron: ['CPU/KERNEL', 78, 84, 78, 100, 45, '', 'Catches up on every job it missed while the power was out.'],
    dd: ['DISK', 50, 49, 59, 45, 45, 'rsyncd@16', 'Copies anything byte for byte. Point it the wrong way and it wipes a drive.'],
    rsyncd: ['DISK', 60, 62, 73, 60, 45, 'zfsd@36', 'Only sends what changed, so it never wastes a move.'],
    zfsd: ['DISK/MEM', 80, 82, 100, 80, 45, '', 'Checksums every block it touches. Nothing rots on its watch.'],
    inetd: ['NET', 44, 48, 50, 63, 45, 'sshd@16', 'Listens on every port at once and wakes whoever is needed.'],
    sshd: ['NET', 59, 63, 65, 78, 45, 'tunneld@36', 'Lets in only those who hold the right key.'],
    tunneld: ['NET/CRYPT', 79, 83, 85, 98, 45, '', 'Digs encrypted tunnels between racks too far apart to see.'],
    pingd: ['NET/BASE', 40, 45, 40, 56, 255, 'traced@18', 'Chirps once a second. If nothing chirps back, it panics.'],
    traced: ['NET/BASE', 63, 60, 55, 71, 120, 'routed@36', 'Follows every hop and remembers the slow ones.'],
    routed: ['NET/BASE', 83, 80, 75, 101, 45, '', 'Knows the shortest way to anywhere. Rarely shares it.'],
    tty: ['BASE', 30, 56, 35, 72, 255, 'getty@20', 'Small and quick. Found in every room with a keyboard.'],
    getty: ['BASE', 55, 81, 60, 97, 127, '', 'Waits by the login prompt, gnawing on stray keystrokes.'],
    logd: ['BASE', 45, 40, 45, 40, 190, 'syslogd@22', 'Writes down everything it hears. Its notes fill whole disks.'],
    syslogd: ['BASE/MEM', 75, 65, 70, 55, 90, '', 'Keeps every line ever written. The old ones it compresses and hoards.'],
    malloc: ['MEM', 45, 50, 45, 55, 190, 'mmap@24', 'Grabs any free byte it finds and rarely gives it back.'],
    mmap: ['MEM', 70, 75, 70, 80, 90, '', 'Maps whole files into its head and reads them in one go.'],
    swapd: ['MEM/DISK', 80, 45, 75, 25, 75, '', 'Slow and heavy. Carries what the others cannot hold.'],
    upsd: ['POWER', 40, 45, 35, 60, 190, 'apcupsd@26', 'Hums softly. Its battery lasts exactly long enough.'],
    apcupsd: ['POWER', 60, 75, 55, 95, 75, '', 'Shuts every rack down cleanly before the lights go out.'],
    acpid: ['POWER/KERNEL', 55, 65, 65, 70, 90, '', 'Feels every button press and lid close in the building.'],
    fand: ['COOL', 45, 40, 45, 70, 190, 'thermald@26', 'Spins faster when nervous. Its whir is the room’s heartbeat.'],
    thermald: ['COOL', 70, 70, 75, 90, 75, '', 'Reads every sensor and keeps the whole aisle cold.'],
    hvacd: ['COOL/BASE', 85, 60, 75, 30, 60, '', 'A slow giant that breathes cold air. Racks huddle near it.'],
    keyd: ['CRYPT', 40, 50, 50, 45, 120, 'certd@25', 'Holds one secret and guards it with its life.'],
    certd: ['CRYPT', 60, 70, 80, 60, 75, 'pkid@40', 'Signs things to prove they are real. Expires if ignored.'],
    pkid: ['CRYPT/KERNEL', 80, 90, 100, 75, 45, '', 'Vouches for every key in the building. Nobody vouches for it.'],
    zombie: ['GLITCH', 30, 35, 30, 80, 190, 'orphan@25', 'Finished long ago but never left the process table.'],
    orphan: ['GLITCH', 45, 50, 45, 95, 90, 'reaperd@38', 'Lost its parent and wanders the tree looking for one.'],
    reaperd: ['GLITCH/KERNEL', 60, 75, 60, 110, 45, '', 'Adopts every orphan and quietly puts them to rest.'],
    kthreadd: ['KERNEL', 41, 64, 45, 50, 45, 'kswapd@30', 'The first thread. Every kernel worker hatched from it.'],
    kswapd: ['KERNEL/MEM', 61, 84, 65, 70, 45, '', 'Wakes when memory runs low and starts throwing pages out.'],
    smartd: ['DISK', 50, 45, 65, 40, 190, '', 'Listens to drives and predicts which will fail. Usually right.'],
    udevd: ['DISK/POWER', 45, 50, 55, 55, 120, 'udisksd@28', 'Notices every cable plugged in, and names it.'],
    udisksd: ['DISK/POWER', 65, 75, 80, 70, 60, '', 'Mounts whatever you hand it, wherever it likes.'],
    kworker: ['CPU', 60, 65, 40, 50, 190, '', 'There are always dozens. Nobody knows what they all do.'],
    watchdog: ['CPU/CRYPT', 55, 60, 60, 55, 120, '', 'Barks if nobody pets it in time, then reboots everything.'],
    httpd: ['NET', 60, 60, 50, 45, 190, 'nginx@30', 'Serves pages to anyone who asks. Very polite.'],
    nginx: ['NET', 75, 85, 65, 85, 60, '', 'Handles ten thousand visitors at once without breaking a sweat.'],
    dnsmasq: ['NET/MEM', 45, 50, 40, 75, 120, 'bind@32', 'Remembers names so nobody else has to.'],
    bind: ['NET/MEM', 65, 70, 60, 95, 60, '', 'Holds the whole phone book of the network. Hates typos.'],
    ntpd: ['NET/COOL', 55, 50, 55, 65, 120, '', 'Always knows the exact time, and corrects you politely.'],
    irqbalance: ['CPU/POWER', 60, 70, 55, 75, 90, '', 'Spreads the load across every core. Gets dizzy easily.'],
    fsck: ['DISK/GLITCH', 50, 65, 60, 40, 90, '', 'Wakes after a crash and pokes at every broken inode.'],
    spamd: ['NET/GLITCH', 50, 60, 40, 70, 120, '', 'Sorts junk from mail. Sometimes it gets it wrong on purpose.'],
    cupsd: ['BASE/POWER', 70, 55, 60, 30, 120, '', 'Prints, jams, prints again. Nobody knows why it jams.'],
    sudo: ['CRYPT/BASE', 50, 75, 45, 85, 60, '', 'Can do anything once you say the magic word.'],
    tmux: ['MEM/BASE', 60, 55, 65, 60, 90, '', 'Splits itself into panes and never forgets a session.'],
    gcc: ['CPU/KERNEL', 65, 85, 55, 60, 45, '', 'Turns words into machines, and complains a lot along the way.'],
    mdadm: ['DISK', 90, 60, 95, 20, 45, '', 'Mirrors itself, so losing half of it doesn’t hurt.'],
    chmod: ['CRYPT', 50, 55, 60, 55, 120, '', 'Decides who may touch what. Changes its mind often.'],
    postgres: ['DISK/MEM', 106, 90, 110, 70, 3, '', 'Has kept every row since the first day. Answers anything, slowly.'],
    kubelet: ['NET/KERNEL', 90, 100, 90, 110, 3, '', 'Herds containers across a thousand machines. Never sleeps.'],
    systemd: ['KERNEL/CPU', 110, 110, 100, 95, 3, '', 'Starts everything and watches everything. Some say too much.'],
};
export const DEX = Object.keys(SPECIES);
export const LEGENDS = ['postgres', 'kubelet', 'systemd'];
export const typesOf = sp => SPECIES[sp][0].split('/');

const PREV = {};
for (const [sp, s] of Object.entries(SPECIES)) if (s[6]) PREV[s[6].split('@')[0]] = sp;
export const rootOf = sp => { while (PREV[sp]) sp = PREV[sp]; return sp; };
export const stageOf = sp => { let n = 0; while (PREV[sp]) { sp = PREV[sp]; n++; } return n; };
export const evoOf = sp => { const e = SPECIES[sp][6]; if (!e) return null; const [to, l] = e.split('@'); return { to, lvl: +l }; };
export function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// [level, move] pairs. Built from the daemon's types, so every line learns a
// different mix; the base-type picks vary by evolution line.
const LS = {};
export function learnset(sp) {
    if (LS[sp]) return LS[sp];
    const [t1, t2] = typesOf(sp), A = LEARN[t1], C = LEARN[t2 || 'BASE'], h = hash(rootOf(sp));
    const b = (band, i) => band[(h >> i) % band.length];
    const plan = [[1, 'Signal'], [1, A[0]], [6, A[1]], [9, b(['Glare', 'Harden', 'Interrupt'], 1)], [13, A[2]], [17, C[0]],
        [21, b(['Retry', 'Interrupt', 'Escalate'], 3)], [25, A[3]], [30, C[1]], [35, A[4]], [40, b(['Restart', 'Escalate', 'Hard reset'], 5)],
        [45, C[2]], [50, A[5]], [55, C[3]]];
    const seen = new Set();
    return (LS[sp] = plan.filter(([, m]) => m && !seen.has(m) && seen.add(m)));
}
// Modules teach a move: same type, base moves, or about four in ten others.
export const canLearn = (sp, m) => typesOf(sp).includes(MOVES[m][0]) || MOVES[m][0] === 'BASE' || hash(sp + m) % 10 < 4;

export const xpFor = l => Math.floor(0.8 * l ** 3);
export const baseXp = sp => { const s = SPECIES[sp]; return Math.round((s[1] + s[2] + s[3] + s[4]) / 3); };

export function calc(d) {
    const [, hp, atk, def, spd] = SPECIES[d.sp], st = (b, iv) => Math.floor((b * 2 + iv) * d.lvl / 100) + 5;
    const old = d.max;
    d.max = Math.floor((hp * 2 + d.iv[0]) * d.lvl / 100) + d.lvl + 10;
    d.atk = st(atk, d.iv[1]); d.def = st(def, d.iv[2]); d.spd = st(spd, d.iv[3]);
    if (old != null) d.hp = Math.max(d.hp > 0 ? 1 : 0, Math.min(d.max, d.hp + d.max - old));
}
export function make(sp, lvl) {
    const d = { sp, lvl, xp: xpFor(lvl), iv: [0, 0, 0, 0].map(() => Math.random() * 16 | 0), status: null, moves: [] };
    calc(d); d.hp = d.max;
    const known = learnset(sp).filter(([l]) => l <= lvl).map(([, m]) => m);
    d.moves = known.slice(-4).map(id => ({ id, pp: MOVES[id][3] }));
    return d;
}

// id: [name, price, description, effect]. Modules are 'mod:Move name'.
export const ITEMS = {
    hook: ['Hook', 200, 'Catches a wild daemon', { ball: 1 }],
    superhook: ['Super hook', 600, 'Better odds than a hook', { ball: 1.5 }],
    ultrahook: ['Ultra hook', 1200, 'Much better odds again', { ball: 2 }],
    roothook: ['Root hook', 0, 'Never fails', { ball: 255 }],
    patch: ['Patch', 300, 'Restores 20 HP', { heal: 20 }],
    hotpatch: ['Hotpatch', 700, 'Restores 60 HP', { heal: 60 }],
    fullpatch: ['Full patch', 1500, 'Restores all HP', { heal: 999 }],
    antivirus: ['Antivirus', 250, 'Cures leaks, heat, throttling and hangs', { cure: 1 }],
    reboot: ['Reboot', 1500, 'Brings a stopped daemon back at half HP', { revive: 0.5 }],
    flush: ['Cache flush', 1200, 'Restores 10 PP to every move', { pp: 10 }],
    rule: ['Firewall rule', 350, 'Keeps weaker wild daemons away for 100 steps', { repel: 100 }],
    upgrade: ['Upgrade', 0, 'Raises a daemon by one level', { level: 1 }],
    share: ['Shared cache', 0, 'Your whole team learns from every battle', { key: 1 }],
};
export const itemName = id => (id.startsWith('mod:') ? `Module: ${id.slice(4)}` : ITEMS[id][0]);
export const itemInfo = id => (id.startsWith('mod:') ? `Teaches ${id.slice(4)} (${MOVES[id.slice(4)][0].toLowerCase()}, power ${MOVES[id.slice(4)][1] || '–'})` : ITEMS[id][2]);
// What the parts counter sells, by certs held.
export const SHOP = [[0, 'hook', 'patch', 'antivirus'], [1, 'rule'], [2, 'superhook', 'hotpatch'], [4, 'reboot', 'flush'], [6, 'ultrahook', 'fullpatch']];

export const CERTS = [
    ['Seek cert', 'DISK'], ['Chill cert', 'COOL'], ['Surge cert', 'POWER'], ['Ping cert', 'NET'],
    ['Glitch cert', 'GLITCH'], ['Heap cert', 'MEM'], ['Fork cert', 'CPU'], ['Root cert', 'KERNEL'],
];

// Music: songs are generated from these; jingles are written out.
export const SONGS = {
    title: { bpm: 108, root: 57, scale: 'minor', prog: [0, 5, 3, 4], seed: 11, bass: 'calm', arp: 1 },
    town: { bpm: 104, root: 60, scale: 'major', prog: [0, 3, 4, 0, 5, 3, 1, 4], seed: 7, bass: 'walk' },
    route: { bpm: 132, root: 62, scale: 'major', prog: [0, 4, 5, 3], seed: 21, bass: 'march', drums: 'light' },
    cave: { bpm: 88, root: 57, scale: 'dorian', prog: [0, 0, 6, 3], seed: 5, bass: 'calm', arp: 1 },
    gym: { bpm: 120, root: 55, scale: 'mixo', prog: [0, 6, 3, 0], seed: 33, bass: 'march', drums: 'light' },
    lab: { bpm: 96, root: 60, scale: 'major', prog: [0, 5, 3, 4], seed: 2, bass: 'calm', arp: 1 },
    wild: { bpm: 160, root: 57, scale: 'minor', prog: [0, 5, 6, 4], seed: 3, bass: 'drive', drums: 'rock', arp: 1 },
    trainer: { bpm: 168, root: 55, scale: 'minor', prog: [0, 3, 5, 4], seed: 9, bass: 'drive', drums: 'rock', arp: 1 },
    leader: { bpm: 176, root: 52, scale: 'phryg', prog: [0, 1, 0, 6], seed: 41, bass: 'drive', drums: 'rock', arp: 1 },
    council: { bpm: 92, root: 57, scale: 'minor', prog: [0, 3, 0, 4], seed: 17, bass: 'calm', arp: 1 },
    legend: { bpm: 150, root: 50, scale: 'phryg', prog: [0, 1, 6, 0], seed: 66, bass: 'drive', drums: 'rock', arp: 1 },
    win: { bpm: 150, notes: 'G4 2 C5 2 E5 2 G5 6 E5 2 G5 10', bass: 'C3 8 G2 8 C3 8' },
    heal: { bpm: 130, notes: 'C5 2 E5 2 G5 2 C6 4 G5 2 C6 8' },
    item: { bpm: 140, notes: 'E5 2 G5 2 C6 6' },
    cert: { bpm: 130, notes: 'C5 2 C5 2 G5 4 E5 2 G5 2 C6 12', bass: 'C3 4 G3 4 C4 4 G3 4 C3 12' },
    evolve: { bpm: 120, notes: 'C5 2 E5 2 G5 2 B5 2 C6 2 E6 2 G6 8', bass: 'C3 8 E3 8' },
    lose: { bpm: 100, notes: 'E5 4 C5 4 A4 4 E4 8' },
    ending: { bpm: 96, root: 60, scale: 'major', prog: [0, 5, 3, 4, 0, 5, 1, 4], seed: 99, bass: 'walk', arp: 1 },
};
