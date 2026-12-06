// Dev-only preview for the rack boot screen (src/boot.js). Uses the real styles,
// sound and rack, so what you see here is what the home page shows.
import '@fontsource/vt323/400.css';
import '@fontsource/ibm-plex-sans/400.css';
import '../src/site.css';
import '../src/site.js';
import { boot } from '../src/boot.js';

const stage = document.querySelector('[data-rack]');
const slow = document.querySelector('[data-wait]');
const pick = document.querySelector('[data-skin-pick]');

// Skin preview only: doesn't change the skin saved for the site.
const root = document.documentElement;
pick.value = [...root.classList].find(c => c.startsWith('skin-'))?.slice(5) || 'default';
pick.addEventListener('change', () => {
    [...root.classList].filter(c => c.startsWith('skin-')).forEach(c => root.classList.remove(c));
    if (pick.value !== 'default') root.classList.add('skin-' + pick.value);
});

let rackStarted = false;
function play() {
    if (!rackStarted && !slow.checked) {
        rackStarted = true;
        boot(stage, { force: true });
        import('../src/rack.js');
        return;
    }
    boot(stage, { force: true, ready: rackStarted && !slow.checked });
    if (slow.checked) setTimeout(() => stage.dispatchEvent(new Event('rack-ready')), 5000);
}
document.querySelector('[data-replay]').addEventListener('click', play);
play();
