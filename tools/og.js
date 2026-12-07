import '@fontsource/vt323/400.css';
import '@fontsource/ibm-plex-sans/400.css';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const C = { bg: '#0c0d0b', surface: '#131511', line: 'rgba(214,222,196,0.16)', text: '#d6dcc4', text2: '#9ea590', text3: '#6c7262', gold: '#c8a951' };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

async function draw() {
    await document.fonts.load('120px VT323');
    await document.fonts.load('28px "IBM Plex Sans"');
    const img = new Image();
    img.src = '/headshot-440.jpg';
    await img.decode();

    const cv = document.getElementById('og');
    const g = cv.getContext('2d');
    g.fillStyle = C.bg; g.fillRect(0, 0, 1200, 630);

    // Portrait panel, right side: dithered 4-tone pixel art
    const px = 760, py = 56, pw = 384, ph = 518, cell = 6;
    g.fillStyle = C.surface; g.fillRect(px, py, pw, ph);
    const w = pw / cell, h = ph / cell | 0;
    const s = document.createElement('canvas'); s.width = w; s.height = h;
    const sg = s.getContext('2d');
    // cover-crop the 2:3 photo into the panel
    const scale = Math.max(w / img.width, h / img.height);
    sg.drawImage(img, (w - img.width * scale) / 2, (h - img.height * scale) / 2, img.width * scale, img.height * scale);
    const d = sg.getImageData(0, 0, w, h).data;
    const pal = [C.bg, C.text3, C.text2, C.text].map(hex);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const lum = Math.pow((0.3 * d[p] + 0.59 * d[p + 1] + 0.11 * d[p + 2]) / 255, 1.6);
        const k = Math.max(0, Math.min(3, Math.round((lum + (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.22) * 3)));
        g.fillStyle = `rgb(${pal[k].join(',')})`;
        g.fillRect(px + x * cell, py + y * cell, cell, cell);
    }
    g.strokeStyle = C.line; g.lineWidth = 2; g.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    // Text, left side
    g.textBaseline = 'alphabetic';
    g.font = '34px VT323'; g.fillStyle = C.gold; g.fillText('Player 1', 64, 120);
    g.fillStyle = C.text3; g.fillText('· software engineer', 64 + g.measureText('Player 1 ').width, 120);
    g.font = '150px VT323'; g.fillStyle = C.text;
    g.fillText('Campbell', 58, 262); g.fillText('Wright', 58, 384);
    g.font = '26px "IBM Plex Sans"'; g.fillStyle = C.text2;
    g.fillText('Full-stack tools and a homelab', 64, 448);
    g.fillText('run like production.', 64, 484);

    // Press start button and domain
    g.fillStyle = '#5a4c24'; g.fillRect(64, 530, 196, 50);
    g.fillStyle = C.gold; g.fillRect(64, 526, 196, 48);
    g.font = '34px VT323'; g.fillStyle = C.bg; g.fillText('Press start', 84, 560);
    g.fillStyle = C.text3; g.fillText('camptwright.github.io', 292, 560);

    // Scanlines
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < 630; y += 3) g.fillRect(0, y, 1200, 1);
    window.ogReady = true;
}
draw();

// Save button: writes the card to public/og.png through the dev server.
const btn = document.createElement('button');
btn.textContent = 'Save to public/og.png';
btn.style.cssText = 'position:fixed;top:650px;left:0;font:20px monospace;padding:8px 12px';
btn.onclick = () => document.getElementById('og').toBlob(b =>
    fetch('/__save-og', { method: 'POST', body: b }).then(r => r.text()).then(t => { btn.textContent = t; }));
document.body.appendChild(btn);
