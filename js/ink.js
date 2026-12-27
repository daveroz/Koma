/*
 * What makes Komiroll look printed: Nova's light (the one its app icons stand on) in the families' colours, halftone dots,
 * speed lines and bursts. Drawn once here and handed to css/app.css as pictures: --light-<family>, --dots, --melt, --lines.
 */
(function (root) {
  // the dark corner, the body, the light, its edge, the low light
  const FAMILIES = {
    thistle: ['#17141B', '#3A3146', '#9A6F60', '#DAAC90', '#4F6453'], rust: ['#1D1412', '#54382D', '#A96C49', '#DAAC90', '#483F51'],
    ochre: ['#1A150C', '#4A3B20', '#937A44', '#C7B68F', '#4A4058'], moss: ['#121712', '#2B3A2E', '#6F846D', '#B9C7B4', '#4A4058'],
    spruce: ['#101C1C', '#274040', '#5B8482', '#A3BEBC', '#4A4058'], navy: ['#10151E', '#263247', '#5D7391', '#AAB9CD', '#5B4A58'],
    wine: ['#1C0D13', '#5A1E33', '#A83A56', '#E0829A', '#4A3440'], heather: ['#17141B', '#3F364B', '#74688A', '#BDB3C6', '#6B4B44'], plum: ['#1A1216', '#4A3440', '#8B6678', '#CAAFBA', '#3A4A5C'],
  };
  const SHELVES = ['rust', 'navy', 'spruce', 'plum', 'moss', 'heather'];
  const KIND = { Manga: 'heather', Manhwa: 'moss', Manhua: 'plum', Comic: 'navy' };
  const clamp = (x) => Math.min(1, Math.max(0, x));

  /** The light, `w` by `h`: a dark corner at the upper left, light coming in from the upper right, a lower one under it. */
  function light(family, w, h, top, bottom) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), img = g.createImageData(w, h);
    const [dark, body, lit, crest, low] = FAMILIES[family].map((x) => [1, 3, 5].map((i) => (parseInt(x.slice(i, i + 2), 16) / 255) ** 2.2));
    const ease = (q, a, b) => { const k = clamp((q - a) / (b - a)); return k * k * (3 - 2 * k); };
    c.width = w; c.height = h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, v = top + (y + 0.5) / h * (bottom - top);
      const fold = (at, wave, phase, slope, fade, power) => {
        const s = v - (at + slope * (u - 0.5) + wave * Math.sin(2 * Math.PI * (u * 0.6 + phase)));
        return s < 0 ? Math.exp(-((s / 0.095) ** 2)) : Math.exp(-((s / fade) ** power));
      };
      const over = [[body, ease(u * 0.62 + v * 0.5, 0.05, 1.05)], [low, fold(0.98, 0.08, 0.22, -0.62, 0.5, 1.6) * ease(u, 0, 0.8) * 0.63],
        [lit, fold(0.3, 0.07, 0.25, -0.78, 0.3, 1.5) * ease(u, 0.18, 0.85) * 0.74], [crest, fold(0.3, 0.07, 0.25, -0.78, 0.13, 1.5) * ease(u, 0.45, 1.05) * 0.7]];
      for (let i = 0; i < 3; i++) img.data[(y * w + x) * 4 + i] = 255 * over.reduce((n, [to, k]) => n + (to[i] - n) * k, dark[i]) ** (1 / 2.2);
      img.data[(y * w + x) * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return `url(${c.toDataURL()})`;
  }

  const svg = (w, h, colour, shapes, fit) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${fit ? ` preserveAspectRatio="${fit}"` : ''}><g fill="${colour}">${shapes}</g></svg>`)}")`;
  /** Halftone: rows of dots, each as big as `size(x, y)` says, 0 to 1. */
  function dots(w, h, step, colour, size, fit) {
    let out = '';
    for (let y = 0, row = 0; y <= h + step; y += step / 2, row++) for (let x = (row % 2) * step / 2; x <= w + step; x += step) {
      const k = clamp(size(x, y));
      if (k > 0.06) out += `<circle cx="${x}" cy="${y}" r="${(k * step * 0.52).toFixed(1)}"/>`;
    }
    return svg(w, h, colour, out, fit);
  }
  /** Speed lines breaking from round a point. */
  function lines(w, h, cx, cy, clear, colour, fit) {
    let out = '';
    for (let i = 0; i < 34; i++) {
      const a = i * 10.6 + (i % 3) * 2.4, half = 0.7 + (i * 7 % 4) * 0.75, at = (r, d) => `${(cx + r * Math.cos(d * Math.PI / 180)).toFixed(1)},${(cy + r * 0.8 * Math.sin(d * Math.PI / 180)).toFixed(1)}`;
      out += `<polygon points="${at(clear * (1 + (i * 5 % 7) * 0.07), a)} ${at(1400, a - half)} ${at(1400, a + half)}"/>`;
    }
    return svg(w, h, colour, out, fit);
  }
  /**
   * The page behind everything: a manga's focus lines, inked in from every edge towards the middle in bunches, thinner and
   * fainter the further in they reach, over dots that grow towards the corners. See-through, so the colour under them (--back, css/app.css) shows.
   */
  function focus() {
    const w = 400, h = 860, cx = 200, cy = 430;
    let seed = 7; // the same lines every time
    const any = (b, a = 0) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
    const ink = (colour, n, near, far, o = 1) => {
      let d = '';
      for (let i = 0; i < n; i++) {
        const a = (i + any(0.8)) / n * Math.PI * 2, bunch = 0.5 + 0.5 * Math.sin(a * 7 + 1) * Math.sin(a * 3), half = any(0.016, 0.003) * (0.4 + bunch * 1.5), tip = Math.max(90, any(far, near) - bunch * 50);
        const at = (b, q) => `${(cx + Math.cos(b) * q).toFixed(1)} ${(cy + Math.sin(b) * q * 1.55).toFixed(1)}`;
        d += `M${at(a - half, 760)}L${at(a, tip)} ${at(a + half, 760)}Z`;
      }
      return `<path d="${d}" fill="${colour}" opacity="${o}"/>`;
    };
    const inner = ink('#E7D8E6', 150, 60, 130, 0.05) + ink('#E7D8E6', 100, 110, 230, 0.075);
    // the dots, gathered by size: each a point drawn with a round pen
    const sizes = {};
    for (let y = 0, row = 0; y <= h; y += 4.5, row++) for (let x = (row % 2) * 4.5; x <= w; x += 9) {
      const pen = Math.round(clamp((Math.hypot((x - cx) / cx, (y - cy) / cy) - 0.78) * 1.5) * 18.7) / 2;
      if (pen >= 1) sizes[pen] = (sizes[pen] || '') + `M${x} ${y}h0`;
    }
    const tone = Object.entries(sizes).map(([pen, d]) => `<path d="${d}" stroke="#E7D8E6" stroke-opacity=".1" stroke-width="${pen}" stroke-linecap="round"/>`).join('');
    return svg(w, h, 'none', inner + tone + ink('#E7D8E6', 130, 205, 330, 0.14) + ink('#17141B', 90, 260, 380, 0.34), 'xMidYMid slice');
  }
  const BURST = Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 21 : 29, a = i * Math.PI / 12; return `${(30 + r * Math.cos(a)).toFixed(1)},${(30 + r * Math.sin(a)).toFixed(1)}`; }).join(' ');

  const style = document.documentElement.style;
  for (const f of Object.keys(FAMILIES)) style.setProperty(`--light-${f}`, light(f, 96, 44, 0, 1));
  const tall = new Set();
  /** The same light, for a whole screen: drawn when it's first needed. */
  function high(f) {
    if (!tall.has(f)) { tall.add(f); style.setProperty(`--high-${f}`, light(f, 60, 124, -0.28, 1.55)); }
    return `--high:var(--high-${f})`;
  }
  style.setProperty('--dots', dots(720, 170, 9, '#17141B', (x, y) => Math.max((y - 112) / 90 * (x / 720 + 0.15), (x - 610) / 125 * (y / 170 + 0.3))));
  style.setProperty('--dots-small', dots(150, 64, 7, '#17141B', (x, y) => (x / 150 + y / 64 - 1) * 1.1));
  style.setProperty('--melt', dots(440, 420, 10, '#2E2935', (x, y) => Math.max((y / 420 - 0.72) * 3.4, (y / 420 - 0.2) * 1.9 * Math.max(0, x / 440 - 0.5) * 1.7), 'xMidYMax slice'));
  style.setProperty('--sink', dots(400, 860, 13, '#17141B', (x, y) => (y / 860 - 0.5) * 1.9, 'xMidYMax slice'));
  style.setProperty('--lines', focus());
  style.setProperty('--lines-cover', lines(440, 460, 220, 230, 140, 'rgba(236,205,185,.17)', 'xMidYMid slice'));
  style.setProperty('--lines-end', lines(400, 860, 200, 330, 190, 'rgba(231,237,230,.17)', 'xMidYMid slice'));

  // ---------------------------------------------------------------- a title's family: its cover's own colour, the nearest one
  const tones = new Map(), asking = new Map();
  /** The family nearest the colour a small picture has most of; null when it is all greys. */
  function nearest(data) {
    const sum = {};
    let all = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]], max = Math.max(r, g, b), d = max - Math.min(r, g, b);
      all += 255;
      if (d < 24) continue;
      const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
      const f = hue < 34 || hue >= 346 ? 'rust' : hue < 68 ? 'ochre' : hue < 155 ? 'moss' : hue < 195 ? 'spruce' : hue < 245 ? 'navy' : hue < 292 ? 'heather' : 'plum';
      sum[f] = (sum[f] || 0) + d;
    }
    const best = Object.entries(sum).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] > all * 0.03 ? best[0] : null;
  }
  /** What is known now; `then` when the cover has been looked at and says otherwise. */
  function tone(t, then) {
    if (t.adult) return 'wine'; // adult titles stand in their own colour everywhere
    const now = tones.get(t.id) || KIND[t.kind] || 'thistle';
    if (tones.has(t.id) || !t.thumb) return now;
    if (!asking.has(t.id)) {
      asking.set(t.id, new Promise((done) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => {
          const c = document.createElement('canvas'), g = c.getContext('2d');
          c.width = 16; c.height = 24;
          try { g.drawImage(i, 0, 0, 16, 24); tones.set(t.id, nearest(g.getImageData(0, 0, 16, 24).data) || 'thistle'); } catch (e) { /* its colours can't be read */ }
          done();
        };
        i.onerror = () => { asking.delete(t.id); done(); };
        i.src = t.thumb;
      }));
    }
    if (then) asking.get(t.id).then(() => { if (tones.has(t.id) && tones.get(t.id) !== now) then(tones.get(t.id)); });
    return now;
  }

  // ---------------------------------------------------------------- flags, by a title's country (sources.js, ORIGINS), 18 by 12
  const bars = (c, up) => c.map((x, i) => `<rect ${up ? `x="${i * 18 / c.length}" width="${18 / c.length}" height="12"` : `y="${i * 12 / c.length}" width="18" height="${12 / c.length}"`} fill="${x}"/>`).join('');
  const star = (x, y, r, c) => `<polygon fill="${c}" points="${Array.from({ length: 10 }, (_, i) => { const a = (i * 36 - 90) * Math.PI / 180, d = i % 2 ? r * 0.4 : r; return `${(x + d * Math.cos(a)).toFixed(2)},${(y + d * Math.sin(a)).toFixed(2)}`; }).join(' ')}"/>`;
  const trigram = (x, y, turn, cut) => `<g transform="translate(${x} ${y}) rotate(${turn})" stroke="#1B1820" stroke-width=".55">${[-0.85, 0, 0.85].map((d, i) => (cut.includes(i) ? `<path d="M-1.3 ${d}h1.1M.2 ${d}h1.1"/>` : `<path d="M-1.3 ${d}h2.6"/>`)).join('')}</g>`;
  const FLAGS = {
    Japan: '<rect width="18" height="12" fill="#fff"/><circle cx="9" cy="6" r="3.6" fill="#BC002D"/>',
    'South Korea': `<rect width="18" height="12" fill="#fff"/><g transform="rotate(33.7 9 6)"><path d="M6 6a3 3 0 0 1 6 0z" fill="#CD2E3A"/><path d="M6 6a3 3 0 0 0 6 0z" fill="#0047A0"/><circle cx="7.5" cy="6" r="1.5" fill="#CD2E3A"/><circle cx="10.5" cy="6" r="1.5" fill="#0047A0"/></g>${trigram(3.6, 2.7, -56, [])}${trigram(14.4, 2.7, 56, [0, 2])}${trigram(3.6, 9.3, 56, [1])}${trigram(14.4, 9.3, -56, [0, 1, 2])}`,
    'China, Hong Kong and Taiwan': `<rect width="18" height="12" fill="#DE2910"/>${star(3.4, 3.6, 2.1, '#FFDE00')}${[[6.6, 1.4], [7.9, 2.8], [7.9, 4.7], [6.6, 6.1]].map(([x, y]) => star(x, y, 0.8, '#FFDE00')).join('')}`,
    'United States': `${bars(Array.from({ length: 13 }, (_, i) => (i % 2 ? '#fff' : '#B22234')))}<rect width="8" height="6.46" fill="#3C3B6E"/>${Array.from({ length: 15 }, (_, i) => `<circle cx="${1.1 + (i % 5) * 1.45}" cy="${1.3 + Math.floor(i / 5) * 1.95}" r=".42" fill="#fff"/>`).join('')}`,
    'Spain and Latin America': '<rect width="18" height="12" fill="#AA151B"/><rect y="3" width="18" height="6" fill="#F1BF00"/><rect x="4" y="4.4" width="2" height="3" rx=".5" fill="#AA151B"/>',
    France: bars(['#0055A4', '#fff', '#EF4135'], true),
    'Brazil and Portugal': '<rect width="18" height="12" fill="#009C3B"/><path d="M9 1.3 16.6 6 9 10.7 1.4 6z" fill="#FFDF00"/><circle cx="9" cy="6" r="2.4" fill="#002776"/>',
    Indonesia: bars(['#CE1126', '#fff']), Thailand: bars(['#A51931', '#F4F5F8', '#2D2A4A', '#2D2A4A', '#F4F5F8', '#A51931']), Vietnam: `<rect width="18" height="12" fill="#DA251D"/>${star(9, 6.3, 3.6, '#FF0')}`,
  };

  // the switch over the catalog: the piece behind the adult choice is red (css); Nova's kit slides it
  if (root.document) root.document.addEventListener('pick', (e) => {
    const all = e.target.querySelectorAll ? [...e.target.querySelectorAll('button')] : [];
    if (all.some((b) => b.classList.contains('eighteen-seg'))) e.target.classList.toggle('grown', !!all[e.detail] && all[e.detail].classList.contains('eighteen-seg'));
  }, true);

  root.Ink = {
    /** Its country's flag, `fill` to cut it to its box; nothing where only the language is known. */
    flag: (country, fill) => (FLAGS[country] ? `<svg class="flag" viewBox="0 0 18 12"${fill ? ' preserveAspectRatio="xMidYMid slice"' : ''} role="img" aria-label="${I18n.T(country)}">${FLAGS[country]}</svg>` : ''),
    FAMILIES, KIND, nearest, tone, high,
    shelf: (n) => SHELVES[n % SHELVES.length],
    burst: (words) => `<span class="burst"><svg viewBox="0 0 60 60" aria-hidden="true"><polygon points="${BURST}"/></svg><span>${words}</span></span>`,
    /** Pages as dots, at most `most` of them; those up to where you are lit. */
    pages(done, all, most) { const n = Math.min(all, most), on = Math.max(done ? 1 : 0, Math.round(done / all * n)); return `<span class="pdots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>`; },
    /** A part of the whole (0 to 1), as ten pieces that fill: the score, and how far through a title you are. */
    pieces: (part) => `<div class="pieces" aria-hidden="true">${Array.from({ length: 10 }, (_, k) => `<i style="--k:${Math.round(Math.min(1, Math.max(0, part * 10 - k)) * 100)}%"></i>`).join('')}</div>`,
  };
})(typeof window !== 'undefined' ? window : globalThis);
