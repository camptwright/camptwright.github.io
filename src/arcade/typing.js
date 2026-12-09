// Root Shell: a typing game. Type each command exactly, then Enter... or not:
// it moves on as soon as the line matches. 60 seconds; scored in words per minute.
import { setup } from './kit.js';

const COMMANDS = [
    'docker compose up -d', 'docker ps', 'docker logs -f kuma', 'systemctl restart nginx',
    'journalctl -u matrix-display -f', 'git push origin main', 'git status', 'git rebase main',
    'df -h', 'htop', 'tail -f /var/log/syslog', 'chmod 600 config_secrets.json',
    'curl -I localhost:8080', 'npm run build', 'pytest -q', 'cloudflared tunnel list',
    'ssh pi', 'sudo apt upgrade', 'ls -la', 'grep -rn TODO src', 'kubectl get pods',
    'docker network ls', 'uptime', 'ping -c 3 1.1.1.1', 'free -m', 'ip addr', 'make test',
];
const LONG = [
    'docker compose -f media.yml logs --tail 50', 'rsync -avz ./backups/ pi:/mnt/usb/', 'openssl rand -hex 32',
    'git log --oneline --graph -n 20', 'journalctl -p err --since today', 'sudo ufw status numbered',
];
// Per difficulty, which commands come up: short ones, all of them, or long ones.
const POOLS = {
    easy: COMMANDS.filter(c => c.length <= 14),
    normal: COMMANDS,
    hard: [...COMMANDS.filter(c => c.length >= 16), ...LONG],
};
const SECONDS = 60;

export function start() {
    const k = setup();
    const target = document.querySelector('[data-g="target"]');
    const input = document.querySelector('[data-g="input"]');
    const log = document.querySelector('[data-g="log"]');
    let S, timer = 0;

    const pick = () => {
        let c;
        const pool = k.tune(POOLS);
        do c = pool[Math.random() * pool.length | 0]; while (c === S?.cmd);
        return c;
    };

    function reset() {
        S = { mode: 'ready', t: 0, chars: 0, keys: 0, errors: 0, done: 0, cmd: null, prev: '' };
        S.cmd = pick();
        log.innerHTML = '';
        input.value = '';
        input.disabled = true;
        paint();
        hud();
    }

    function paint() {
        const v = input.value;
        target.innerHTML = [...S.cmd].map((ch, i) => {
            const cls = i < v.length ? (v[i] === ch ? 'ok' : 'bad') : i === v.length ? 'next' : '';
            const c = ch === ' ' ? '&nbsp;' : ch.replace(/&/g, '&amp;').replace(/</g, '&lt;');
            return `<span class="${cls}">${c}</span>`;
        }).join('');
    }

    const wpm = () => (S.t > 0 ? Math.round((S.chars / 5) / (S.t / 60)) : 0);
    const acc = () => (S.keys ? Math.round(((S.keys - S.errors) / S.keys) * 100) : 100);
    function hud() {
        k.stat('wpm', wpm());
        k.stat('acc', `${acc()}%`);
        k.stat('time', `${Math.max(0, Math.ceil(SECONDS - S.t))}s`);
    }

    input.addEventListener('input', () => {
        if (S.mode !== 'run') return;
        const v = input.value;
        // Count each new character typed, and whether it was right.
        if (v.length > S.prev.length) {
            for (let i = S.prev.length; i < v.length; i++) { S.keys++; if (v[i] !== S.cmd[i]) S.errors++; }
            k.sfx.move?.();
        }
        S.prev = v;
        if (v === S.cmd) complete();
        else paint();
    });

    function complete() {
        S.chars += S.cmd.length + 1;
        S.done++;
        const line = document.createElement('p');
        line.textContent = `$ ${S.cmd}`;
        log.appendChild(line);
        while (log.children.length > 4) log.firstChild.remove();
        k.sfx.fixed?.();
        S.cmd = pick();
        input.value = ''; S.prev = '';
        k.say(`Next: ${S.cmd}`);
        paint();
    }

    function over() {
        S.mode = 'over';
        input.disabled = true;
        const w = wpm(), a = acc();
        if (w >= 35 && a >= 95) k.unlock('rootshell');
        if (k.best('typing.best', w)) k.stat('best', w);
        k.overlay('Session closed', w >= 35 && a >= 95 ? 'Root shell' : 'Logged out',
            `${w} words per minute at ${a}% accuracy, ${S.done} commands run. 35 at 95% earns root.${k.cheatNote()}`, 'Log in again');
    }

    k.loop(dt => {
        if (S.mode !== 'run') return;
        S.t += dt;
        if ((timer += dt) > 0.2) { timer = 0; hud(); }
        if (S.t >= SECONDS) { hud(); over(); }
    });

    k.onGo = () => {
        reset();
        S.mode = 'run';
        input.disabled = false;
        k.hide();
        input.focus();
        k.say(`Type: ${S.cmd}`);
        k.sfx.select?.();
    };
    k.onCheat('Tab completion', () => k.say('Cheat on: Tab completes the line'));
    input.addEventListener('keydown', e => {
        if (e.key === 'Tab' && k.cheat && S.mode === 'run') { e.preventDefault(); S.prev = S.cmd; input.value = S.cmd; complete(); }
        if (e.key === 'Escape') input.blur();
    });

    k.difficulty('typing', () => { reset(); k.stat('best', k.bestOf('typing.best')); });
    reset();
    k.stat('best', k.bestOf('typing.best'));
}
