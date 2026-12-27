/*
 * KOMA's pages: the catalog with its search, My list (saved, reading, shelves), Settings (how pages turn, the
 * services), a title's page over them, and the dialogs. The reader is reader.js.
 */
(function (root) {
  const { esc, label, phone } = Reader, { T, many } = I18n;
  if (root.KomikuAndroid) root.NovaAndroid = root.KomikuAndroid; // where Nova looks for the phone's light tick
  const $ = (id) => document.getElementById(id);
  const icon = (n, on) => `<i data-i="${n}"${on ? ' data-on' : ''}></i>`;
  const named = (list, id) => T(Sources.named(list, id));
  const statusOf = (t) => named(Sources.STATUSES, t.status);
  const KINDS = [['', 'All', 'thistle'], ['ja', 'Manga', 'heather'], ['ko', 'Manhwa', 'moss'], ['zh', 'Manhua', 'plum'], ['us', 'American', 'navy']];
  /** American comics (the Archive, Comic Vine, Metron) are put away for now: the `american` preference brings them back. */
  const american = () => !!Store.prefs().american;
  const kinds = () => KINDS.filter(([id]) => id !== 'us' || american());
  const SORTS = [['', 'Popular'], ['updated', 'Updated'], ['newest', 'Newest'], ['rating', 'Highest rated'], ['added', 'Recently added'], ['name', 'By name']];
  const KIND_FLAG = { ja: 'Japan', ko: 'South Korea', zh: 'China, Hong Kong and Taiwan', us: 'United States' };
  const blank = () => ({ text: '', genres: [], without: [], any: false, demo: '', author: null, origin: '', lang: '', year: null, status: '', sort: '', shelf: '', adult: Store.prefs().adult ? 'all' : '' });
  const SHELVES = [['all', 'Everything'], ['', 'All ages'], ['only', '+18']];

  // ---------------------------------------------------------------- covers
  /** A cover, its country's flag in a corner. An adult title's stands in its own colour, told by a tag. */
  /** What stands where something is still coming, its own size: covers, or a list's rows. Drawn again, it goes on from where it was (gone: ms since the first time). */
  const line = (w, size) => `<span class="blank line" style="width:${w}%;font-size:${size}px"></span>`;
  const heldCovers = (n) => `<span class="held"><span class="pic blank"></span>${line(80, 14)}${line(45, 12)}</span>`.repeat(n);
  const heldRows = (gone) => `<div class="card list" aria-busy="true" style="--gone:${Math.round(gone)}ms">${[34, 28, 40, 30].map((w) => `<div class="row" aria-hidden="true"><span class="words">${line(w, 16)}${line(w + 22, 14)}</span></div>`).join('')}</div>`;
  /** What didn't load, said in its place, with what to do about it. */
  const failed = (words, act, name) => `<div class="failed" role="status"><p>${esc(words)}</p><button class="btn" data-act="${act}">${T(name)}</button></div>`;
  const pic = (t, big) => `<span class="pic${t.adult ? ' grown' : ''}">${big ? '' : Ink.flag(t.origin)}${t.adult && !big ? '<span class="tag small eighteen">+18</span>' : ''}<span class="none">${esc(t.name)}</span>${t.thumb ? `<img alt="" loading="lazy" draggable="false" src="${esc(big ? t.cover || t.thumb : t.thumb)}">` : ''}</span>`;
  const known = new Map(); // titles on screen, by id
  function cover(t, detail, fresh) {
    known.set(t.id, t);
    return `<button class="cover" data-open="${esc(t.id)}">${pic(t)}${fresh ? Ink.burst(T('{n} new', { n: fresh })) : ''}<span class="name">${esc(t.name)}</span><span class="detail">${esc(detail)}</span></button>`;
  }
  document.addEventListener('load', (e) => { if (e.target.matches && e.target.matches('.pic img')) e.target.classList.add('in'); }, true);
  document.addEventListener('error', (e) => { 
    if (!e.target.matches || !e.target.matches('.pic img, .mono img')) return;
    // no connection: a title kept on the phone has its cover there too
    const at = e.target.closest('[data-for], [data-open], [data-resume]'), k = Store.keptOf(at ? at.dataset.for || at.dataset.open || at.dataset.resume : open ? open.t.id : '')[0];
    if (k && !e.target.dataset.kept) { e.target.dataset.kept = '1'; e.target.src = keptCover(k); } else e.target.remove();
  }, true);
  const keptCover = (k) => `/kept/${encodeURIComponent(k.copy.id)}/cover`;
  const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
  const total = (id) => Store.keptOf(id).reduce((n, c) => n + c.bytes, 0);
  /** Where you are in a title, in words. */
  const spotName = (r) => `${label(r.chapter)} · ${r.over ? T('finished') : T('page {n} of {all}', { n: r.page + 1, all: r.pages })}`;

  // ---------------------------------------------------------------- the catalog
  let q = blank(), filters = false, page = 0, more = false, asked = 0, busy = false;
  const picked = () => [q.genres.length + q.without.length, q.demo, q.author, q.origin, q.lang, q.year, q.status].filter(Boolean).length;
  const everySeries = () => q.origin === 'us' && q.shelf === 'all';

  function catalog() {
    const el = $('page-catalog');
    el.innerHTML = `<form class="find">${icon('search')}<input id="find" type="search" enterkeyhint="search" autocomplete="off" placeholder="${T('Search by title')}" aria-label="${T('Search by title')}" value="${esc(q.text)}">
        <button type="button" class="btn round" data-act="filters" aria-label="${T('Filters')}">${icon('filter')}</button></form>
      <div id="filters"></div><div id="going"></div>
      <div class="lift"><div class="kinds" style="--n:${kinds().length}" role="group" aria-label="${T('Kind')}">${kinds().map(([id, name, f]) => `<button class="kind" data-kind="${id}" aria-pressed="${id === q.origin}"><span class="face"><span class="pic" style="--light:var(--light-${f})"></span>${KIND_FLAG[id] ? Ink.flag(KIND_FLAG[id]) : ''}</span><b>${T(name)}</b></button>`).join('')}</div>
      <div id="picked"></div><div id="shelf"></div>
      <div class="sec-head"><h2 class="section" id="found"></h2><button class="sec-state" data-act="sort"></button></div>
      <div class="covers" id="covers"></div><div id="tail"></div></div>`;
    Nova.init(el);
    el.querySelector('.find').addEventListener('submit', (e) => { e.preventDefault(); $('find').blur(); });
    let typing = 0;
    $('find').addEventListener('input', (e) => { clearTimeout(typing); typing = setTimeout(() => { q.text = e.target.value; find(); }, 500); });
    going();
    parts();
    find().then(faces);
  }
  /** Each kind's button wears the cover of a popular title of its own, never an adult one; chosen anew every week. */
  const FACES = 'komiku-faces';
  async function faces() {
    let had = {};
    try { had = JSON.parse(root.localStorage.getItem(FACES)) || {}; } catch (e) { /* none yet */ }
    const paint = () => document.querySelectorAll('#page-catalog .kind').forEach((b) => {
      const src = (had.covers || {})[b.dataset.kind], p = b.querySelector('.pic');
      if (!src || p.dataset.src === src) return;
      p.dataset.src = src;
      p.querySelectorAll('img').forEach((i) => i.remove());
      p.insertAdjacentHTML('beforeend', `<img alt="" draggable="false" src="${esc(src)}">`);
    });
    paint();
    if (Date.now() - had.at < 6048e5) return;
    try {
      const lists = [];
      for (const id of ['ja', 'ko', 'zh']) lists.push((await Sources.search({ text: '', genres: [], origin: id, adult: '' }, 0)).items.filter((t) => t.thumb && !t.adult));
      // of those known to have something to read here, or not known to have nothing
      const known = await Sources.sure(lists.flat()), good = new Map(lists.flat().map((t, k) => [t.id, known[k]]));
      const [ja, ko, zh] = lists.map((l) => [...l.filter((t) => good.get(t.id)), ...l.filter((t) => good.get(t.id) === null)]);
      had = { at: Date.now(), covers: { '': (ja[1] || {}).thumb, ja: (ja[0] || {}).thumb, ko: (ko[0] || {}).thumb, zh: (zh[0] || {}).thumb } };
      root.localStorage.setItem(FACES, JSON.stringify(had));
    } catch (e) { return; /* the next time it opens */ }
    paint();
  }
  /** What you read last, each a tap from where you left it: one card in the middle, its neighbours cut the same on both sides, its art
      out of focus behind it all the way up. The next slides in after a while. */
  const REEL = 6, GAP = 12;
  let sized = null;
  function going() {
    const all = Store.reading().filter((x) => Store.shows(x.title)).slice(0, REEL), n = all.length, el = $('going'), pad = n > 1 ? 2 : 0;
    if (sized) sized.disconnect();
    const tint = (r) => (f) => el.querySelectorAll(`[data-resume="${CSS.escape(r.title.id)}"]`).forEach((c) => c.style.setProperty('--light', `var(--light-${f})`));
    const card = (r, again) => `<button class="glow shelf go" style="--light:var(--light-${Ink.tone(r.title, tint(r))})" data-resume="${esc(r.title.id)}"${again ? ' aria-hidden="true" tabindex="-1"' : ''}>
      ${r.title.thumb ? `<span class="pic art"><img alt="" draggable="false" src="${esc(r.title.cover || r.title.thumb)}"></span>` : ''}
      <span class="words"><span class="kicker">${T('Continue')}</span><span class="shelf-name">${esc(r.title.name)}${eighteen(r.title)}</span><span class="shelf-sub">${esc(spotName(r))}</span>${Ink.pages(r.page + 1, r.pages, 16)}</span></button>`;
    all.forEach((r) => known.set(r.title.id, r.title));
    // two more at each end, the same ones again, so there is always a neighbour on both sides and going round never runs backwards
    el.innerHTML = !n ? '' : `<div class="aura" aria-hidden="true">${all.map((r) => (r.title.thumb ? `<img alt="" src="${esc(r.title.thumb)}">` : '<span></span>')).join('')}</div>
      <div class="reel">${Array.from({ length: n + 2 * pad }, (_, k) => card(all[(k - pad + 2 * n) % n], k < pad || k >= n + pad)).join('')}</div>${n > 1 ? `<div class="reel-at" aria-hidden="true">${all.map(() => '<i></i>').join('')}</div>` : ''}`;
    if (!n) return;
    const reel = el.querySelector('.reel'), marks = el.querySelectorAll('.reel-at i'), art = el.querySelector('.aura').children;
    let at = 0;
    const step = () => reel.firstElementChild.getBoundingClientRect().width + GAP, to = (k, behavior) => reel.scrollTo({ left: k * step(), behavior });
    // the mark fills while its card waits; once full, the next card comes
    const mark = () => { marks.forEach((m, k) => { m.className = ''; if (k === at) { void m.offsetWidth; m.className = 'on'; } }); [...art].forEach((a, k) => a.classList.toggle('on', k === at)); };
    mark();
    // back at its card whenever its room changes, and when the page is shown again; its art starts at the very top of the screen
    sized = new ResizeObserver(() => { if (!el.offsetWidth) return; el.style.setProperty('--up', `${el.offsetTop}px`); if (n > 1) to(at + pad, 'instant'); });
    sized.observe(el); sized.observe($('filters'));
    if (n < 2) return;
    reel.addEventListener('scroll', () => {
      if (!reel.clientWidth) return;
      const w = step(), left = reel.scrollLeft, now = (((Math.round(left / w) - pad) % n) + n) % n;
      if (now !== at) { at = now; mark(); }
      if (Math.abs(left - (n + pad) * w) < 2) to(pad, 'instant'); else if (Math.abs(left - (pad - 1) * w) < 2) to(n + pad - 1, 'instant');
    }, { passive: true });
    el.lastElementChild.addEventListener('animationend', () => {
      if (!$('title').hidden || !$('reader').hidden || !$('layer').hidden) return mark(); // something is open over it
      to(at + pad + 1, 'smooth');
    });
    reel.addEventListener('pointerdown', () => el.classList.add('held'));
    for (const what of ['pointerup', 'pointercancel', 'pointerleave']) reel.addEventListener(what, () => el.classList.remove('held'));
  }
  function origin(id) {
    // the services name genres and people their own way, so those picked for one mean nothing to the other
    if ((q.origin === 'us') !== (id === 'us')) { q.genres = []; q.without = []; q.any = false; q.demo = ''; q.author = null; q.shelf = ''; }
    q.origin = id;
    document.querySelectorAll('#page-catalog .kind').forEach((c) => c.setAttribute('aria-pressed', c.dataset.kind === id));
    parts();
    find();
  }
  const fields = () => [
    ['tags', 'Tags', [q.genres.map((g) => T(g.name)).join(q.any ? T(' or ') : ', '), q.without.length ? T('not {x}', { x: q.without.map((g) => T(g.name)).join(', ') }) : ''].filter(Boolean).join(' · ')],
    ...(q.origin === 'us' ? [] : [['demo', 'Made for', named(Sources.DEMOS, q.demo)]]), ['author', 'Author', q.author && q.author.name],
    ['origin', 'Country of origin', named(Sources.ORIGINS, q.origin)], ['lang', 'Language', named(Sources.LANGS, q.lang)],
    ['year', 'Year', q.year], ['status', 'Status', named(Sources.STATUSES, q.status)]];
  const GLOW = ['rust', 'heather', 'moss', 'plum', 'spruce', 'ochre', 'navy'];
  /** What depends on what's picked: the search's rows, the American shelf's switch, how the list is sorted. */
  function parts() {
    const f = $('filters'), n = picked(), all = everySeries();
    // each a tile; one that is set wears a light, as a title's card does
    f.innerHTML = !filters ? '' : all ? '<p class="hint" style="padding:0 2px 16px">' + T('Comic Vine and Metron are searched by title only.') + '</p>'
      : `<div class="filters tiles-by">${fields().map(([id, name, v], k) => `<button data-pick="${id}"${v ? ` class="set" style="--light:var(--light-${GLOW[k % GLOW.length]})"` : ''}><small>${T(name)}</small><b>${esc(v || T('Any'))}</b></button>`).join('')}</div>
      ${n ? `<div class="picked-sum"><span>${many(n, 'filter')}</span><button data-act="clear">${T('Clear all')}</button></div>` : ''}`;
    // the tags picked stay in sight with the filters shut, each a tap from going
    $('picked').innerHTML = all ? '' : [...q.genres.map((g) => ['', g]), ...q.without.map((g) => ['Not {x}', g]), ...(q.demo ? [['', { id: 'demo', name: named(Sources.DEMOS, q.demo) }]] : [])]
      .map(([not, g]) => { const name = esc(T(not || '{x}', { x: T(g.name) })); return `<button class="tag pick${not ? ' out' : ' in'}" data-untag="${esc(g.id)}" aria-label="${T('Remove {x}', { x: name })}">${name}${icon('close')}</button>`; }).join('');
    NovaIcons.render($('picked'));
    const b = document.querySelector('[data-act="filters"]');
    b.classList.toggle('on', filters);
    b.innerHTML = `${icon('filter')}${n ? `<b>${n}</b>` : ''}`;
    b.setAttribute('aria-label', n ? T('Filters, {n} picked', { n }) : T('Filters'));
    NovaIcons.render(b);
    b.setAttribute('aria-expanded', filters);
    const s = $('shelf');
    s.innerHTML = q.origin !== 'us' ? (Store.prefs().adult ? `<div class="seg${q.adult === 'only' ? ' grown' : ''} block">${SHELVES.map(([id, name]) => `<button${id === 'only' ? ' class="eighteen-seg"' : ''} aria-pressed="${id === q.adult}">${T(name)}</button>`).join('')}</div>` : '') : `<div class="seg block"><button aria-pressed="${!all}">${T('To read here')}</button><button aria-pressed="${all}">${T('Every series')}</button></div>`;
    Nova.init(f); Nova.init(s);
    const seg = s.querySelector('.seg');
    if (seg) seg.addEventListener('pick', (e) => { if (q.origin === 'us') q.shelf = e.detail ? 'all' : ''; else q.adult = SHELVES[e.detail][0]; parts(); find(); });
    document.querySelector('[data-act="sort"]').textContent = q.text.trim() && !q.sort && q.origin !== 'us' ? T('Best match') : T(SORTS.find(([id]) => id === q.sort)[1]);
  }
  const asking = () => ({ ...q, genres: q.genres.map((g) => g.id), without: q.without.map((g) => g.id) });
  async function find(again) {
    const began = performance.now();
    if (!again) {
      page = 0; more = false; parts();
      // what was there stays until the new arrives, but never an adult cover once those are to be hidden
      if (!q.adult && $('page-catalog').querySelector('.covers .grown')) { $('covers').innerHTML = ''; $('tail').innerHTML = ''; }
      if ($('tail').querySelector('.cover')) Nova.busy($('tail')); else $('tail').innerHTML = '';
      Nova.busy($('covers'), $('tail').children.length ? '' : heldCovers(9));
    }
    const turn = ++asked;
    busy = true;
    try {
      const r = await Sources.search(asking(), page), near = r.close || [], known = await Sources.sure([...r.items, ...near]);
      if (turn !== asked) return;
      more = r.more;
      if (!again) { Nova.ready($('covers')); Nova.ready($('tail')); $('covers').innerHTML = ''; }
      const one = (t) => cover(t, t.aka ? T('Also {x}', { x: t.aka }) : [t.kind === 'Comic' ? '' : t.kind, t.year].filter(Boolean).join(' · ') || statusOf(t));
      const had = r.items.filter((t, k) => known[k]), close = near.filter((t, k) => known[r.items.length + k]);
      $('covers').insertAdjacentHTML('beforeend', had.map(one).join(''));
      $('found').textContent = r.total ? many(r.total, 'title') : '';
      if (!again) Motion.cascade([...$('covers').children].filter(Nova.inView), 0, 30);
      const typed = q.text.trim(), out = [...r.items, ...near].filter((t, k) => known[k] === false);
      const tail = (looking) => {
        const hidden = typed && q.origin !== 'us' && !q.adult && (!r.total || near.length) ? `<p class="hint">${T(Store.prefs().adult ? '+18 titles weren’t searched. Pick Everything to include them.' : '+18 titles weren’t searched. Turn them on in Settings.')}</p>` : '';
        const some = out.slice(0, 4).map((t) => t.name).join(', '), none = typed && !page && out.length ? `<p class="hint">${T('Found, but with no chapters to read here: {x}.', { x: esc(out.length > 4 ? T('{x} and {n} more', { x: some, n: out.length - 4 }) : some) })}</p>` : '';
        $('tail').innerHTML = close.length ? `<div class="sec-head"><h2 class="section">${$('covers').children.length ? T('Close to it') : T('No exact match. Close to it')}</h2></div><div class="covers">${close.map(one).join('')}</div>${none}${hidden}`
          : $('covers').children.length ? none : looking || r.more ? `<div class="covers" aria-busy="true" style="--gone:${Math.round(performance.now() - began)}ms">${heldCovers(9)}</div>` : `<p class="note">${none ? T('Nothing to read for this one.') : T('Nothing matches. Try fewer filters or another spelling.')}</p>${none}${hidden}`;
      };
      const doubt = [...r.items, ...near].map((t, k) => [t, k < r.items.length]).filter((x, k) => known[k] === null);
      tail(doubt.length > 0);
      // the rest one at a time, each added at the end; never while a title is open, whose chapters come first
      for (const [t, exact] of doubt) {
        while (open && turn === asked) await new Promise((go) => setTimeout(go, 300));
        const yes = await Sources.here(t);
        if (turn !== asked) return;
        if (!yes) out.push(t); else if (exact) $('covers').insertAdjacentHTML('beforeend', one(t)); else close.push(t);
        if (!exact || !yes) tail(true);
      }
      if (doubt.length) tail(false);
    } catch (e) {
      if (turn !== asked) return;
      const key = everySeries() && !Sources.canList();
      if (!again) { Nova.ready($('covers')); $('covers').innerHTML = ''; $('found').textContent = ''; }
      Nova.ready($('tail'));
      $('tail').innerHTML = key ? failed(e.message, 'services', 'Add one') : failed(e.message, 'retry', 'Try again');
    } finally {
      if (turn === asked) { busy = false; look(); }
    }
  }
  /** The next titles, a screen before the last ones come into view. */
  function look() {
    if ($('page-catalog').hidden || busy || !more) return;
    if (document.documentElement.scrollHeight - innerHeight - scrollY < innerHeight * 1.5) { page++; find(true); }
  }
  root.addEventListener('scroll', look, { passive: true });

  // ---------------------------------------------------------------- my list: what you starred, what you're reading, your shelves (one of them is what is on the phone)
  const PARTS = [['', 'Saved'], ['reading', 'Reading'], ['shelves', 'Shelves']], PHONE = '\n'; // no shelf of yours can be called that
  let favSort = 0, favList = '', part = '';
  function favourites() {
    const el = $('page-favourites');
    if (part !== 'shelves' || (favList !== PHONE && !Store.lists().includes(favList))) favList = '';
    el.classList.toggle('column', favList !== PHONE); // what is on the phone is cards, from side to side
    // a shelf has the page to itself: its arrow leads back to the parts
    el.innerHTML = favList ? oneShelf() : `<div class="seg lead">${PARTS.map(([id, name]) => `<button aria-pressed="${id === part}">${T(name)}</button>`).join('')}</div>${{ '': saved, reading: readingNow, shelves }[part]()}`;
    Nova.init(el);
    if (!favList) el.querySelector('.seg').addEventListener('pick', (e) => {
      part = PARTS[e.detail][0]; favourites();
      // the part arrives as a page does when its tab is tapped; the switch stays put
      if (root.Motion) { [...el.children].slice(1).forEach((x) => Motion.pageIn(x)); Motion.assemble(el, Nova.inView); }
    });
    keeping();
  }
  const heading = (name, sum) => `<div class="sec-head"><h2 class="section">${T(name)}</h2>${sum ? `<span class="sec-state">${sum}</span>` : ''}</div>`;
  const savedOnes = () => Store.favourites().map((f) => f.title).filter(Store.shows);
  /** A title as a line: its cover on the column of colour, its name and what there is to say beside it. */
  function lineOf(t, detail, { fresh, resume, far } = {}) {
    known.set(t.id, t);
    return `<button class="cover beside" data-${resume ? 'resume' : 'open'}="${esc(t.id)}">${pic(t)}${fresh ? Ink.burst(T('{n} new', { n: fresh })) : ''}<span class="says"><span class="name">${esc(t.name)}</span><span class="detail">${esc(detail)}</span>${far != null ? Ink.pieces(far) : ''}</span></button>`;
  }
  /** Titles one under the other, how they are sorted a tap away. */
  function covers(all) {
    if (favSort) all.sort((a, b) => a.name.localeCompare(b.name)); else all.sort((a, b) => !!Store.fresh(b.id) - !!Store.fresh(a.id));
    const news = all.filter((t) => Store.fresh(t.id)).length;
    return `<div class="sec-head"><h2 class="section">${many(all.length, 'title')}${news ? `<span class="tag small">${T('{n} new', { n: news })}</span>` : ''}</h2><button class="sec-state" data-act="favsort">${favSort ? T('By name') : T('Last added')}</button></div>
      <div class="lines">${all.map((t) => lineOf(t, ...farIn(t))).join('')}</div>`;
  }
  /** Where you are in a title, said and as a part of the whole; the part is left out while its chapters aren't counted. */
  function farIn(t) {
    const p = Store.place(t.id), y = p && p.tally, own = t.src === 'my', fresh = Store.fresh(t.id);
    if (!p) return [own ? T('Your file') : T(t.kind), { fresh, far: 0 }];
    if (own) return [T('Your file'), { fresh, far: p.over ? 1 : (p.page + 1) / p.pages }];
    if (!y || y.k < 0) return [label(p.chapter), { fresh }];
    return [p.chapter.num && y.last ? T('{x} of {n}', { x: label(p.chapter), n: y.last }) : label(p.chapter), { fresh, far: (y.k + 1) / y.all }];
  }
  /** Titles read before their chapters were counted: counted one by one when their shelf opens, once each. */
  async function count(name) {
    for (const t of onShelf(name)) {
      const p = Store.place(t.id);
      if (!p || p.tally || t.src === 'my') continue;
      if (favList !== name || $('page-favourites').hidden) return;
      try { Store.setTally(t.id, Sources.merge(await Sources.editions(t), 0)); } catch (e) { if (!e.status) return; continue; }
      if (favList === name && Store.place(t.id).tally) favourites();
    }
  }
  const saved = () => { const all = savedOnes(); return all.length ? covers(all) : '<p class="note">' + T('None yet. Open a title and tap the star to keep it here.') + '</p>'; };
  const onShelf = (name) => savedOnes().filter((t) => Store.listOf(t.id) === name);
  const keptOnes = () => Store.kept().map((k) => k.title).filter(Store.shows);
  /** The shelves KOMA starts with are said in your language; one you named stays as you did. */
  const shelfName = (n) => (['Reading', 'To read', 'Finished'].includes(n) ? T(n) : n);
  /** Every shelf as a line: its first covers in a pile on the column, its name and how many beside it. */
  function shelves() {
    const album = (id, name, all) => `<button class="album beside" data-list="${esc(id)}"><span class="pile">${all.slice(0, 3).map((t) => `<span class="pic${t.adult ? ' grown' : ''}" data-for="${esc(t.id)}"><span class="none">${esc(t.name)}</span>${t.thumb ? `<img alt="" draggable="false" src="${esc(t.thumb)}">` : ''}</span>`).join('') || '<span class="pic"></span>'}</span>
      <span class="says"><span class="name">${esc(name)}</span><span class="detail">${all.length ? many(all.length, 'title') : T('Nothing here yet')}</span></span></button>`;
    return `<div class="lines">${Store.lists().map((n) => album(n, shelfName(n), onShelf(n))).join('')}${album(PHONE, T('On this phone'), [...keptOnes(), ...files().map(mine)])}</div>
      <button class="new-shelf" data-act="newlist">${icon('plus')}${T('New shelf')}</button>`;
  }
  function oneShelf() {
    const phone = favList === PHONE, all = phone ? [] : onShelf(favList);
    return `<div class="shelf-top"><button class="btn round" data-act="lists" aria-label="${T('All shelves')}">${icon('back')}</button><h2>${phone ? T('On this phone') : esc(shelfName(favList))}</h2>${phone ? '' : `<button class="btn round" data-act="shelfmore" aria-label="${T('More')}">${icon('more')}</button>`}</div>
      ${phone ? onPhone() : `${all.length ? covers(all) : '<p class="note">' + T('Nothing on this shelf yet.') + '</p>'}
      <button class="beside put" data-act="putmore"><span class="slot">${icon('plus')}</span><span class="says">${T('Add a title')}</span></button>`}`;
  }
  function readingNow() {
    const going = Store.reading().filter((x) => Store.shows(x.title)).slice(0, 40);
    if (!going.length) return '<p class="note">' + T('What you read shows here, at the page you left it.') + '</p>';
    const day = new Date().setHours(0, 0, 0, 0), when = (at) => (at >= day ? 'Today' : at >= day - 6 * 864e5 ? 'This week' : 'Earlier');
    return ['Today', 'This week', 'Earlier'].map((w) => [w, going.filter((r) => when(r.at) === w)]).filter(([, l]) => l.length)
      .map(([w, l]) => `${heading(w)}<div class="lines">${l.map((r) => lineOf(r.title, spotName(r), { resume: true, far: r.over ? 1 : (r.page + 1) / r.pages })).join('')}</div>`).join('');
  }
  function onPhone() {
    const own = files().map(mine), kept = Store.kept().filter((x) => Store.shows(x.title));
    return `${kept.length || Keep.left() ? `${heading('Kept offline', kept.length ? size(kept.reduce((n, k) => n + total(k.title.id), 0)) : '')}
      <div class="card list"><div class="card-note" data-keeping></div>${kept.map((k) => { known.set(k.title.id, k.title); const own = Object.values(k.chapters); return `<button class="row" data-open="${esc(k.title.id)}"><span class="mono" style="overflow:hidden"><img alt="" src="${esc(keptCover(own[0]))}" style="width:44px;height:44px;object-fit:cover"></span><span class="words"><span class="name">${esc(k.title.name)}${eighteen(k.title)}</span><div class="detail">${many(own.length, 'chapter')} · ${size(total(k.title.id))}</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}</div>` : ''}
      ${heading('Your files', own.length || '')}
      <div class="card list">${fileNote ? `<div class="card-note"><p class="warn">${esc(fileNote)}</p></div>` : ''}
        ${own.map((t) => { known.set(t.id, t); return `<button class="row" data-open="${esc(t.id)}"><span class="words"><span class="name">${esc(t.name)}</span><div class="detail">${many(t.count, 'page')}</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}
        <button class="row" data-act="add"><span class="words"><span class="name" style="color:var(--soft)">${T('Add a CBZ, ZIP or PDF')}</span></span><span class="chev">${icon('plus')}</span></button></div>`;
  }
  const eighteen = (t) => (t.adult ? '<span class="tag small eighteen">+18</span>' : '');

  // ---------------------------------------------------------------- settings
  const TURN = { auto: 'By type', ltr: 'Left to right', rtl: 'Right to left', down: 'Top to bottom' };
  const files = () => { try { return JSON.parse(root.KomikuAndroid.files()); } catch (e) { return []; } };
  const mine = (f) => ({ id: 'my:' + f.id, src: 'my', name: f.name, kind: 'Comic', origin: '', year: null, status: '', authors: [], genres: [], langs: [], ids: {},
    thumb: `/my/${encodeURIComponent(f.id)}/0`, cover: `/my/${encodeURIComponent(f.id)}/0`, count: f.count, strip: false, about: '' });
  let fileNote = '';
  /** A setting that opens something: its sign, its name, how it stands. */
  const opens = (act, sign, name, detail, value, off = '') => `<button class="row" data-act="${act}"${off}><span class="sign-of">${icon(sign)}</span><span class="words"><span class="name">${T(name)}</span>${detail ? `<div class="detail">${detail}</div>` : ''}</span>${value ? `<span class="value">${value}</span>` : ''}<span class="chev">${icon('chevron')}</span></button>`;
  function settings() {
    const el = $('page-settings'), pr = Store.prefs();
    const services = [pr.vineKey && 'Comic Vine', pr.metronUser && 'Metron'].filter(Boolean).join(', ');
    // a switch slides from where it was, though the page is drawn afresh
    const was = Object.fromEntries([...el.querySelectorAll('[role="switch"]')].map((b) => [b.dataset.act, b.getAttribute('aria-checked')]));
    const flips = (act, sign, name, detail, on) => `<button class="row" role="switch" aria-checked="${!!on}" data-act="${act}">${sign === '+18' ? '<span class="sign-of eighteen-of">+18</span>' : `<span class="sign-of">${icon(sign)}</span>`}<span class="words"><span class="name">${T(name)}</span><div class="detail">${T(detail)}</div></span><span class="flip" aria-hidden="true"><i></i></span></button>`;
    el.innerHTML = `${backups()}<div class="card list block">
        ${opens('turn', 'swap', 'How pages turn', T(TURN[pr.turn]))}
        ${flips('volume', 'volume', 'Volume keys turn pages', 'Down goes on, up goes back', pr.volume)}
        ${flips('saver', 'wifi', 'Data saver', 'Smaller, less sharp pages from MangaDex', pr.saver)}
        ${flips('unseen', 'eye', 'Private reading', pr.unseen ? 'Where you leave off isn’t being remembered' : 'Reads without remembering where you left off', pr.unseen)}
        ${flips('news', 'bell', 'New chapter notifications', 'For the titles you saved, a few times a day, even with KOMA closed', pr.news)}
        ${flips('lock', 'lock', 'App lock', 'Asks for your fingerprint or the phone’s PIN', lockOn())}
        ${Store.blocked().length ? opens('blocked', 'group', 'Blocked groups', T('Their chapters aren’t shown'), Store.blocked().length) : ''}
        ${flips('adult', '+18', '+18 catalog', pr.adult ? 'Turning it off also hides its titles from My list' : 'Adult titles, on their own or with the rest', pr.adult)}
        ${american() ? opens('services', 'globe', 'Comic Vine and Metron', T('Lists of American comics, with your own key'), esc(services || T('Off'))) : ''}</div>
      <p class="hint">${T('Titles and chapters come from MangaDex and its scanlation groups{more}. Pepper&amp;Carrot is by David Revoy, under the Creative Commons Attribution 4.0 licence. Scores and other names come from MangaBaka (CC BY-NC-SA 4.0), which joins AniList, MyAnimeList, Kitsu and others, and from MangaUpdates.', { more: american() ? T(', and from the Internet Archive') : '' })}</p></div>`;
    if (!calm.matches) el.querySelectorAll('[role="switch"]').forEach((b) => { const on = b.getAttribute('aria-checked'); if (was[b.dataset.act] && was[b.dataset.act] !== on) b.querySelector('.flip i').animate([{ transform: `translateX(${on === 'true' ? -20 : 20}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
    stillness(el);
    Nova.init(el);
  }

  // ---------------------------------------------------------------- backups to your own Google Drive (DriveBackup.java)
  const drive = () => { try { return JSON.parse(root.KomikuAndroid.backupState()); } catch (e) { return null; } };
  const OFTEN = [['off', 'Off'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
  const when = (at) => { const d = new Date(at), today = new Date().toDateString() === d.toDateString(); return `${today ? T('Today') : day(at)}, ${d.toLocaleTimeString(I18n.lang === 'es' ? I18n.locale : [], { hour: 'numeric', minute: '2-digit' })}`; };
  const weight = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
  /**
   * The backups lead the page: when the last one went, large, with what to do about it on the seam of the sheet; on the sheet a row
   * each for the automatic ones, restoring, a file, and who is signed in. Until Drive is connected, Connect leads. Opens the sheet
   * the other settings go on.
   */
  function backups() {
    const d = drive(), off = d && d.busy ? ' disabled' : '', on = d && d.connected;
    const lead = (small, big, words, warn, act, name) => `<div class="stage low"><div class="splash"></div><div class="lead-in bk-head"><div class="kicker">${T(small)}</div><h1>${big}</h1><p class="sub${warn ? ' warn' : ''}">${esc(T(words))}</p></div></div>
      <div class="lift"><button class="btn lit main-act" data-act="${act}"${off}>${T(name)}</button>`;
    const file = opens('backup', 'share', 'Save a backup file', '', '', off);
    if (!d) return `${lead('Backups', T('On this phone'), 'Your list, your place in each title and your settings, in one file.', false, 'backup', 'Save a backup file')}<div class="card list block">${opens('restore', 'download', 'Restore from a file')}</div>`;
    const setup = d.setupNeeded ? `<div class="card block"><div class="card-note"><p>${T('Google lets KOMA into Drive once Google Cloud has an Android client with exactly these two:')}</p><div class="code-line">${esc(d.package)}</div><div class="code-line">SHA-1 ${esc(d.sha1)}</div></div></div>` : '';
    const bad = !d.busy && d.lastError;
    if (!on) return `${lead('Backups', T('Not connected'), d.busy ? 'Working' : bad ? T('Couldn’t connect. {x}', { x: bad }) : 'Connect it once, then backups run on their own.', bad, 'driveon', 'Connect Google Drive')}${setup}<div class="card list block">${file}${opens('restore', 'download', 'Restore from a file', '', '', off)}</div>`;
    const often = (OFTEN.find(([id]) => id === d.frequency) || OFTEN[1])[1];
    return `${lead('Last backup', d.last ? when(d.last) : T('None yet'), d.busy ? 'Working' : bad ? T('Last try failed. {x}', { x: bad }) : d.last ? T('{x} in your Google Drive', { x: weight(d.lastSize || 0) }) : 'Nothing backed up yet', bad, 'drivenow', 'Back up now')}${setup}<div class="card list block">
        ${opens('driveauto', 'calendar', 'Automatic backups', often === 'Off' ? T(often) : `${T(often)}, ${T(d.wifiOnly ? 'Wi-Fi only' : 'Any network').replace(/^[A-Z](?!i-)/, (c) => c.toLowerCase())}`, '', off)}${opens('driveget', 'download', 'Restore', '', '', off)}${file}
        ${opens('driveoff', 'person', d.account ? 'Signed in' : 'Signed in to Google Drive', esc(d.account || ''), T('Disconnect'), off).replace('class="row"', 'class="row drive-who"')}</div>`;
  }
  /** Hands the phone what the next backup holds. */
  let packing = 0;
  const pack = () => { clearTimeout(packing); phone('keepBackup', Store.backup()); };
  function packSoon() { clearTimeout(packing); packing = setTimeout(() => { const d = drive(); if (d && d.connected) pack(); }, 3000); }
  /** Something about the backups changed: Settings shows it, if open. */
  function driveChanged() { if (!$('page-settings').hidden) settings(); }

  /** A bookmarked page: in My list under its title's name, on the title's own page by its chapter. */
  const markRow = (m, k) => `<button class="row" data-mark="${k}"><span class="words"><span class="name">${esc(label(m))}</span><div class="detail">${T('page {n}', { n: m.page + 1 })}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  const lockOn = () => { try { return !!root.KomikuAndroid.lockOn(); } catch (e) { return false; } };
  /** Hands the phone what to look for while KOMA is closed. An adult title goes without its name. */
  let handing = 0;
  function watch() {
    clearTimeout(handing);
    handing = setTimeout(() => phone('watch', JSON.stringify({ on: !!Store.prefs().news, blocked: Store.blocked().map((g) => g.id),
      titles: Store.favourites().filter((f) => f.title.src === 'md' && Store.shows(f.title)).map((f) => ({ id: f.title.id.slice(3), name: f.title.adult ? '' : f.title.name, at: f.seen || f.at })) })), 400);
  }

  // ---------------------------------------------------------------- chapters kept on the phone
  /** How keeping goes, wherever it is told: in My list for all of it, on a title's page for its own. */
  function keeping() {
    document.querySelectorAll('[data-keeping]').forEach((el) => {
      const id = el.dataset.keeping, n = Keep.left(id), at = Keep.now(), here = at && (!id || at.title === id);
      const words = !n ? '' : T('Keeping {x}. Leave KOMA open.', { x: many(n, 'chapter') });
      // the same chapter, further on: its line only moves
      const bar = el.querySelector('.progress'), said = here && T('page {n} of {all}', { n: at.page, all: at.pages });
      if (here && bar && bar.dataset.of === at.key && !Keep.note) { bar.querySelector('span').textContent = words; bar.setAttribute('aria-label', words); return Nova.fill(bar, at.page / at.pages, said); }
      el.hidden = !words && !Keep.note;
      el.innerHTML = `${here ? Nova.progress(esc(words), at.page / at.pages, said) : words ? `<p>${esc(words)}</p>` : ''}${Keep.note ? `<p class="warn">${esc(Keep.note)}</p>` : ''}`;
      if (here) el.querySelector('.progress').dataset.of = at.key;
    });
  }
  Keep.changed = (whole) => {
    if (whole && open) { relist(open); draw(); }
    if (whole && !$('page-favourites').hidden) favourites();
    keeping();
  };
  function offline() {
    const { t, list } = open, own = Store.keptOf(t.id), left = Keep.left(t.id), queued = new Set(Store.queue().filter((x) => x.title.id === t.id).map((x) => x.chapter.key));
    const s = spot(t, list), away = list.slice(s ? s.k : 0).filter((c) => readable(c) && !own.some((x) => x.key === c.key) && !queued.has(c.key));
    const read = own.filter((c) => Store.hasRead(t.id, c.key)), n = away.length;
    const rows = [n && ['1', label(away[0])], n > 5 && ['5', T('The next {n}', { n: 5 })], n > 20 && ['20', T('The next {n}', { n: 20 })], n > 1 && [String(n), T('All {n} from here on', { n })],
      left && ['stop', T('Stop keeping {x}', { x: many(left, 'chapter') })], read.length && read.length < own.length && ['read', T('Remove {x} you’ve read', { x: many(read.length, 'chapter') })],
      own.length && ['all', T('Remove all {n} ({x})', { n: own.length, x: size(total(t.id)) })]].filter(Boolean);
    dialog('Download', `<div class="card inset list filter-list scrolls">${rows.map(([id, name]) => option(id, name)).join('') || '<div class="card-note" style="padding-bottom:14px"><p>' + T('Nothing more to keep from here on.') + '</p></div>'}</div>`, (id) => {
      shutDialog();
      if (+id) Keep.add(t, away.slice(0, +id));
      else Keep.drop(t.id, id === 'stop' ? [...queued] : (id === 'read' ? read : own).map((c) => c.key));
      Keep.changed(true);
    });
  }

  // ---------------------------------------------------------------- new chapters of your favourites
  let checking = false;
  async function news() {
    if (checking || Date.now() - Store.checked() < 2 * 3600e3) return;
    checking = true;
    try {
      for (const f of Store.favourites()) {
        if (f.title.src !== 'md') continue;
        let keys;
        try { keys = await Sources.since(f.title, f.seen || f.at); } catch (e) { if (e.status === 0 || e.status === 429) return; continue; }
        Store.setFresh(f.title.id, keys.filter((k) => !Store.hasRead(f.title.id, k)).length);
      }
      Store.setChecked();
    } finally { checking = false; mark(); if (!$('page-favourites').hidden) favourites(); }
  }
  const mark = () => { watch(); badge(); };
  const badge = () => document.querySelector('.tabbar [data-page="page-favourites"]').classList.toggle('new', Store.favourites().some((f) => f.fresh && Store.shows(f.title)));


  // ---------------------------------------------------------------- a title's page
  let open = null; // { t, editions, i, list, newest, shown, error }
  async function show(id) {
    const t = known.get(id);
    const f = Store.favourites().find((x) => x.title.id === id);
    const me = open = { t, editions: null, i: 0, list: [], newest: false, shown: 60, info: null, since: f ? f.seen || f.at : Infinity, asked: performance.now() };
    relist(me);
    $('title').hidden = false;
    $('title').scrollTop = 0;
    draw();
    Motion.pageIn($('title').querySelector('.page'));
    Sources.info(t).then((x) => { if (open === me && x) { me.info = x; draw(); } });
    if (t.src !== 'my' && Store.isFavourite(id) || Store.place(id)) {
      // kept a while ago: its status or cover may have changed
      if (t.src !== 'my') Sources.title(id).then((n) => { Store.refresh(n); known.set(id, n); if (open === me) { me.t = n; draw(); } }, () => {});
    }
    await chapters(me);
    // last, so that the chapters never wait for it
    if (open === me) Sources.similar(me.t, !!Store.prefs().adult, () => open === me).then((x) => { if (open === me && x.items.length + x.liked.length) { me.similar = x; draw(); } }, () => {});
  }
  async function chapters(me) {
    me.error = '';
    try {
      me.editions = await Sources.editions(me.t);
      me.i = 0;
      relist(me);
      Reader.update(me.t, me.list);
      Store.see(me.t.id);
      mark();
    } catch (e) { me.error = e.message; }
    if (open === me) draw();
  }
  const relist = (me) => { me.list = Sources.withKept(me.editions ? Sources.merge(me.editions, me.i) : [], Store.keptOf(me.t.id)); };
  /** Where to go on: the chapter and place you left, or the next chapter if you finished that one. Null when nowhere yet. */
  function spot(t, list) {
    const p = Store.place(t.id), k = p ? list.findIndex((c) => c.key === p.chapter.key) : -1;
    if (!p) return null;
    if (k >= 0 && !p.over) return { k, place: p };
    const next = list.findIndex((c, n) => readable(c) && (k >= 0 ? n > k : parseFloat(c.num) > parseFloat(p.chapter.num)));
    return next >= 0 ? { k: next, place: null } : k >= 0 ? { k, place: p } : null;
  }
  const day = (at) => (at ? new Date(at).toLocaleDateString(I18n.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  function rowOf(c, k) {
    const { t, editions, i, since } = open, main = editions && editions[i], at = Store.place(t.id), from = c.copies[0], stand = main && from.lang && !main.chapters.some((x) => x.key === c.key);
    const others = c.copies.filter((x) => x.src !== 'off').length - 1, fresh = new Date(from.at).getTime() > since && !Store.hasRead(t.id, c.key);
    return `<button class="row${Store.hasRead(t.id, c.key) ? ' done' : ''}" data-chapter="${k}"><span class="words"><span class="name">${esc(label(c))}${stand ? `<span class="tag small">${esc(named(Sources.LANGS, from.lang))}</span>` : ''}${fresh ? '<span class="tag small">' + T('New') + '</span>' : ''}</span>
      <div class="detail">${esc([c.num != null && c.num !== '' ? c.name : '', from.group, day(from.at), from.src === 'off' ? T('on this phone') : others > 0 ? many(others, 'backup') : ''].filter(Boolean).join(' · '))}</div></span>${at && at.chapter.key === c.key && !at.over ? Ink.pages(at.page + 1, at.pages, 11) : `<span class="chev">${icon('chevron')}</span>`}</button>`;
  }
  const readable = (c) => c.copies.some((x) => !x.link);
  /** The name over the cover: two lines at full size, else smaller, then it ends in dots until it's tapped. */
  function fit() {
    const h1 = document.querySelector('#title h1');
    if (!h1) return;
    const lines = () => Math.round(h1.offsetHeight / parseFloat(getComputedStyle(h1).lineHeight));
    h1.classList.remove('cut'); h1.style.fontSize = '';
    if (!h1.offsetHeight || (lines() <= 2 && h1.scrollWidth <= h1.clientWidth)) return;
    h1.style.fontSize = '22px';
    if (lines() > 3 && !open.whole) h1.classList.add('cut');
  }
  /** The cover and what is on it stand still as the sheet goes up over them: each thing on it is gone when the sheet gets to it, the
      cover itself with the last of them. Only as far as you scroll, back again as you scroll back. */
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)');
  function stillness(el) {
    const lift = el.querySelector('.lift'), title = el.id === 'title', gone = title ? el.scrollTop : root.scrollY;
    if (!lift || el.hidden) return;
    const top = lift.getBoundingClientRect().top, act = lift.querySelector('.main-act'), edge = Math.min(top, act ? act.getBoundingClientRect().top : top), NEAR = 16, to = (e, n) => { const o = calm.matches ? '' : String(Math.max(0, Math.min(1, n))); if (e.style.opacity !== o) e.style.opacity = o; };
    (title ? el : document.body).classList.toggle('scrolled', gone > 12 && (calm.matches || top < 48));
    el.querySelectorAll('.bar-top, .lead-in > *').forEach((e) => to(e, (edge - e.getBoundingClientRect().bottom) / NEAR));
    to(el.querySelector('.splash'), 0.25 + top / (gone + top) * 0.75);
  }
  function draw() {
    const { t, editions, i, list, info, newest, shown, error } = open, el = $('title'), y = el.scrollTop, fav = Store.isFavourite(t.id), go = spot(t, list);
    if (editions) Store.setTally(t.id, list);
    const first = list.findIndex(readable);
    const order = list.map((c, k) => [c, k]), down = first >= 0 && t.src !== 'my' && Keep.can(), own = down ? Store.keptOf(t.id).length : 0;
    if (newest) order.reverse();
    // the row under the story: [what it is, what it says, the same said in full]
    const gapped = Sources.missing(list).slice(0, 6).map((x) => x.replace(' to ', T(' to '))).join(', ');
    const tongues = [...new Set(t.langs.map((l) => l.slice(0, 2).toUpperCase()))].join(', '), inFull = t.langs.map((l) => named(Sources.LANGS, l)).join(', ');
    const facts = [['Year', t.year], t.origin === 'South Korea' ? ['From', T('Korea'), T(t.origin)] : /^China/.test(t.origin) ? ['From', 'China', T(t.origin)] : ['From', T(t.origin)], ['Read in', tongues, inFull], ['Status', statusOf(t)],
      ['Issues', (t.src === 'cv' || t.src === 'me') && t.count], ['Chapters', info && info.chapters]].filter(([, v]) => v).slice(0, 4);
    const score = info && info.score ? `<div class="score" role="img" aria-label="${T('{n} of 10', { n: info.score.toFixed(1) })}"><p><b>${info.score.toFixed(1)}</b></p>${Ink.pieces(info.score / 10)}</div>` : '';
    const main = editions && editions[i], about = t.about || (info && info.about) || '', same = (n) => n.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ''),
      others = [...(t.names || []), ...((info && info.names) || [])].filter((n, k, l) => same(n) !== same(t.name) && l.findIndex((x) => same(x) === same(n)) === k), gaps = Sources.missing(list), like = open.similar || { items: [], liked: [] }, bookmarks = Store.marksOf(t.id), groups = (editions && editions.groups) || [], barred = groups.filter((g) => Store.blocked().some((b) => b.id === g.id)).length;
    const tone = Ink.tone(t, () => { if (open && open.t === t) draw(); });
    const art = el.querySelector('.splash img.in');
    el.innerHTML = `<div class="page"><div class="stage"><div class="splash" style="${Ink.high(tone)}">${pic(t, true)}</div><div class="bar-top"><button class="btn round" data-act="back" aria-label="${T('Back')}">${icon('back')}</button>
        <div class="tools">${Store.hasHistory(t.id) ? `<button class="btn round" data-act="unread" aria-label="${T('Clear reading history')}">${icon('history')}</button>` : ''}${t.src === 'my' ? `<button class="btn round" data-act="remove" aria-label="${T('Remove this file')}">${icon('trash')}</button>` : ''}${down ? `<button class="btn round${own ? ' on' : ''}" data-act="offline" aria-label="${own ? T('Download, {x} on this phone', { x: many(own, 'chapter') }) : T('Download')}">${icon('download')}</button>` : ''}<button class="btn round${fav ? ' on' : ''}" data-act="star" aria-pressed="${fav}" aria-label="${T('Save to My list')}">${icon('star', fav)}</button></div></div>
      <div class="lead-in words"><div class="kicker">${t.src === 'my' ? T('Your file') : `${Ink.flag(t.origin)}${esc(T(t.kind))}`}${eighteen(t)}</div><h1 data-act="whole">${esc(t.name)}</h1><p class="sub">${esc(t.authors.map((a) => a.name).join(', '))}</p>
        ${score || (go && list.length > 1) ? `<div class="measures">${score}${go && list.length > 1 ? `<div class="so-far"><p>${T('{n} of {x}', { n: `<b>${go.k + 1}</b>`, x: many(list.length, 'chapter') })}</p>${Ink.pieces((go.k + 1) / list.length)}</div>` : ''}</div>` : ''}</div></div>
      <div class="lift">${first >= 0 ? `<button class="btn lit main-act" data-act="read">${go ? T('Continue {x}', { x: esc(label(list[go.k])) }) : T('Start reading')}</button>` : ''}
      ${down ? `<div class="hint" data-keeping="${esc(t.id)}" hidden></div>` : ''}
      <button class="btn main-act" data-act="list">${Store.listOf(t.id) ? T('Shelf: {x}', { x: esc(shelfName(Store.listOf(t.id))) }) : T('Put on a shelf')}</button>
      ${about || facts.length ? `<div class="story group">
        ${about ? `<button class="tell${open.about ? ' open' : ''}" data-act="about" aria-expanded="${!!open.about}"><span class="said">${esc(about)}</span><span class="rest" hidden>${open.about ? T('Show less') : T('Read more')}</span></button>` : ''}
        ${facts.length ? `<div class="facts" style="--across:${facts.length}">${facts.map(([k, v, full]) => `<div${full ? ` aria-label="${T(k)} ${esc(full)}"` : ''}><span class="lbl">${T(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}</div>` : ''}
      ${t.genres.length ? `<div class="tags group">${t.demo ? `<button class="tag" data-demo="${esc(t.demo)}">${esc(t.demo)}</button>` : ''}${t.genres.map((g) => `<button class="tag" data-tag="${esc(g)}">${esc(T(g))}</button>`).join('')}</div>` : ''}
      ${others.length ? `<div class="story also"><button class="names" data-act="names" aria-expanded="${!!open.names}"${others.length > 1 ? '' : ' disabled'}><span class="lbl">${T('Also known as')}</span>${open.names ? others.map((n) => `<span>${esc(n)}</span>`).join('') : `<span>${esc(others.length > 1 ? T('{x}, and {n} more', { x: others[0], n: others.length - 1 }) : others[0])}</span>`}</button></div>` : ''}
      ${bookmarks.length ? `<div class="sec-head"><h2 class="section">${T('Bookmarks')}</h2></div><div class="card list">${bookmarks.map((m, k) => markRow(m, k)).join('')}</div>` : ''}
      <div class="sec-head"><h2 class="section">${list.length ? many(list.length, 'chapter') : T('Chapters')}</h2>${list.length > 1 ? `<button class="sec-state" data-act="order">${newest ? T('Newest first') : T('Oldest first')}</button>` : ''}</div>
      ${editions && editions.length > 1 ? `<div class="seg" style="margin-bottom:16px">${editions.map((e, k) => `<button aria-pressed="${k === i}">${esc(T(e.name))} · ${e.chapters.length}</button>`).join('')}</div>` : ''}
      ${gaps.length ? `<p class="hint" style="margin-bottom:12px">${T(gaps.length === 1 && !/ to /.test(gaps[0]) ? 'Missing chapter {x}' : 'Missing chapters {x}', { x: gaps.length > 6 ? T('{x} and more', { x: gapped }) : gapped })}</p>` : ''}
      ${error ? failed((list.length ? T('Only what is on this phone. ') : '') + error, 'chapters', 'Try again') : ''}
      ${error && !list.length ? ''
        : !editions && !list.length ? heldRows(performance.now() - open.asked)
          : !list.length ? barred ? '<p class="note" style="padding-top:0">' + T('The chapters here are from groups you blocked.') + '</p>' : `<p class="note" style="padding-top:0">${T('None to read here in Spanish or English.')}</p>`
            : `<div class="card list">${order.slice(0, shown).map(([c, k]) => rowOf(c, k)).join('')}</div>${order.length > shown ? `<div class="actions"><button class="btn" data-act="more">${T('{n} more', { n: order.length - shown })}</button></div>` : ''}
              ${main && list.length > main.chapters.length ? `<p class="hint">${T(i ? '{x} has the chapters you picked; the ones it lacks come from the other.' : '{x} has the most to read here; the ones it lacks come from the other.', { x: esc(T(main.name)) })}</p>` : ''}`}
      ${groups.length ? `<div class="actions"><button class="btn" data-act="groups">${T('Translation groups')}${barred ? ` · ${T('{n} blocked', { n: barred })}` : ''}</button></div>` : ''}
      ${like.items.length ? `${heading('Similar titles')}<div class="covers">${like.items.map((s) => { known.set(s.id, s); return `<button class="cover" data-like="${esc(s.id)}">${pic(s)}<span class="name">${esc(s.name)}</span><span class="detail">${esc(s.why)}</span></button>`; }).join('')}</div>` : ''}
      ${like.liked.length ? `${heading('Its readers also liked')}<div class="covers">${like.liked.map((s, k) => `<button class="cover" data-similar="${k}">${pic(s)}<span class="name">${esc(s.name)}</span></button>`).join('')}</div>` : ''}</div></div>`;
    Nova.init(el);
    // the cover that is already there stays, rather than coming in again each time something is added
    const next = el.querySelector('.splash img');
    if (art && next && art.src === next.src) next.replaceWith(art);
    // more than fits: the text fades out and says so
    fit();
    const said = el.querySelector('.said');
    if (said) { const long = said.scrollHeight > said.clientHeight + 4; said.classList.toggle('cut', long); el.querySelector('.rest').hidden = !long && !open.about; }
    el.scrollTop = y;
    stillness(el);
    keeping();
    const seg = el.querySelector('.seg');
    if (seg) seg.addEventListener('pick', (e) => { open.i = e.detail; relist(open); draw(); });
  }
  function read(k, place) {
    const c = open.list[k];
    Reader.open(open.t, open.list, k, place, () => { if (open) draw(); refresh(); });
  }
  async function resume(id) {
    const shown = show(id), me = open, go = () => { const s = open === me && spot(me.t, me.list); if (s && readable(me.list[s.k])) read(s.k, s.place); return !!s; };
    // kept on the phone: no need to wait for the full list, unless the next chapter is what comes now
    if (me.list.length && !Store.place(id).over && go()) return;
    await shown;
    go();
  }
  /** Opens a title at a page you marked. */
  async function toMark(id, m) {
    if (!open || open.t.id !== id) { const shown = show(id); if (!open.list.some((c) => c.key === m.key)) await shown; }
    if (!open || open.t.id !== id) return;
    const k = open.list.findIndex((c) => c.key === m.key);
    if (k >= 0 && readable(open.list[k])) read(k, { page: m.page, into: 0 });
    else if (!open.error) say('Bookmark', 'This chapter isn’t there to read any more.');
  }
  /** Back from a title: to the one it was opened from, as similar to it, else to the pages. */
  let here = 'page-catalog';
  const places = {}; // how far down each tab's page was
  let trail = []; // each as it was, where you left it
  function leave() { const from = trail.pop(); if (!from) return shut(); open = from; draw(); $('title').scrollTop = from.y; }
  function shut() { open = null; trail = []; $('title').hidden = true; $('title').innerHTML = ''; refresh(); }
  /** Searches the whole catalog for a title by name. */
  function lookFor(name, more) {
    shut();
    q = { ...blank(), text: name, ...more };
    places['page-catalog'] = 0;
    document.querySelector('.tabbar [data-page="page-catalog"]').click();
    $('find').value = name;
    origin(q.origin);
  }
  /** The whole catalog for one tag, or for one readership; the Archive's subjects lead to its own shelf. */
  function lookBy({ tag, demo }) {
    const us = open.t.src === 'ia', adult = open.t.adult ? 'all' : blank().adult;
    const go = (g) => lookFor('', { origin: us ? 'us' : '', genres: g ? [g] : [], demo: demo || '', adult });
    if (demo) return go();
    if (us) return go({ id: tag.toLowerCase(), name: tag });
    Sources.genres({}).then((all) => { const g = all.find((x) => x.name === tag); if (g && open) go(g); }, (e) => say('Tags', e.message));
  }
  function refresh() { going(); mark(); if (!$('page-favourites').hidden) favourites(); if (!$('page-settings').hidden) settings(); }

  // ---------------------------------------------------------------- dialogs
  let act = null;
  function dialog(title, html, onRow) {
    $('dlg-title').textContent = T(title);
    $('dlg-body').innerHTML = html;
    act = onRow;
    $('layer').hidden = false;
    Nova.init($('layer'));
    Motion.wipe($('dlg-title'), 40, 520);
  }
  let closed = null; // what waits for the dialog to close
  const shutDialog = () => { $('layer').hidden = true; $('dlg-body').innerHTML = ''; act = null; const then = closed; closed = null; if (then) then(); };
  const option = (id, name, on, words = name) => `<button class="row" data-row="${esc(id)}"><span class="words"><span class="name">${Ink.flag(name)}${esc(words)}</span></span>${on ? `<span class="chev">${icon('check')}</span>` : ''}</button>`;
  const choices = (title, list, chosen, then) => dialog(title, `<div class="card inset list filter-list scrolls">${list.map(([id, name]) => option(id, name, id === (chosen || ''), T(name))).join('')}</div>`, (id) => { shutDialog(); then(id); });
  const plus = (list) => [['', 'Any'], ...list.map((x) => [x.id, x.name])];
  const set = (k) => (v) => { q[k] = v; parts(); find(); };

  const PICK = {
    origin: () => choices('Country of origin', plus(Sources.ORIGINS.filter((o) => o.id !== 'us' || american())), q.origin, origin),
    lang: () => choices('Language', plus(Sources.LANGS), q.lang, set('lang')),
    status: () => choices('Status', plus(Sources.STATUSES), q.status, set('status')),
    year() {
      dialog('Year', `<form><input class="well" id="year" inputmode="numeric" maxlength="4" placeholder="${new Date().getFullYear()}" aria-label="${T('Year published')}" value="${q.year || ''}"><p class="hint" id="year-note"></p>
        <div class="actions"><button type="button" class="btn" data-row="">${T('Any year')}</button><button class="btn lit">${T('Search')}</button></div></form>`, () => { shutDialog(); set('year')(null); });
      $('year').focus();
      $('dlg-body').querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const y = +$('year').value;
        if (!(y >= 1800 && y <= new Date().getFullYear() + 1)) { $('year-note').textContent = T('Type a year with four digits, such as 1998.'); return; }
        shutDialog(); set('year')(y);
      };
    },
    demo: () => choices('Made for', plus(Sources.DEMOS), q.demo, set('demo')),
    /** Every tag has a plus (it must be there) and a minus (it must not); tapped again, either lets go. */
    async tags() {
      const GROUP = ['genre', 'theme', 'format', 'content'].map((id) => Sources.GROUPS.find((g) => g[0] === id));
      let list = [], put = q.genres, out = q.without, any = q.any, group = 'genre';
      dialog('Tags', `<p class="sub" id="tag-sum"></p><label class="find tag-find">${icon('search')}<input id="tag-find" type="search" placeholder="${T('Find a tag')}" aria-label="${T('Find a tag')}" autocomplete="off"></label><div id="tag-often">${Store.oftenTags().length ? `<h3 class="lbl">${T('You often pick')}</h3><div class="tags">${'<span class="tag blank" aria-hidden="true">&nbsp;</span>'.repeat(3)}</div>` : ''}</div><div id="tag-groups"></div>
        <div class="tag-list scrolls" id="tag-list"></div><div class="seg" id="tag-mode"><button aria-pressed="${!any}">${T('Has all of them')}</button><button aria-pressed="${any}">${T('Has any')}</button></div>
        <div class="actions"><button class="btn" data-row="none">${T('Clear')}</button><button class="btn lit" data-row="done">${T('Search')}</button></div>`, (id) => {
        if (id === 'none') { put = []; out = []; return rows(); }
        if (id === 'done') { shutDialog(); Store.pickedTags(put.filter((x) => !q.genres.some((y) => y.id === x.id)).map((x) => x.id)); q.genres = put; q.without = out; q.any = any; parts(); return find(); }
        const [to, tag] = [id.slice(0, 1), id.slice(1)], g = list.find((x) => x.id === tag), was = has(to === '+' ? put : out, tag);
        put = put.filter((x) => x.id !== tag); out = out.filter((x) => x.id !== tag);
        if (!was) { if (to === '+') put = [...put, g]; else out = [...out, g]; }
        rows();
      });
      const plainly = (x) => x.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); // accion finds Acción
      const has = (l, id) => l.some((x) => x.id === id), box = $('tag-list');
      const told = (l) => l.map((x, k) => `${k ? k === l.length - 1 ? I18n.and(T(x.name)) : ', ' : ''}<b>${esc(T(x.name))}</b>`).join('');
      /** The list takes what the rest leaves, so the window stays one height, from before its tags are here. */
      const tall = () => { const all = box.closest('.dialog'); box.style.height = `${Math.max(150, Math.round(innerHeight * 0.88) - (all.offsetHeight - box.offsetHeight))}px`; };
      const rows = () => {
        if (!list.length) return;
        const name = plainly($('tag-find').value.trim()), y = box.scrollTop, shown = list.filter((g) => (name ? plainly(g.name).includes(name) || plainly(T(g.name)).includes(name) : g.group === group));
        const often = name ? [] : Store.oftenTags().map((id) => list.find((g) => g.id === id)).filter(Boolean).slice(0, 6);
        $('tag-sum').innerHTML = put.length || out.length ? `${put.length ? T('With {x}', { x: told(put) }) : ''}${out.length ? `${put.length ? T(', without ') : T('Without ')}<span class="gone">${told(out)}</span>` : ''}` : T('Plus: it has to have it. Minus: leave it out.');
        $('tag-often').innerHTML = often.length ? `<h3 class="lbl">${T('You often pick')}</h3><div class="tags">${often.map((g) => { const on = has(put, g.id); return `<button class="tag${on ? ' in' : has(out, g.id) ? ' out' : ''}" data-row="+${esc(g.id)}" aria-pressed="${on}">${on ? icon('check') : ''}${esc(T(g.name))}</button>`; }).join('')}</div>` : '';
        $('tag-groups').hidden = !!name;
        $('tag-mode').hidden = put.length < 2;
        const sign = (g, to, l, words) => `<button class="sign${has(l, g.id) ? ' on' : ''}" data-row="${to}${esc(g.id)}" aria-pressed="${has(l, g.id)}" aria-label="${T(words, { x: esc(T(g.name)) })}">${icon(to === '+' ? 'plus' : 'minus')}</button>`;
        box.innerHTML = shown.map((g) => `<div class="tag-row"><span class="name">${esc(T(g.name))}</span>${name ? `<span class="detail">${T(GROUP.find(([id]) => id === g.group)[1])}</span>` : ''}${sign(g, '-', out, 'Leave out {x}')}${sign(g, '+', put, 'Include {x}')}</div>`).join('') || '<p class="hint">' + T('No tag by that name.') + '</p>';
        NovaIcons.render($('dlg-body'));
        tall();
        box.scrollTop = y;
      };
      $('tag-mode').addEventListener('pick', (e) => { any = !!e.detail; });
      $('tag-mode').hidden = put.length < 2;
      const get = async () => {
      Nova.busy(box, [38, 52, 30, 46, 34, 42].map((w) => `<div class="tag-row">${line(w, 16)}</div>`).join(''));
      tall();
      try { list = (await Sources.genres(q)).sort((a, b) => T(a.name).localeCompare(T(b.name), I18n.locale)); } catch (e) { if (box.isConnected) { Nova.failed(box, e.message, get, T('Try again')); $('tag-often').innerHTML = ''; tall(); } return; }
      if (!box.isConnected) return;
      Nova.ready(box);
      const here = GROUP.filter(([id]) => list.some((g) => g.group === id));
      if (here.length && !here.some(([id]) => id === group)) group = here[0][0];
      $('tag-groups').innerHTML = `<div class="seg">${here.map(([id, title]) => `<button aria-pressed="${id === group}">${T(title)}</button>`).join('')}</div>`;
      Nova.init($('tag-groups'));
      $('tag-groups').firstChild.addEventListener('pick', (e) => { group = here[e.detail][0]; box.scrollTop = 0; rows(); });
      $('tag-find').oninput = () => { box.scrollTop = 0; rows(); };
      rows();
      };
      await get();
    },
    author() {
      let list = [], typing = 0, turn = 0;
      dialog('Author', `<input class="well" id="who" type="search" placeholder="${T('Writer or artist')}" aria-label="${T('Writer or artist')}" autocomplete="off"><div class="card inset list filter-list scrolls" id="who-list"></div>
        <div class="actions"><button class="btn" data-row="any">${T('Any author')}</button></div>`, (k) => { const a = list[+k]; shutDialog(); set('author')(k === 'any' ? null : a); });
      $('who').focus();
      $('who').oninput = (e) => {
        clearTimeout(typing);
        const name = e.target.value.trim(), box = $('who-list');
        typing = setTimeout(async () => {
          const me = ++turn;
          if (!name) { box.innerHTML = ''; return; }
          try {
            const r = await Sources.authors(q, name);
            if (me !== turn || !box.isConnected) return;
            list = r;
            box.innerHTML = list.map((a, k) => option(k, a.name)).join('') || '<div class="card-note" style="padding-bottom:14px"><p>' + T('No one by that name.') + '</p></div>';
          } catch (x) { if (me === turn && box.isConnected) box.innerHTML = `<div class="card-note" style="padding-bottom:14px"><p class="warn">${esc(x.message)}</p></div>`; }
        }, 400);
      };
    },
  };
  function services() {
    const p = Store.prefs(), well = (id, name, v, type) => `<label class="field"><span class="lbl">${T(name)}</span><input class="well" id="${id}" type="${type || 'text'}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(v || '')}"></label>`;
    dialog('Services', `<form><p class="sub block">${T('A key is free with an account at comicvine.gamespot.com/api; Metron’s name and password come from metron.cloud. They stay on this phone.')}</p>
      ${well('s-vine', 'Comic Vine key', p.vineKey, 'password')}${well('s-user', 'Metron name', p.metronUser)}${well('s-pass', 'Metron password', p.metronPass, 'password')}
      <div class="actions"><button type="button" class="btn" data-act="close">${T('Cancel')}</button><button class="btn lit">${T('Save')}</button></div></form>`);
    $('dlg-body').querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      Store.setPref('vineKey', $('s-vine').value.trim()); Store.setPref('metronUser', $('s-user').value.trim()); Store.setPref('metronPass', $('s-pass').value);
      shutDialog(); refresh(); if (everySeries()) find();
    };
  }

  function setAdult(on) {
    Store.setPref('adult', on);
    q.adult = on ? 'all' : '';
    parts();
    find();
    refresh();
  }

  // ---------------------------------------------------------------- taps
  /** Ticks for the groups you block; `then` once done, if anything changed. */
  function block(title, groups, then) {
    const was = JSON.stringify(Store.blocked()), rows = () => groups.map((g, k) => { const on = Store.blocked().some((b) => b.id === g.id); return `<button class="row" data-row="${k}" aria-pressed="${on}"><span class="tick${on ? ' on' : ''}">${on ? icon('check') : ''}</span><span class="words"><span class="name">${esc(g.name)}</span>${g.n ? `<div class="detail">${many(g.n, 'chapter')}</div>` : ''}</span></button>`; }).join('');
    dialog(title, `<p class="sub block">${T('Tick a group to hide its chapters everywhere. Those already on this phone stay.')}</p><div class="card inset list filter-list scrolls" id="group-list">${rows()}</div><div class="actions"><button class="btn lit" data-row="done">${T('Done')}</button></div>`, (k) => {
      if (k === 'done') return shutDialog();
      Store.toggleBlocked(groups[+k]);
      const box = $('group-list'), y = box.scrollTop;
      box.innerHTML = rows(); NovaIcons.render(box); box.scrollTop = y;
    });
    closed = () => { if (JSON.stringify(Store.blocked()) !== was) { watch(); then(); } };
  }
  const flip = (k) => { Store.setPref(k, !Store.prefs()[k]); settings(); };
  const ACT = {
    close: shutDialog, back: leave, names: () => { open.names = !open.names; draw(); }, services, retry: () => find(page > 0), clear: () => { const { text, sort, adult } = q; q = { ...blank(), text, sort, adult }; origin(''); },
    filters: () => { filters = !filters; parts(); },
    sort: () => choices('Sort by', SORTS, q.sort, set('sort')),
    turn: () => choices('How pages turn', Object.entries(TURN), Store.prefs().turn, (v) => { Store.setPref('turn', v); settings(); }),
    volume: () => flip('volume'), saver: () => flip('saver'), unseen: () => flip('unseen'),
    adult() {
      if (Store.prefs().adult) return setAdult(false);
      dialog('+18 catalog', '<p class="sub block">' + T('It lists titles with explicit sexual content. Turn it on only if you are 18 or older.') + '</p><div class="actions"><button class="btn" data-act="close">' + T('Cancel') + '</button><button class="btn lit" data-act="grown">' + T('I’m 18 or older') + '</button></div>');
    },
    grown: () => { shutDialog(); setAdult(true); },
    whole() { if (open.whole || document.querySelector('#title h1.cut')) { open.whole = !open.whole; fit(); } },
    star: () => { Store.toggleFavourite(open.t); draw(); mark(); },
    list() {
      const t = open.t, now = Store.listOf(t.id), to = (n) => { if (n && !Store.isFavourite(t.id)) Store.toggleFavourite(t); Store.setList(t.id, n); shutDialog(); draw(); mark(); };
      dialog('Shelf', `<div class="card inset list filter-list scrolls">${Store.lists().map((n) => option(n, n, n === now, shelfName(n))).join('')}${option('', T('None'), !now)}</div>
        <form><label class="field"><span class="lbl">${T('New shelf')}</span><input class="well" id="list-name" maxlength="40" autocomplete="off"></label><div class="actions"><button class="btn lit">${T('Add')}</button></div></form>`, to);
      $('dlg-body').querySelector('form').onsubmit = (e) => { e.preventDefault(); if ($('list-name').value.trim()) to($('list-name').value); };
    },
    lists() { favList = ''; favourites(); scrollTo(0, 0); },
    newlist() {
      dialog('New shelf', '<form><label class="field"><span class="lbl">' + T('Its name') + '</span><input class="well" id="list-name" maxlength="40" autocomplete="off"></label><div class="actions"><button type="button" class="btn" data-act="close">' + T('Cancel') + '</button><button class="btn lit">' + T('Add') + '</button></div></form>');
      $('list-name').focus();
      $('dlg-body').querySelector('form').onsubmit = (e) => { e.preventDefault(); if ($('list-name').value.trim()) { Store.addList($('list-name').value); shutDialog(); favourites(); } };
    },
    favsort() { favSort = favSort ? 0 : 1; favourites(); },
    shelfmore: () => dialog(shelfName(favList), `<div class="card inset list"><button class="row" data-act="putmore"><span class="words"><span class="name">${T('Add a title')}</span></span><span class="chev">${icon('chevron')}</span></button><button class="row" data-act="droplist"><span class="words"><span class="name">${T('Remove this shelf')}</span></span><span class="chev">${icon('chevron')}</span></button></div>`),
    /** What you saved, a tap to put each on the shelf that is open or take it off. A title stands on one shelf. */
    putmore() {
      const name = favList, all = savedOnes().sort((a, b) => a.name.localeCompare(b.name)), was = Object.fromEntries(all.map((t) => [t.id, Store.listOf(t.id)]));
      const rows = () => all.map((t) => { const at = Store.listOf(t.id), on = at === name; return `<button class="row" data-row="${esc(t.id)}" aria-pressed="${on}"><span class="tick${on ? ' on' : ''}">${on ? icon('check') : ''}</span><span class="words"><span class="name">${esc(t.name)}</span>${at && !on ? `<div class="detail">${T('On {x}', { x: esc(shelfName(at)) })}</div>` : ''}</span></button>`; }).join('');
      if (!all.length) return dialog('Add a title', `<p class="sub block">${T('Only what you saved goes on a shelf, and nothing is saved yet. Open a title in the catalog and tap the star.')}</p><div class="actions"><button class="btn lit" data-act="close">${T('Done')}</button></div>`);
      dialog('Add a title', `<p class="sub block">${T('From what you saved. A title is on one shelf at a time.')}</p><div class="card inset list filter-list scrolls" id="put-list">${rows()}</div><div class="actions"><button class="btn lit" data-row="">${T('Done')}</button></div>`, (id) => {
        if (!id) { shutDialog(); return count(name); }
        Store.setList(id, Store.listOf(id) === name ? (was[id] === name ? '' : was[id]) : name);
        const box = $('put-list'), y = box.scrollTop;
        box.innerHTML = rows(); NovaIcons.render(box); box.scrollTop = y; favourites();
      });
    },
    droplist: () => dialog('Remove shelf', `<p class="sub block">${T('{x} goes. Its titles stay in My list.', { x: esc(shelfName(favList)) })}</p><div class="actions"><button class="btn" data-act="close">${T('Keep it')}</button><button class="btn lit" data-act="listgone">${T('Remove')}</button></div>`),
    unread: () => dialog('Clear reading history', `<p class="sub block">${T('KOMA forgets where you left off in {x} and which chapters you read. Bookmarks and downloads stay.', { x: esc(open.t.name) })}</p><div class="actions"><button class="btn" data-act="close">${T('Keep it')}</button><button class="btn lit" data-act="forgotten">${T('Clear')}</button></div>`),
    forgotten: () => { Store.clearHistory(open.t.id); shutDialog(); draw(); refresh(); },
    listgone: () => { Store.dropList(favList); shutDialog(); favourites(); },
    groups: () => block('Translation groups', open.editions.groups, () => { if (open) ACT.chapters(); }),
    blocked: () => block('Blocked groups', Store.blocked(), settings),
    lock: () => phone('lock', !lockOn()),
    news() { if (Store.prefs().news) { flip('news'); watch(); } else if (root.KomikuAndroid) phone('askNews'); },
    about: () => { open.about = !open.about; draw(); },
    order: () => { open.newest = !open.newest; draw(); },
    more: () => { open.shown += 200; draw(); },
    chapters: () => { open.editions = null; open.error = ''; open.asked = performance.now(); const me = open; draw(); chapters(me); },
    read() { const s = spot(open.t, open.list); if (s) read(s.k, s.place); else read(open.list.findIndex(readable), null); },
    offline,
    backup() { if (!root.KomikuAndroid) return; phone('saveBackup', Store.backup(), `KOMA ${new Date().toISOString().slice(0, 10)}.json`); },
    restore: () => phone('openBackup'),
    driveon() { pack(); phone('backupConnect'); },
    drivenow() { const d = drive(); if (d && d.hold) return phone('backupRestore'); pack(); phone('backupNow', false); },
    driveget: () => dialog('Restore', '<p class="sub">' + T('It is added to what is here. Nothing is lost.') + '</p><div class="actions"><button class="btn lit" data-row="drive">' + T('From Google Drive') + '</button></div><div class="actions"><button class="btn" data-row="file">' + T('From a file') + '</button></div>', (id) => { shutDialog(); phone(id === 'drive' ? 'backupRestore' : 'openBackup'); }),
    driveauto() {
      const d = drive(), seg = (id, list, on) => `<div class="seg" id="${id}">${list.map(([v, name]) => `<button aria-pressed="${v === on}">${T(name)}</button>`).join('')}</div>`, nets = [['wifi', 'Wi-Fi only'], ['any', 'Any network']];
      dialog('Automatic backups', `<div class="field"><span class="lbl">${T('How often')}</span>${seg('bk-often', OFTEN, d.frequency)}</div><div class="field"><span class="lbl">${T('Network')}</span>${seg('bk-net', nets, d.wifiOnly ? 'wifi' : 'any')}</div>
        <p class="hint">${T('Off backs up only when you tap the round button beside Backups.')}</p><div class="actions"><button class="btn lit" data-act="close">${T('Done')}</button></div>`);
      $('bk-often').addEventListener('pick', (e) => phone('backupSet', OFTEN[e.detail][0], drive().wifiOnly));
      $('bk-net').addEventListener('pick', (e) => phone('backupSet', drive().frequency, !e.detail));
    },
    driveoff: () => dialog('Disconnect', '<p class="sub">' + T('Automatic backups stop. What is already in your Google Drive stays there.') + '</p><div class="actions"><button class="btn" data-act="close">' + T('Cancel') + '</button><button class="btn lit" data-row="">' + T('Disconnect') + '</button></div>', () => { shutDialog(); phone('backupDisconnect'); }),
    add: () => { fileNote = ''; if (root.KomikuAndroid) phone('addFiles'); else { fileNote = T('Files are added in the Android app.'); favourites(); } },
    remove: () => dialog('Remove file', `<p class="sub block">${T('{x} goes from KOMA. The file you added it from stays where it is.', { x: esc(open.t.name) })}</p><div class="actions"><button class="btn" data-act="close">${T('Keep it')}</button><button class="btn lit" data-act="removed">${T('Remove')}</button></div>`),
    removed: () => { const t = open.t; if (Store.isFavourite(t.id)) Store.toggleFavourite(t); Store.forget(t.id); Store.dropMarks(t.id); phone('removeFile', t.id.slice(3)); shutDialog(); shut(); },
  };
  document.addEventListener('click', (e) => {
    if (favList && e.target.closest('.tabbar [data-page="page-favourites"]')) { favList = ''; favourites(); } // its tab leads to its top
    const b = e.target.closest('[data-act], [data-open], [data-resume], [data-pick], [data-row], [data-chapter], [data-similar], [data-mark], [data-list], [data-like], [data-tag], [data-demo], [data-untag], [data-kind]');
    if (!b || e.target.closest('#reader')) return;
    const d = b.dataset;
    if (!b.classList.contains('round') && !b.classList.contains('dim')) Nova.feel('tap'); // Nova's round ones tick by themselves
    if (d.act) ACT[d.act]();
    else if (d.open) { trail = []; show(d.open); }
    else if (d.resume) resume(d.resume);
    else if (d.pick) PICK[d.pick]();
    else if (d.row != null) act && act(d.row);
    else if (d.chapter) { const p = Store.place(open.t.id), c = open.list[+d.chapter]; read(+d.chapter, p && p.chapter.key === c.key && !p.over ? p : null); }
    else if (d.list != null) { favList = d.list; favourites(); scrollTo(0, 0); if (root.Motion) { [...$('page-favourites').children].forEach((x) => Motion.pageIn(x)); Motion.assemble($('page-favourites'), Nova.inView); } if (favList !== PHONE) count(favList); }
    else if (d.mark) toMark(open.t.id, Store.marksOf(open.t.id)[+d.mark]);
    else if (d.similar) lookFor(open.similar.liked[+d.similar].name);
    else if (d.like) { open.y = $('title').scrollTop; trail.push(open); show(d.like); }
    else if (d.tag || d.demo) lookBy(d);
    else if (d.untag) { if (d.untag === 'demo') q.demo = ''; q.genres = q.genres.filter((g) => g.id !== d.untag); q.without = q.without.filter((g) => g.id !== d.untag); parts(); find(); }
    else if (d.kind != null) { if (d.kind !== q.origin) origin(d.kind); }
  });

  // ---------------------------------------------------------------- what the phone asks of the page
  /** How tall the phone's own bars are, which the page goes under: 'top,foot'. */
  const bars = (both) => {
    both.split(',').forEach((n, k) => document.documentElement.style.setProperty(k ? '--inset-bottom' : '--inset-top', Math.max(8, +n) + 'px'));
    phone('tabs', document.querySelector('.tabbar').offsetHeight); // the phone's scroll bar ends where they begin
    if (open) fit();
  };
  root.Komiku = {
    bars,
    arrived: Sources.arrived,
    /** The phone put a story into the app's language; '' when it couldn't, and it may be asked again. */
    /** Back: the dialog, the reader, the title's page, the catalog; then the app closes. */
    back() {
      if (!$('layer').hidden) { shutDialog(); return true; }
      if (Reader.close()) return true;
      if (open) { leave(); return true; }
      if (favList && !$('page-favourites').hidden) { ACT.lists(); return true; }
      if ($('page-catalog').hidden) { document.querySelector('.tabbar [data-page="page-catalog"]').click(); return true; }
      return false;
    },
    /** A notification was tapped: to My list. */
    arrivedAt() { if (root.KomikuAndroid.goingTo() === 'favourites') { while (Komiku.back()); part = ''; document.querySelector('.tabbar [data-page="page-favourites"]').click(); } },
    newsAllowed(ok) {
      if (!ok) return say('New chapter notifications', 'Android isn’t letting KOMA show notifications. Allow them in the phone’s settings, under Apps, KOMA, then try again.');
      Store.setPref('news', true); watch(); settings();
    },
    lockChanged(on, why) {
      if (why === 'none') say('App lock', 'This phone has no screen lock. Set a PIN, pattern or fingerprint in its settings first.');
      if (why === 'gone') say('App lock', 'It’s off now, because this phone no longer has a screen lock.');
      settings();
    },
    keeping: Keep.page,
    kept: Keep.done,
    backupSaved(ok) { say('Save a backup', ok ? 'Saved. Your own files, chapters kept offline and service keys aren’t in it.' : 'It couldn’t be saved there. Try another folder.'); },
    driveChanged,
    /** What is in Drive ('' when nothing is): added to what is here, and both backed up. */
    driveFound(text) {
      const d = drive(), n = text ? Store.restore(text) : 0;
      if (n == null) { say('Google Drive', 'The backup in your Google Drive can’t be read, so it was left as it is. Rename or delete it there to start a new one.'); return; }
      if (text) refresh();
      if (text || (d && d.hold)) { pack(); phone('backupNow', true); }
      say('Google Drive', text ? T('Added. It had {x}.', { x: many(n, 'saved title') }) : d && d.hold ? 'Connected. Backups run on their own from now on.' : 'There’s no KOMA backup in this Google Drive yet.');
    },
    backupOpened(text) {
      const n = Store.restore(text);
      say('Open a backup', n == null ? 'This file isn’t a KOMA backup.' : T('Added. It had {x}.', { x: many(n, 'saved title') }));
      refresh();
    },
    filesChanged(note) { fileNote = note || ''; if (!$('page-favourites').hidden) favourites(); },
  };

  const say = (title, words) => dialog(title, `<p class="sub block">${esc(T(words))}</p><div class="actions"><button class="btn lit" data-act="close">${T('Done')}</button></div>`);

  // the words that are always there: the tab bar's, and the pages' own names
  document.documentElement.lang = I18n.lang;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T(el.dataset.t); });
  document.querySelectorAll('[data-t-name]').forEach((el) => el.setAttribute('aria-label', T(el.dataset.tName)));
  catalog();
  mark();
  news();
  Keep.start();
  Store.onSave(packSoon);
  { const d = drive(); if (d && d.connected && d.hold) phone('backupRestore'); } // connected, but closed before what Drive had was added
  if (root.KomikuAndroid && root.KomikuAndroid.bars) bars(root.KomikuAndroid.bars());
  addEventListener('resize', () => { if (open) fit(); });
  $('title').addEventListener('scroll', (e) => stillness(e.target), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) return news(); const d = drive(); if (d && d.connected) pack(); });
  const seen = { 'page-favourites': favourites, 'page-settings': settings };
  addEventListener('scroll', () => { places[here] = scrollY; document.body.classList.toggle('scrolled', scrollY > 12); stillness($('page-settings')); }, { passive: true });
  // before the kit shows the page (its own listener comes after), so it assembles what is there now
  document.querySelectorAll('.tabbar button').forEach((b) => b.addEventListener('click', () => {
    // each page is where you left it; its own tab, tapped again, takes it to the top
    const to = b.dataset.page, y = to === here ? 0 : places[to] || 0;
    here = to;
    (seen[to] || (() => {}))();
    document.querySelectorAll('.tabbar button').forEach((x) => { $(x.dataset.page).hidden = x !== b; });
    scrollTo(0, y);
  }));
  Nova.init(document.querySelector('.tabbar').parentElement);
  if (root.KomikuAndroid && root.KomikuAndroid.goingTo) Komiku.arrivedAt();
})(window);
