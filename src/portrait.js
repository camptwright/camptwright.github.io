// Turns the headshot into handheld-era pixel art: downsample, then quantize
// to a 4-step palette taken from the page's own colours, with ordered dithering.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function pixelate(figure) {
    const img = figure.querySelector('img');
    const draw = () => {
        const w = 40, h = 60;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.setAttribute('aria-hidden', 'true');
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, w, h);
        const data = g.getImageData(0, 0, w, h);
        const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
        const pal = ['--bg', '--text-3', '--text-2', '--text'].map(v => {
            const n = parseInt(css(v).slice(1), 16);
            return [n >> 16, (n >> 8) & 255, n & 255];
        });
        for (let i = 0; i < w * h; i++) {
            const p = i * 4, x = i % w, y = (i / w) | 0;
            const lum = Math.pow((0.3 * data.data[p] + 0.59 * data.data[p + 1] + 0.11 * data.data[p + 2]) / 255, 1.6);
            const t = (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.22;
            const k = Math.max(0, Math.min(3, Math.round((lum + t) * 3)));
            [data.data[p], data.data[p + 1], data.data[p + 2]] = pal[k];
        }
        g.putImageData(data, 0, 0);
        figure.querySelector('canvas')?.remove();
        figure.insertBefore(c, img.nextSibling);
    };
    // Touch: tap toggles between pixel art and the photo
    const cap = figure.querySelector('figcaption');
    if (!matchMedia('(hover: hover)').matches && cap) cap.textContent = 'Tap for the photo';
    figure.addEventListener('click', () => figure.classList.toggle('reveal'));
    if (img.complete) draw(); else img.addEventListener('load', draw, { once: true });
    // Redraw when the palette changes (Konami mode)
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}
