// Hotfix levels. A level is a row of pieces laid left to right: a named chunk from CH,
// or a generator written 'name:arg'. Every piece is 18 tiles tall; rows 16-17 are the
// floor. Underground and castle pieces get a ceiling unless they draw rows 0-2 themselves.
//
// Tiles:   # floor   B brick   ? commit block   C coffee block (linter once you're big)
//          S root block (looks like a brick)   U hidden backup block   M multi-commit brick
//          X hard block   o commit   = one-way girder   c cloud deck   i cloud post (scenery)
//          [ ] pipe top   { } pipe body   v enterable pipe top   e pipe a bonus room returns to
//          > side pipe mouth   - side pipe body   ~ lava   _ bridge   A kill switch
//          F Q fire bar pivot (clockwise, anticlockwise)   T t packet cannon   Y deploy pole
//          H hut   N on-call engineer   ^ spikes
// Spawns:  b bug   w worm   f flying worm   s segfault   r reviewer   p cron (sits on a pipe)
//          j lava bubble   K the monolith   @ sliding lift   % rising lift   & dropping lift

function ch(w, rows = {}, ground = '#') {
    const g = Array.from({ length: 18 }, () => Array(w).fill(' '));
    for (const [r, s] of Object.entries(rows)) [...s].forEach((c, x) => { if (x < w && c !== ' ') g[+r][x] = c; });
    if (ground) for (let x = 0; x < w; x++) {
        const c = ground.length > 1 ? ground[x] || ' ' : ground;
        if (c !== ' ') { if (g[16][x] === ' ') g[16][x] = c; if (g[17][x] === ' ') g[17][x] = c; }
    }
    return g.map(r => r.join(''));
}
// For pieces easier to draw with a pen than to type.
function grid(w) {
    const g = Array.from({ length: 18 }, () => Array(w).fill(' '));
    const api = {
        set(x, y, c) { if (x >= 0 && x < w && y >= 0 && y < 18) g[y][x] = c; return api; },
        fill(x0, x1, y0, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) api.set(x, y, c); return api; },
        text(x, y, s) { [...s].forEach((c, i) => { if (c !== ' ') api.set(x + i, y, c); }); return api; },
        // A vertical pipe: top row y, down to the floor.
        pipe(x, y, top = '[') { api.set(x, y, top).set(x + 1, y, ']'); for (let r = y + 1; r < 16; r++) api.set(x, r, '{').set(x + 1, r, '}'); return api; },
        // A cloud deck with posts down to the bottom.
        cloud(x0, x1, y) { api.fill(x0, x1, y, y, 'c'); for (let r = y + 1; r < 18; r++) for (let x = x0 + 1; x < x1; x++) api.set(x, r, 'i'); return api; },
        // A side pipe out of the room: mouth at x, rising to the ceiling.
        exit(x) { api.fill(x, x, 14, 15, '>').fill(x + 1, x + 2, 14, 15, '-').fill(x + 1, x + 1, 3, 13, '{').fill(x + 2, x + 2, 3, 13, '}'); return api; },
        rows: () => g.map(r => r.join('')),
    };
    return api;
}

const GEN = {
    flat: w => ch(+w),
    gap: w => ch(+w, {}, ''),
    lava: w => ch(+w, {}, '~'),
    coins: (w, row = 12) => ch(+w, { [row]: ' ' + 'o'.repeat(+w - 2) }),
    // Stairs of hard blocks: up n tall, or down from n tall.
    up: n => { const g = grid(+n).fill(0, +n - 1, 16, 17, '#'); for (let x = 0; x < +n; x++) g.fill(x, x, 15 - x, 15, 'X'); return g.rows(); },
    down: n => { const g = grid(+n).fill(0, +n - 1, 16, 17, '#'); for (let x = 0; x < +n; x++) g.fill(x, x, 16 - (+n - x), 15, 'X'); return g.rows(); },
    // Sky: a cloud deck n wide at a row.
    deck: (w, row = 13) => grid(+w).cloud(0, +w - 1, +row).rows(),
};

export const CH = {
    // ---- overworld
    open: ch(26, { 8: '            ?   ?', 12: '   ?     BCB?B   B?B', 15: '           b         b' }),
    pipes: ch(26, { 12: '                  []', 13: '         []       {}', 14: ' []      {}       {}', 15: ' {}   b  {}  b  b {}' }),
    hide: ch(14, { 11: '       U', 15: '  b' }),
    bricks: ch(32, { 7: '           b b', 8: '         BBBBBBBB   BBB?', 12: '      B?B            M     B?B', 15: '                        b b' },
        '###########   ##################'),
    quad: ch(20, { 8: '          ?', 12: '       ?  ?  ?', 15: '  b b         w' }),
    worms: ch(24, { 8: '        oooo', 9: '       BBBBBB', 12: '   BS            ?', 15: '  w         b  b' }),
    vpipe: grid(10).fill(0, 9, 16, 17, '#').pipe(4, 13, 'v').text(0, 15, ' b').rows(),
    epipe: grid(10).fill(0, 9, 16, 17, '#').pipe(4, 14, 'e').rows(),
    foes: ch(22, { 12: '      BB?B', 15: '   b b     b b   b b' }),
    goal: ch(18, { 15: '   Y        H' }),
    cannons: ch(24, { 13: '      T        T', 14: '      t        t', 15: '  b   t   b b  t   b' }),
    flyers: ch(24, { 8: '      ooo', 12: '     BBBBB      ?C?', 11: '              ', 13: '     f         f', 15: '                b' },
        '##########    ##########'),
    crons: grid(26).fill(0, 25, 16, 17, '#').pipe(3, 13).set(3, 12, 'p').pipe(11, 12).set(11, 11, 'p').pipe(19, 13).set(19, 12, 'p').text(14, 15, 'b').rows(),
    segs: ch(24, { 12: '    B?B?B', 15: '  s   s    s      s  s' }, '##############   #######'),
    review: ch(26, { 8: '            BBBBBBB', 7: '               r', 12: '     BBBBBB         BBBB', 11: '       r', 15: '  b              b' }),
    pit: ch(14, { 11: '     ooo' }, '###      #####'),
    pit2: ch(16, { 9: '    ooooo', 13: '  f' }, '###     ########'),
    stairpit: [GEN.up(4), GEN.gap(2), GEN.down(4)].reduce((a, p) => a.map((r, i) => r + p[i])),
    hill: ch(26, { 10: '         oooo', 12: '    ===   ====    ===', 11: '     b     b', 15: '              w' }),
    bigpipe: grid(16).fill(0, 15, 16, 17, '#').pipe(2, 13).pipe(7, 11).set(7, 10, 'p').pipe(12, 13).text(0, 15, '     b    b').rows(),
    spin: ch(20, { 12: '   ?S?', 8: '      ', 15: '        s s   b b' }),

    // ---- underground
    ublocks: ch(24, { 12: '   ?????', 11: '            oooo', 13: '           BBBBBB', 15: '              b b' }),
    ubricks: ch(30, { 8: '               BBBBB', 9: '         BB    BoooB', 10: '         BB    BoooB', 11: '      BBBBB    BBBBB', 15: '   b  b         w   b' }),
    uzig: ch(32, { 5: '                    w', 6: '                 BBBBBB', 8: '            w', 9: '          BBBBBB', 11: '    w', 12: '   BBBBBB                BBBM', 15: '              b b' }),
    ucron: grid(28).fill(0, 27, 16, 17, '#').pipe(4, 13).set(4, 12, 'p').pipe(10, 14).set(10, 13, 'p').pipe(16, 12).set(16, 11, 'p').text(20, 15, 'b b').rows(),
    ulift: ch(30, { 12: '        %     %     %' }, '#####                    #####'),
    ustar: ch(26, { 8: '    BBBBBBBB', 9: '    BoooooSB', 10: '    BBBBBBBB', 12: '              ?   ?', 15: '      b b     w     b' }),
    useg: ch(26, { 12: '     BBB?BBB', 15: '  s     s       s  s' }),
    uexit: grid(16).fill(0, 15, 16, 17, '#').fill(12, 15, 3, 15, 'X').exit(9).rows(),
    // 1-2's end: climb out through the ceiling, run along the top and drop into the warp zone.
    warp: (() => {
        const g = grid(48).fill(0, 47, 16, 17, '#').fill(0, 47, 2, 2, 'B').fill(7, 10, 2, 2, ' ').fill(31, 32, 2, 2, ' ');
        g.fill(4, 6, 12, 12, 'B').fill(0, 2, 9, 9, 'B').fill(4, 9, 6, 6, 'B').text(14, 15, 'b  b    b');
        g.fill(30, 30, 3, 15, 'X').fill(47, 47, 3, 15, 'X').exit(27);
        g.pipe(35, 13, 'v').pipe(41, 13, 'v').text(33, 10, 'oo    oo');
        return g.rows();
    })(),

    // ---- sky
    sstart: grid(12).cloud(0, 11, 13).rows(),
    scols: grid(30).cloud(2, 6, 12).cloud(10, 15, 9).cloud(19, 22, 13).cloud(25, 29, 10).text(11, 8, ' b').text(11, 6, 'oooo').rows(),
    slift: grid(26).cloud(0, 3, 12).cloud(21, 25, 12).text(7, 11, '@').text(15, 11, '@').text(8, 8, 'ooo   ooo').rows(),
    sfall: grid(28).cloud(0, 3, 12).cloud(24, 27, 12).text(6, 12, '&    &    &    &').text(5, 9, ' oo   oo   oo').rows(),
    sfly: grid(28).cloud(0, 5, 12).cloud(9, 14, 10).cloud(18, 27, 12).text(11, 7, 'f').text(21, 9, 'f').text(23, 11, 'b').rows(),
    srise: grid(24).cloud(0, 3, 13).cloud(19, 23, 9).text(8, 12, '%').text(13, 10, '%').text(20, 8, 'oo').rows(),
    scannon: grid(26).cloud(0, 25, 13).text(5, 10, 'T').text(5, 11, 't').text(5, 12, 't').text(17, 11, 'T').text(17, 12, 't').text(11, 12, 'b').text(10, 9, 'oooo').rows(),
    sreview: grid(28).cloud(0, 6, 12).cloud(10, 18, 10).cloud(22, 27, 12).text(14, 9, 'r').text(12, 6, '?C?').rows(),
    sgap: grid(20).cloud(0, 4, 12).cloud(10, 17, 11).text(5, 8, ' ooooo').text(14, 10, 'f').rows(),
    send: grid(10).cloud(0, 3, 13).fill(4, 9, 16, 17, '#').rows(),

    // ---- castle
    cstart: ch(12, { 12: 'XXXXX', 13: 'XXXXX', 14: 'XXXXX', 15: 'XXXXX' }),
    clava: ch(28, { 12: '      XXX    XXX    XXX', 13: '      XXX    XXX    XXX', 15: '    j    j      j   ' }, '####~~~~~~~~~~~~~~~~~~~~####'),
    cbar: ch(26, { 12: '        F           Q', 15: '              ' }),
    cbar2: ch(28, { 8: '      XX       XX', 9: '      XX   F   XX', 12: '      ?C       ?S', 15: '  b              b' }),
    ccannon: ch(24, { 12: '     T        T', 13: '     t   o    t', 14: '     t  ooo   t', 15: '     t        t   s' }),
    cmaze: ch(30, { 3: '      XXXXXX      XXXXXXX', 4: '      XXXXXX      XXXXXXX', 5: '      XXXXXX      XXXXXXX', 6: '           F', 12: '   XXXX     XXXX       ', 15: '                    s' }, '##########~~~~################'),
    cpits: ch(26, { 9: '          F    Q', 12: '       XX   XX   XX', 13: '       XX   XX   XX', 15: '      j             j' }, '#####~~~~~~~~~~~~~~~~~####'),
    // The bridge over lava, the monolith on it, and the kill switch behind.
    cboss: grid(26).fill(0, 2, 12, 17, 'X').fill(3, 15, 12, 12, '_').fill(3, 15, 16, 17, '~')
        .fill(16, 25, 12, 17, 'X').set(17, 11, 'A').set(23, 11, 'N').set(11, 11, 'K').text(5, 15, 'j      j').rows(),
};

// Bonus rooms: one screen, a way out through the side pipe on the right.
function room(rows) {
    const g = grid(32).fill(0, 31, 16, 17, '#').fill(0, 31, 2, 2, 'B').fill(0, 0, 3, 15, '#').fill(30, 31, 3, 15, '#').exit(27);
    for (const [r, s] of Object.entries(rows)) g.text(0, +r, s);
    return g.rows();
}
export const ROOMS = {
    vault: room({ 9: '    oooooooooooo', 10: '   BBBBBBBBBBBBBB', 13: '    oooooooooooo', 15: '    oooooooooooo' }),
    cache: room({ 7: '      oooooooo', 8: '     XXXXXXXXXX', 12: '   oooo    oooo', 13: '   XXXX    XXXX', 15: '  oooooooooooooooooo' }),
    stash: room({ 11: '    oooooooooooooo', 12: '    oooooooooooooo', 13: '    oooooooooooooo', 14: '   BBBBBBBBBBBBBBBB', 7: '   ?  ?  ?  C  ?' }),
};

const L = (id, name, theme, time, pieces, extra = {}) => ({ id, name, theme, world: +id[0], time, pieces, ...extra });
export const LEVELS = [
    L('1-1', 'Frontend', 'over', 300, ['flat:12', 'open', 'flat:4', 'pipes', 'hide', 'pit', 'bricks', 'flat:3', 'quad', 'worms', 'vpipe', 'flat:4',
        'foes', 'stairpit', 'flat:4', 'epipe', 'flat:4', 'coins:8', 'up:8', 'flat:1', 'goal'], { pipes: [{ room: 'vault' }] }),
    L('1-2', 'Backend', 'under', 300, ['flat:12', 'ublocks', 'flat:3', 'ubricks', 'uzig', 'flat:2', 'ucron', 'ulift', 'ustar', 'flat:4', 'useg', 'flat:2', 'warp'],
        { pipes: [{ warp: 4 }, { warp: 8 }], labels: ['World 2', 'World 3'] }),
    L('1-3', 'Cloud', 'sky', 300, ['sstart', 'scols', 'slift', 'sgap', 'sfly', 'srise', 'scols', 'sfall', 'send', 'flat:4', 'up:6', 'flat:1', 'goal']),
    L('1-4', 'Legacy core', 'castle', 300, ['cstart', 'flat:4', 'clava', 'flat:3', 'cbar', 'cbar2', 'cpits', 'flat:4', 'up:4', 'cboss'], { boss: { hp: 5 } }),

    L('2-1', 'Mobile', 'over', 300, ['flat:10', 'cannons', 'open', 'flyers', 'segs', 'flat:2', 'pipes', 'vpipe', 'hill', 'pit2', 'crons', 'foes', 'stairpit',
        'epipe', 'bigpipe', 'flat:3', 'up:8', 'flat:1', 'goal'], { pipes: [{ room: 'cache' }] }),
    L('2-2', 'Database', 'under', 300, ['flat:10', 'ucron', 'ubricks', 'ulift', 'useg', 'uzig', 'ucron', 'ustar', 'ulift', 'ublocks', 'flat:3', 'uexit']),
    L('2-3', 'CDN', 'sky', 300, ['sstart', 'slift', 'scannon', 'sgap', 'sfall', 'srise', 'sfly', 'scols', 'slift', 'send', 'flat:4', 'up:6', 'flat:1', 'goal']),
    L('2-4', 'Old monolith', 'castle', 300, ['cstart', 'cbar', 'clava', 'ccannon', 'cmaze', 'cpits', 'cbar2', 'flat:4', 'up:4', 'cboss'], { boss: { hp: 6 } }),

    L('3-1', 'Payments', 'over', 300, ['flat:10', 'review', 'cannons', 'spin', 'segs', 'flyers', 'vpipe', 'crons', 'hill', 'pit2', 'review', 'foes', 'epipe',
        'bigpipe', 'stairpit', 'flat:3', 'up:8', 'flat:1', 'goal'], { pipes: [{ room: 'stash' }] }),
    L('3-2', 'Kernel', 'under', 300, ['flat:10', 'useg', 'ucron', 'uzig', 'ulift', 'ubricks', 'useg', 'ustar', 'ucron', 'ulift', 'uzig', 'flat:3', 'uexit']),
    L('3-3', 'Edge', 'sky', 300, ['sstart', 'sreview', 'sfall', 'scannon', 'sfly', 'srise', 'sgap', 'sreview', 'sfall', 'slift', 'send', 'flat:4', 'up:6', 'flat:1', 'goal']),
    L('3-4', 'The monolith', 'castle', 360, ['cstart', 'cbar', 'cpits', 'ccannon', 'cmaze', 'clava', 'cbar2', 'cpits', 'cmaze', 'flat:4', 'up:4', 'cboss'], { boss: { hp: 10, nits: true } }),
];

export function assemble(spec) {
    const parts = spec.pieces.map(p => {
        if (Array.isArray(p)) return p;
        if (p.includes(':')) { const [n, ...a] = p.split(':'); return GEN[n](...a); }
        if (!CH[p]) throw new Error(`hotfix: no piece ${p}`);
        return CH[p];
    });
    const lid = spec.theme === 'under' ? [[2, 'B']] : spec.theme === 'castle' ? [[0, 'X'], [1, 'X'], [2, 'X']] : [];
    const rows = Array(18).fill('');
    for (const part of parts) {
        const open = lid.length && part.slice(0, 3).every(r => !r.trim());
        part.forEach((r, y) => { const c = open && lid.find(([ly]) => ly === y); rows[y] += c ? c[1].repeat(r.length) : r; });
    }
    return rows;
}
