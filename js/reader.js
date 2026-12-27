/*
 * The reader. Pages turn one by one, left to right or right to left, or run top to bottom. A tap at a side turns the
 * page, one in the middle shows or hides the controls; a double tap or a pinch zooms a page.
 *
 * When a page won't load it is asked for again from a new server; when it still won't, the chapter goes on from its
 * next copy (another group, language or service), at the same page.
 */
(function (root) {
  NovaIcons.ICONS.bookmark = { d: ['M6 3.5h12v17l-6-5-6 5z'] }; // Nova has none
  const TURNS = [['ltr', 'Left to right', 'Right'], ['rtl', 'Right to left', 'Left'], ['down', 'Top to bottom', 'Down']]; // the last: where it goes, for its button
  const AHEAD = 4, { T, many } = I18n;
  const box = document.getElementById('reader');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const phone = (what, ...v) => { const b = root.KomikuAndroid; if (b && b[what]) b[what](...v); };
  const label = (c) => (c.num != null && c.num !== '' ? T('Chapter {n}', { n: c.num }) : c.name || T('One-shot'));
  let now = null; // { t, list, i, copy, urls, page, into, turn, load }; into: how far down the page to go back to
  let onClose = null;

  const chapter = () => now.list[now.i];
  const strip = () => box.querySelector('.pages');
  const sheets = () => [...box.querySelectorAll('.sheet[data-n]')];

  function open(t, list, i, place, closed) {
    onClose = closed;
    now = { t, list, i, copy: 0, urls: [], page: (place && place.page) || 0, into: (place && place.into) || 0, turn: Store.turn(t), load: 0 };
    box.hidden = false;
    box.className = '';
    box.innerHTML = `<div class="pages"></div>
      <div class="r-top"><button class="btn round" data-r="close" aria-label="${T('Back')}"><i data-i="back"></i></button>
        <button class="btn round" data-r="mark" aria-label="${T('Bookmark this page')}" aria-pressed="false"><i data-i="bookmark"></i></button></div>
      <div class="r-foot"><button class="r-grip" data-r="sheet" aria-label="${T('Reading options')}"><i></i></button>
        <div class="r-words" data-r="sheet"><div class="name">${esc(t.name)}</div><div class="detail"></div></div>
        <div class="r-more" hidden><div class="r-by"></div>
          <div class="seg soft" aria-label="${T('How pages turn')}">${TURNS.map(([id, name, short]) => `<button class="to-${id}" aria-label="${T(name)}" aria-pressed="${id === now.turn}"><i data-i="arrow"></i>${T(short)}</button>`).join('')}</div>
          <label class="r-dimmer"><i data-i="sun"></i><input type="range" min="0" max="75" value="${Store.prefs().dim || 0}" aria-label="${T('Dim the page')}"><i data-i="moon"></i></label>
          <div class="r-roll"><button class="btn" data-r="pace">${T(PACE[pace()])}</button><button class="btn" data-r="auto">${T('Auto scroll')}</button></div></div>
        <div class="r-line"><button class="btn round" data-r="prev" aria-label="${T('Previous chapter')}"><i data-i="prev"></i></button>
          <div class="r-bar"><input type="range" min="0" value="0" aria-label="${T('Page')}"><div class="r-flags"></div></div><span class="fig"></span>
          <button class="btn round" data-r="next" aria-label="${T('Next chapter')}"><i data-i="next"></i></button></div></div>
      <button class="r-hint" data-r="show" aria-label="${T('Show the controls')}"><i></i></button><div class="r-dim"></div>`;
    Nova.init(box);
    Ink.glide(box);
    lift(false);
    box.querySelector('.seg').addEventListener('pick', (e) => { now.turn = TURNS[e.detail][0]; Store.setTurn(t.id, now.turn); lay(); });
    const range = box.querySelector('.r-line input');
    range.addEventListener('input', () => { if (+range.value !== now.page) Nova.feel('step'); go(+range.value, false); });
    const dim = () => { box.querySelector('.r-dim').style.opacity = (Store.prefs().dim || 0) / 100; };
    box.querySelector('.r-dimmer input').addEventListener('input', (e) => { Store.setPref('dim', +e.target.value); dim(); });
    dim();
    phone('reading', true);
    phone('volumeKeys', !!Store.prefs().volume);
    load();
  }
  /** The full list, come after reading began on what is kept on the phone. The chapter being read stays as it is. */
  function update(t, list) {
    if (!now || now.t.id !== t.id) return;
    const me = chapter(), i = list.findIndex((c) => c.key === me.key);
    if (i < 0) return;
    now.list = list.map((c, k) => (k === i ? me : c));
    now.i = i;
    if (now.urls.length) { finish(); tell(); }
  }
  function close() {
    if (!now) return false;
    halt();
    keep();
    now = null;
    box.hidden = true;
    box.innerHTML = '';
    phone('reading', false);
    phone('volumeKeys', false);
    if (onClose) onClose();
    return true;
  }

  /** The chapter's pages from its first copy that has them, starting with the one being tried. */
  async function load() {
    halt();
    const turn = ++now.load, c = chapter(), here = c.copies.filter((x) => !x.link);
    const mine = () => now && now.load === turn;
    now.urls = [];
    tell();
    strip().className = 'pages';
    strip().innerHTML = '<div class="sheet" style="height:100%"><div class="wait">' + T('Getting the pages') + '</div></div>';
    let error = null;
    for (; now.copy < here.length; now.copy++) {
      try {
        const urls = await Sources.pages(here[now.copy]);
        if (!mine()) return;
        now.urls = urls;
        now.page = Math.min(now.page, urls.length - 1);
        return lay();
      } catch (e) { error = e; if (!mine()) return; }
    }
    strip().innerHTML = `<div class="sheet" style="height:100%"><div class="wait"><span>${esc(error ? error.message : T('This chapter isn’t in the app.'))}</span>
      ${error ? '<button class="btn" data-r="again">' + T('Try again') + '</button>' : ''}</div></div>`;
  }

  /** The pages laid out the way they turn, the one you're on in view. */
  function lay() {
    const el = strip();
    if (!now.urls.length) return;
    el.className = 'pages ' + (now.turn === 'down' ? 'down' : 'across');
    halt();
    box.querySelector('.r-roll').hidden = now.turn !== 'down';
    el.dir = now.turn === 'rtl' ? 'rtl' : 'ltr';
    el.innerHTML = now.urls.map((u, n) => `<div class="sheet" data-n="${n}"><div class="wait">${n + 1}</div></div>`).join('')
      + '<div class="sheet end"></div>';
    finish();
    now.failed = new Map();
    if (now.turn !== 'down') now.into = 0;
    const range = box.querySelector('.r-line input');
    range.max = now.urls.length - 1;
    range.dir = box.querySelector('.r-flags').dir = el.dir;
    el.onscroll = scrolled;
    go(now.page, false);
    near();
    tell();
  }
  function finish() {
    const more = nextAt(), copy = chapter().copies.filter((x) => !x.link)[now.copy];
    const el = strip().querySelector('.end'), n = now.urls.length, left = new Set(now.list.slice(now.i + 1).filter((c) => !same(c, chapter()) && c.copies.some((x) => !x.link)).map((c) => c.key)).size, t = now.t;
    const paint = (f) => { el.style.cssText = Ink.high(f); };
    paint(Ink.tone(t, (f) => { if (el.isConnected) paint(f); }));
    el.innerHTML = `<div class="end-words"><span class="lbl">${esc(label(chapter()))}</span><h2 class="end-title">${T('The end')}</h2>${Ink.pages(n, n, 22)}
        <span class="sub">${left ? T('{x}, {left} to go.', { x: many(n, 'page'), left: many(left, 'chapter') }) : T('{x}. That’s the last one for now.', { x: many(n, 'page') })}</span></div>
      <div class="end-foot">${more >= 0 ? `<button class="glow shelf next-up" style="--light:var(--light-${Ink.tone(t)})" data-r="next">${t.thumb ? `<img alt="" src="${esc(t.thumb)}">` : ''}<span class="words"><span class="kicker">${T('Next')}</span><span class="shelf-name">${esc(label(now.list[more]))}</span>${now.list[more].name ? `<span class="shelf-sub">${esc(now.list[more].name)}</span>` : ''}</span><span class="disc"><i data-i="next"></i></span></button>` : ''}
        <button class="btn" data-r="close">${T('Back to the title')}</button><span class="hint">${esc(credit(copy))}</span></div>`;
    NovaIcons.render(el);
  }
  const credit = (c) => (c.src === 'off' ? credit({ ...c, src: c.from }) : c.src === 'md' ? T('By {x}, on MangaDex', { x: c.group }) : c.src === 'pc' ? `${T('By {x}', { x: c.group })}. CC BY 4.0, peppercarrot.com` : c.src === 'ia' ? T('From the Internet Archive') : T('Your own file'));

  function scrolled() {
    if (!now || !now.urls.length) return;
    const el = strip();
    let at;
    if (now.turn === 'down') {
      const mid = el.scrollTop + el.clientHeight / 2;
      at = sheets().findIndex((s) => s.offsetTop + s.offsetHeight > mid);
      if (at < 0 || el.scrollTop + el.clientHeight >= el.scrollHeight - 2) at = now.urls.length - 1;
    } else at = Math.min(now.urls.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
    if (at !== now.page) { now.page = at; near(); tell(); }
    clearTimeout(settling);
    settling = setTimeout(keep, 250);
  }
  /** Where you are, to the spot: the page and how far down it the middle of the screen is, and whether the chapter's end came into view. */
  let settling = 0;
  function keep() {
    clearTimeout(settling);
    if (!now || !now.urls.length || now.into) return; // still on its way back to a spot
    const el = strip(), s = sheets()[now.page], end = el.querySelector('.end'), down = now.turn === 'down';
    if (!s || !end) return;
    const into = down && s.classList.contains('ok') ? Math.max(0, Math.min(1, (el.scrollTop + el.clientHeight / 2 - s.offsetTop) / s.offsetHeight)) : 0;
    const over = down ? end.offsetTop < el.scrollTop + el.clientHeight * 0.75 : Math.round(Math.abs(el.scrollLeft) / el.clientWidth) >= now.urls.length;
    if (over && !now.over) box.classList.add('quiet'); // the controls make way for the splash page
    now.over = over;
    Store.setPlace(now.t, chapter(), now.page, now.urls.length, into, over);
  }
  /** Back at the spot on a tall page, once the page is there to have one. */
  function settle(s, n) {
    if (!now.into || n !== now.page || now.turn !== 'down') return;
    const el = strip(), into = now.into;
    el.scrollTo({ top: s.offsetTop + into * s.offsetHeight - el.clientHeight / 2, behavior: 'instant' });
    now.into = 0;
  }
  /** Loads the page in view, those just ahead and the one before. */
  function near() {
    sheets().slice(Math.max(0, now.page - 1), now.page + AHEAD + 1).forEach((s) => { if (!s.querySelector('img')) picture(s); });
    Store.setPlace(now.t, chapter(), now.page, now.urls.length, now.into);
  }
  function picture(s) {
    const n = +s.dataset.n, img = new Image(), turn = now.load;
    img.alt = T('Page {n}', { n: n + 1 });
    img.draggable = false;
    img.onload = () => { s.classList.add('ok'); if (now && now.load === turn) settle(s, n); };
    img.onerror = () => { img.remove(); if (now && now.load === turn) broken(s, n); };
    img.src = now.urls[n];
    s.append(img);
  }
  async function broken(s, n) {
    const turn = now.load, tries = (now.failed.get(n) || 0) + 1, here = chapter().copies.filter((x) => !x.link);
    now.failed.set(n, tries);
    if (tries === 1) {
      try { // MangaDex's servers change every few minutes: ask where the pages are now
        const urls = await Sources.pages(here[now.copy]);
        if (!now || now.load !== turn) return;
        if (urls.length === now.urls.length) { now.urls = urls; return picture(s); }
      } catch (e) { /* the next copy */ }
      if (!now || now.load !== turn) return;
    }
    // only the page being read moves the chapter to another copy; one further on waits its turn
    if (n === now.page && now.copy + 1 < here.length) { now.copy++; return load(); }
    s.querySelector('.wait').innerHTML = `<span>${T('Page {n} didn’t load.', { n: n + 1 })}</span><button class="btn" data-r="page">${T('Try again')}</button>`;
  }

  function go(n, smooth) {
    const el = strip(), all = [...el.children], s = all[Math.max(0, Math.min(all.length - 1, n))];
    if (!s) return;
    unzoom();
    const behavior = smooth && !Motion.still() ? 'smooth' : 'instant';
    if (now.turn === 'down') el.scrollTo({ top: s.offsetTop, behavior });
    else el.scrollTo({ left: (now.turn === 'rtl' ? -1 : 1) * all.indexOf(s) * el.clientWidth, behavior });
    if (n < now.urls.length && n !== now.page && !smooth) { now.page = n; near(); tell(); }
  }
  const same = (a, b) => a.key === b.key;
  function nextAt() { for (let k = now.i + 1; k < now.list.length; k++) if (!same(now.list[k], chapter()) && now.list[k].copies.some((c) => !c.link)) return k; return -1; }
  function prevAt() { for (let k = now.i - 1; k >= 0; k--) if (now.list[k].copies.some((c) => !c.link)) return k; return -1; }
  function jump(k) { if (k < 0) return; now.i = k; now.copy = 0; now.page = 0; now.into = 0; load(); }

  function tell() {
    const c = chapter(), here = c.copies.filter((x) => !x.link), copy = here[Math.min(now.copy, here.length - 1)];
    const lang = copy && copy.lang ? T(Sources.named(Sources.LANGS, copy.lang)) : '';
    box.querySelector('.r-foot .detail').textContent = [label(c), lang, copy && copy.src === 'off' ? T('on this phone') : ''].filter(Boolean).join(' · ');
    box.querySelector('.r-by').textContent = copy && (copy.src === 'md' || copy.from === 'md') ? T('By {x}', { x: copy.group }) : '';
    box.querySelector('.r-line .fig').textContent = now.urls.length ? `${now.page + 1} / ${now.urls.length}` : '';
    box.querySelector('.r-line input').value = now.page;
    const m = box.querySelector('[data-r="mark"]'), on = Store.isMarked(now.t.id, c.key, now.page);
    m.disabled = !now.urls.length;
    if (String(on) !== m.getAttribute('aria-pressed')) {
      m.setAttribute('aria-pressed', on);
      m.classList.toggle('on', on);
      m.innerHTML = `<i data-i="bookmark"${on ? ' data-on' : ''}></i>`;
      NovaIcons.render(m);
    }
    flags();
    box.querySelector('[data-r="prev"]').disabled = prevAt() < 0;
    box.querySelector('.r-foot [data-r="next"]').disabled = nextAt() < 0;
  }

  /** The chapter's bookmarks, a flag each over the page bar. */
  function flags() {
    const n = now.urls.length, at = Store.marksOf(now.t.id).filter((m) => m.key === chapter().key && m.page < n).map((m) => m.page);
    const html = at.map((p) => `<button data-r="flag" data-to="${p}" aria-label="${T('Go to the bookmark on page {n}', { n: p + 1 })}" style="--at:${n > 1 ? p / (n - 1) * 100 : 0}%"><i></i></button>`).join('');
    const el = box.querySelector('.r-flags');
    if (now.flags === html && el.childElementCount === at.length) return;
    now.flags = html;
    el.innerHTML = html;
    box.classList.toggle('flagged', at.length > 0);
  }

  // ---------------------------------------------------------------- hands off: the page scrolls on its own, volume keys turn it
  const PACE = ['Slow', 'Medium', 'Fast'], pace = () => (PACE[Store.prefs().pace] ? Store.prefs().pace : 1);
  let rolling = 0;
  const halt = () => { cancelAnimationFrame(rolling); rolling = 0; };
  /** Scrolls until a finger touches the screen or the chapter ends. */
  function roll() {
    halt();
    const el = strip();
    let last = 0, at = el.scrollTop;
    const step = (time) => {
      if (!now || now.turn !== 'down') return halt();
      if (last) { at += Math.min(100, time - last) * [0.035, 0.07, 0.13][pace()]; el.scrollTop = at; }
      last = time;
      rolling = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 ? 0 : requestAnimationFrame(step);
    };
    rolling = requestAnimationFrame(step);
  }
  /** A volume key: 1 goes on, -1 goes back. */
  function key(way) {
    if (!now || !now.urls.length) return;
    halt();
    now.into = 0;
    const el = strip();
    if (now.turn === 'down') return el.scrollBy({ top: way * el.clientHeight * 0.8, behavior: Motion.still() ? 'instant' : 'smooth' });
    go(Math.max(0, Math.round(Math.abs(el.scrollLeft) / el.clientWidth) + way), true);
  }

  // ---------------------------------------------------------------- the finger
  let zoom = null; // { s, img, w, h, k }: the page zoomed, its size at 1, how much
  function unzoom() {
    if (!zoom) return;
    zoom.s.classList.remove('zoom');
    zoom.img.style.cssText = '';
    strip().classList.remove('zoomed');
    // the strip was still while zoomed; hold it on the same page
    zoom = null;
  }
  /** Zooms a page to `k` times its size, what is under (x, y) staying there. */
  function zoomTo(s, k, x, y) {
    const img = s && s.querySelector('img');
    if (!img || !s.classList.contains('ok') || now.turn === 'down') return;
    if (k <= 1.02) return unzoom();
    if (!zoom || zoom.s !== s) {
      unzoom();
      const fit = Math.min(s.clientWidth / img.naturalWidth, s.clientHeight / img.naturalHeight);
      zoom = { s, img, w: img.naturalWidth * fit, h: img.naturalHeight * fit, k: 1 };
      s.classList.add('zoom');
      strip().classList.add('zoomed');
      img.style.width = zoom.w + 'px';
      img.style.height = zoom.h + 'px';
    }
    const r = img.getBoundingClientRect(), fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    zoom.k = Math.min(5, k);
    img.style.width = zoom.w * zoom.k + 'px';
    img.style.height = zoom.h * zoom.k + 'px';
    const q = img.getBoundingClientRect();
    s.scrollLeft += q.left + fx * q.width - x;
    s.scrollTop += q.top + fy * q.height - y;
  }
  let tapped = 0, single = 0, pinch = null;
  const quiet = () => { lift(false); box.classList.remove('slid'); box.classList.toggle('quiet'); };
  /** The card swiped away, leaving a hint at the bottom, or back. */
  const slide = (away) => { lift(false); box.classList.toggle('slid', away); box.classList.toggle('quiet', away); };
  /** Opens or shuts the card at the bottom: how pages turn, dimming, scrolling on its own. */
  function lift(on) {
    box.classList.toggle('more', on);
    box.querySelector('.r-more').hidden = !on;
    box.querySelector('.r-grip').setAttribute('aria-expanded', on);
  }
  // a swipe up on the card opens it; one down shuts it, the next slides it away; one up on what is left brings it back
  let from = null, swiped = false;
  box.addEventListener('pointerdown', (e) => { swiped = false; from = e.target.closest('.r-foot, .r-hint') && !e.target.closest('input') ? e.clientY : null; });
  box.addEventListener('pointerup', (e) => {
    if (!now || from === null) return;
    const by = e.clientY - from;
    from = null;
    if (Math.abs(by) > 24) {
      swiped = true;
      if (box.classList.contains('quiet')) { if (by < 0) slide(false); } else if (by < 0) lift(true); else if (box.classList.contains('more')) lift(false); else slide(true);
    }
  });
  box.addEventListener('click', (e) => {
    if (!now) return;
    if (swiped) { swiped = false; return; }
    const b = e.target.closest('[data-r]');
    if (b) {
      const what = b.dataset.r;
      if (!b.classList.contains('round')) Nova.feel('tap');
      if (what === 'close') close();
      else if (what === 'next') jump(nextAt());
      else if (what === 'prev') jump(prevAt());
      else if (what === 'mark') { Store.toggleMark(now.t, chapter(), now.page); tell(); }
      else if (what === 'sheet') lift(!box.classList.contains('more'));
      else if (what === 'show') slide(false);
      else if (what === 'flag') { // where two sit close, the one nearest the finger
        const off = (f) => { const r = f.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - e.clientX); };
        const f = e.detail ? [...b.parentNode.children].reduce((x, y) => (off(y) < off(x) ? y : x)) : b;
        now.into = 0;
        go(+f.dataset.to, false);
      } else if (what === 'auto') { lift(false); box.classList.add('quiet'); roll(); }
      else if (what === 'pace') { Store.setPref('pace', (pace() + 1) % PACE.length); b.textContent = T(PACE[pace()]); }
      else if (what === 'again') { now.copy = 0; load(); }
      else if (what === 'page') { const s = b.closest('.sheet'); s.querySelector('.wait').textContent = +s.dataset.n + 1; now.failed.delete(+s.dataset.n); broken(s, +s.dataset.n); }
      return;
    }
    if (e.target.closest('.r-top, .r-foot, .r-hint')) return;
    const { clientX: x, clientY: y } = e, sheet = e.target.closest('.sheet[data-n]');
    if (e.timeStamp - tapped < 280 && now.turn !== 'down') { // a second tap: zoom in, or back
      clearTimeout(single);
      tapped = 0;
      return zoomTo(sheet, zoom ? 1 : 2.2, x, y);
    }
    tapped = e.timeStamp;
    const side = x < innerWidth * 0.28 ? -1 : x > innerWidth * 0.72 ? 1 : 0;
    clearTimeout(single);
    single = setTimeout(() => {
      if (!now) return;
      if (!side || zoom || now.turn === 'down' || !now.urls.length) return quiet();
      const el = strip(), at = Math.round(Math.abs(el.scrollLeft) / el.clientWidth), to = at + side * (now.turn === 'rtl' ? -1 : 1);
      if (to >= 0) go(to, true);
    }, now.turn === 'down' ? 0 : 280);
  });
  const span = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  box.addEventListener('touchstart', (e) => {
    if (!now || e.touches.length !== 2 || now.turn === 'down') return;
    const s = e.target.closest('.sheet[data-n]');
    pinch = s && { s, d: span(e.touches), k: zoom ? zoom.k : 1 };
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const [a, b] = e.touches;
    zoomTo(pinch.s, Math.max(1.03, pinch.k * span(e.touches) / pinch.d), (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
  }, { passive: false });
  box.addEventListener('touchend', (e) => { if (pinch && e.touches.length < 2) { pinch = null; if (zoom && zoom.k < 1.15) unzoom(); } });
  // a finger on the page: it goes where you take it, not back to the spot
  for (const what of ['pointerdown', 'wheel']) box.addEventListener(what, () => { halt(); if (now) now.into = 0; }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { halt(); keep(); } });
  root.addEventListener('resize', () => { 
    if (!now || !now.urls.length) return;
    const p = Store.place(now.t.id), s = sheets()[now.page]; // the page's own height changed: the same spot is elsewhere
    if (now.turn === 'down' && !now.into && p && p.page === now.page) now.into = p.into;
    go(now.page, false);
    if (s && s.classList.contains('ok')) settle(s, now.page);
  });
  document.addEventListener('keydown', (e) => {
    if (!now) return;
    const step = { ArrowRight: now.turn === 'rtl' ? -1 : 1, ArrowLeft: now.turn === 'rtl' ? 1 : -1 }[e.key];
    if (step && now.turn !== 'down' && e.target.type !== 'range') go(Math.max(0, now.page + step), true);
  });

  root.Reader = { open, close, key, update, label, TURNS, esc, phone };
})(window);
