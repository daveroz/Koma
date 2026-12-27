/*
 * Komiku's pages: the catalog with its search, favourites, View (where you left off, your own files, how pages turn, the
 * services), a title's page over them, and the dialogs. The reader is reader.js.
 */
(function (root) {
  const { esc, label, phone } = Reader;
  const $ = (id) => document.getElementById(id);
  const icon = (n, on) => `<i data-i="${n}"${on ? ' data-on' : ''}></i>`;
  const statusOf = (t) => Sources.named(Sources.STATUSES, t.status);
  const KINDS = [['', 'All'], ['ja', 'Manga'], ['ko', 'Manhwa'], ['zh', 'Manhua'], ['us', 'American'], ['of', 'Official']];
  const SORTS = [['', 'Popular'], ['updated', 'Updated'], ['newest', 'Newest']];
  const blank = () => ({ text: '', genres: [], author: null, origin: '', lang: '', year: null, status: '', sort: '', shelf: '', adult: Store.prefs().adult ? 'all' : '' });
  const SHELVES = [['all', 'Everything'], ['', 'All ages'], ['only', '+18']];

  // ---------------------------------------------------------------- covers
  const pic = (t, big) => `<span class="pic"><span class="none">${esc(t.name)}</span>${t.thumb ? `<img alt="" loading="lazy" draggable="false" src="${esc(big ? t.cover || t.thumb : t.thumb)}">` : ''}</span>`;
  const known = new Map(); // titles on screen, by id
  function cover(t, detail) {
    known.set(t.id, t);
    return `<button class="cover" data-open="${esc(t.id)}">${pic(t)}<span class="name">${esc(t.name)}</span><span class="detail">${esc(detail)}</span></button>`;
  }
  document.addEventListener('load', (e) => { if (e.target.matches && e.target.matches('.pic img')) e.target.classList.add('in'); }, true);
  document.addEventListener('error', (e) => { 
    if (!e.target.matches || !e.target.matches('.pic img, .mono img')) return;
    // no connection: a title kept on the phone has its cover there too
    const at = e.target.closest('[data-open], [data-resume]'), k = Store.keptOf(at ? at.dataset.open || at.dataset.resume : open ? open.t.id : '')[0];
    if (k && !e.target.dataset.kept) { e.target.dataset.kept = '1'; e.target.src = keptCover(k); } else e.target.remove();
  }, true);
  const keptCover = (k) => `/kept/${encodeURIComponent(k.copy.id)}/cover`;
  const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
  const total = (id) => Store.keptOf(id).reduce((n, c) => n + c.bytes, 0);
  const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
  /** Where you are in a title, in words. */
  const spotName = (r) => `${label(r.chapter)} · ${r.over ? 'finished' : `page ${r.page + 1} of ${r.pages}`}`;

  // ---------------------------------------------------------------- the catalog
  let q = blank(), filters = false, page = 0, more = false, asked = 0, busy = false;
  const picked = () => [q.genres.length, q.author, !Sources.isOfficial(q) && q.origin, q.lang, q.year, q.status].filter(Boolean).length;
  const everySeries = () => q.origin === 'us' && q.shelf === 'all';

  function catalog() {
    const el = $('page-catalog');
    el.innerHTML = `<div class="head"><div><div class="kicker">Spanish and English</div><h1 class="title">Catalog</h1></div></div>
      <div id="going"></div>
      <form class="find"><input class="well" id="find" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search by title" aria-label="Search by title" value="${esc(q.text)}">
        <button type="button" class="btn round" data-act="filters" aria-label="Filters">${icon('filter')}</button></form>
      <div id="filters"></div>
      <div class="strip">${KINDS.map(([id, name]) => `<button class="chip${id === q.origin ? ' on' : ''}" data-kind="${id}">${name}</button>`).join('')}</div>
      <div id="shelf"></div>
      <div class="sec-head"><h2 class="section" id="found"></h2><button class="sec-state" data-act="sort"></button></div>
      <div class="covers" id="covers"></div><div id="tail"></div>`;
    Nova.init(el);
    el.querySelector('.strip').addEventListener('pick', (e) => origin(e.detail.dataset.kind));
    el.querySelector('.find').addEventListener('submit', (e) => { e.preventDefault(); $('find').blur(); });
    let typing = 0;
    $('find').addEventListener('input', (e) => { clearTimeout(typing); typing = setTimeout(() => { q.text = e.target.value; find(); }, 500); });
    going();
    parts();
    find();
  }
  /** What you read last, a tap from where you left it. */
  function going() {
    const r = Store.reading().find((x) => Store.shows(x.title));
    if (r) known.set(r.title.id, r.title);
    $('going').innerHTML = !r ? '' : `<div class="card list" style="margin-bottom:16px">${goingRow(r, 'Continue')}</div>`;
    NovaIcons.render($('going'));
  }
  const goingRow = (r, kicker) => `<button class="row" data-resume="${esc(r.title.id)}"><span class="mono" style="overflow:hidden">${r.title.thumb ? `<img alt="" src="${esc(r.title.thumb)}" style="width:44px;height:44px;object-fit:cover">` : ''}</span>
    <span class="words">${kicker ? `<span class="lbl" style="display:block;margin-bottom:4px">${kicker}</span>` : ''}<span class="name">${esc(r.title.name)}</span><div class="detail">${esc(spotName(r))}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  function origin(id) {
    // the services name genres and people their own way, so those picked for one mean nothing to the other
    if ((q.origin === 'us') !== (id === 'us')) { q.genres = []; q.author = null; q.shelf = ''; }
    q.origin = id;
    document.querySelectorAll('#page-catalog .chip').forEach((c) => c.classList.toggle('on', c.dataset.kind === id));
    parts();
    find();
  }
  const fields = () => [
    ['genre', 'Genre', q.genres.map((g) => g.name).join(', ')], ['author', 'Author', q.author && q.author.name],
    ['origin', 'Country of origin', Sources.named(Sources.ORIGINS, q.origin)], ['lang', 'Language', Sources.named(Sources.LANGS, q.lang)],
    ['year', 'Year', q.year], ['status', 'Status', Sources.named(Sources.STATUSES, q.status)]];
  /** What depends on what's picked: the search's rows, the American shelf's switch, how the list is sorted. */
  function parts() {
    const f = $('filters'), n = picked(), all = everySeries();
    f.innerHTML = !filters ? '' : `<div class="sec-head" style="padding-top:8px"><h2 class="section">Search by</h2><span class="sec-state">${n ? `${n} picked` : ''}</span></div>
      ${all ? '<p class="hint" style="padding:0 2px 16px">Comic Vine and Metron are searched by title only.</p>' : `<div class="card list">${fields().map(([id, name, v]) => `<button class="row" data-pick="${id}"><span class="words"><span class="name">${name}</span>${v ? `<div class="detail">${esc(v)}</div>` : ''}</span>${v ? '' : '<span class="value" style="color:var(--label)">Any</span>'}<span class="chev">${icon('chevron')}</span></button>`).join('')}</div>
      ${n ? '<div class="actions"><button class="btn" data-act="clear">Clear all</button></div>' : ''}<div class="block"></div>`}`;
    const b = document.querySelector('[data-act="filters"]');
    b.classList.toggle('on', filters || n > 0);
    b.setAttribute('aria-expanded', filters);
    const s = $('shelf');
    s.innerHTML = q.origin !== 'us' ? (Store.prefs().adult ? `<div class="seg block">${SHELVES.map(([id, name]) => `<button aria-pressed="${id === q.adult}">${name}</button>`).join('')}</div>` : '') : `<div class="seg block"><button aria-pressed="${!all}">To read here</button><button aria-pressed="${all}">Every series</button></div>`;
    Nova.init(f); Nova.init(s);
    const seg = s.querySelector('.seg');
    if (seg) seg.addEventListener('pick', (e) => { if (q.origin === 'us') q.shelf = e.detail ? 'all' : ''; else q.adult = SHELVES[e.detail][0]; parts(); find(); });
    document.querySelector('[data-act="sort"]').textContent = Sources.isOfficial(q) ? 'Newest chapters' : q.text.trim() && !q.sort && q.origin !== 'us' ? 'Best match' : SORTS.find(([id]) => id === q.sort)[1];
  }
  const asking = () => ({ ...q, genres: q.genres.map((g) => g.id) });
  async function find(again) {
    if (!again) { page = 0; more = false; $('covers').innerHTML = ''; $('found').textContent = ''; $('tail').innerHTML = '<p class="note">Looking</p>'; parts(); }
    const turn = ++asked;
    busy = true;
    try {
      const r = await Sources.search(asking(), page);
      if (turn !== asked) return;
      more = r.more;
      const one = (t) => cover(t, t.site || t.elsewhere ? t.site || t.elsewhere : t.aka ? `Also ${t.aka}` : [t.kind === 'Comic' ? '' : t.kind, t.year].filter(Boolean).join(' · ') || statusOf(t));
      $('covers').insertAdjacentHTML('beforeend', r.items.map(one).join(''));
      $('found').textContent = Sources.isOfficial(q) ? `Official in ${q.lang === 'en' ? 'English' : 'Spanish'}` : r.total ? `${r.total.toLocaleString('en')} title${r.total === 1 ? '' : 's'}` : '';
      const near = r.close || [], hidden = q.text.trim() && q.origin !== 'us' && !q.adult && (!r.total || near.length) ? `<p class="hint">+18 titles weren’t searched. ${Store.prefs().adult ? 'Pick Everything to include them.' : 'Turn them on in View.'}</p>` : '';
      $('tail').innerHTML = near.length ? `<div class="sec-head"><h2 class="section">${r.items.length ? 'Close to it' : 'No exact match. Close to it'}</h2></div><div class="covers">${near.map(one).join('')}</div>${hidden}`
        : $('covers').children.length ? '' : r.more ? '<p class="note">Looking</p>' : `<p class="note">Nothing matches. Try fewer filters or another spelling.</p>${hidden}`;
      if (!again) Motion.cascade([...$('covers').children].filter(Nova.inView), 0, 30);
    } catch (e) {
      if (turn !== asked) return;
      const key = everySeries() && !Sources.canList();
      $('tail').innerHTML = `<div class="note">${esc(e.message)}<br><button class="btn" data-act="${key ? 'services' : 'retry'}">${key ? 'Add one' : 'Try again'}</button></div>`;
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

  // ---------------------------------------------------------------- favourites
  let favSort = 0, favList = '';
  function favourites() {
    const every = Store.favourites().map((f) => f.title).filter(Store.shows), el = $('page-favourites');
    if (!Store.lists().includes(favList)) favList = '';
    const all = favList ? every.filter((t) => Store.listOf(t.id) === favList) : every;
    if (favSort) all.sort((a, b) => a.name.localeCompare(b.name)); else all.sort((a, b) => !!Store.fresh(b.id) - !!Store.fresh(a.id));
    const news = all.filter((t) => Store.fresh(t.id)).length;
    el.innerHTML = `<div class="head"><div><div class="kicker">${many(all.length, 'title')}${news ? ` · ${news} with new chapters` : ''}</div><h1 class="title">Favourites</h1></div></div>
      ${every.length ? `<div class="strip" style="margin-bottom:12px">${['', ...Store.lists()].map((n) => `<button class="chip${n === favList ? ' on' : ''}" data-list="${esc(n)}">${esc(n || 'All')}</button>`).join('')}</div>` : ''}
      ${all.length ? `<div class="seg"><button aria-pressed="${!favSort}">Last added</button><button aria-pressed="${!!favSort}">By name</button></div>
        <div class="covers block">${all.map((t) => { const p = Store.place(t.id), n = Store.fresh(t.id); return cover(t, n ? `${n} new` : p ? label(p.chapter) : t.src === 'my' ? 'Your file' : t.kind); }).join('')}</div>`
        : every.length ? '<p class="note">Nothing in this list yet. Open a favourite and pick its list.</p>' : '<p class="note">None yet. Open a title and tap the star to keep it here.</p>'}
      ${favList ? '<div class="actions"><button class="btn" data-act="droplist">Remove this list</button></div>' : ''}`;
    Nova.init(el);
    const seg = el.querySelector('.seg');
    if (seg) seg.addEventListener('pick', (e) => { favSort = e.detail; favourites(); });
    const lists = el.querySelector('.strip');
    if (lists) lists.addEventListener('pick', (e) => { favList = e.detail.dataset.list; favourites(); });
  }

  // ---------------------------------------------------------------- view: where you left off, your files, how pages turn
  const TURN = { auto: 'By type', ltr: 'Left to right', rtl: 'Right to left', down: 'Top to bottom' };
  const files = () => { try { return JSON.parse(root.KomikuAndroid.files()); } catch (e) { return []; } };
  const mine = (f) => ({ id: 'my:' + f.id, src: 'my', name: f.name, kind: 'Comic', origin: '', year: null, status: '', authors: [], genres: [], langs: [], ids: {},
    thumb: `/my/${encodeURIComponent(f.id)}/0`, cover: `/my/${encodeURIComponent(f.id)}/0`, count: f.count, strip: false, about: '' });
  let fileNote = '';
  function view() {
    const el = $('page-view'), seen = (x) => Store.shows(x.title), going = Store.reading().filter(seen).slice(0, 12), own = files().map(mine), kept = Store.kept().filter(seen), marks = Store.marks().filter(seen), pr = Store.prefs();
    const services = [pr.vineKey && 'Comic Vine', pr.metronUser && 'Metron'].filter(Boolean).join(', ');
    el.innerHTML = `<div class="head"><div><div class="kicker">Where you left off</div><h1 class="title">View</h1></div></div>
      ${going.length ? `<div class="card list">${going.map((r) => { known.set(r.title.id, r.title); return goingRow(r); }).join('')}</div>`
        : '<p class="note" style="padding-top:0">What you read shows here, at the page you left it.</p>'}
      ${kept.length || Keep.left() ? `<div class="sec-head"><h2 class="section">On this phone</h2><span class="sec-state">${kept.length ? size(kept.reduce((n, k) => n + total(k.title.id), 0)) : ''}</span></div>
      <div class="card list"><div class="card-note" data-keeping></div>${kept.map((k) => { known.set(k.title.id, k.title); const own = Object.values(k.chapters); return `<button class="row" data-open="${esc(k.title.id)}"><span class="mono" style="overflow:hidden"><img alt="" src="${esc(keptCover(own[0]))}" style="width:44px;height:44px;object-fit:cover"></span><span class="words"><span class="name">${esc(k.title.name)}</span><div class="detail">${many(own.length, 'chapter')} · ${size(total(k.title.id))}</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}</div>` : ''}
      ${marks.length ? `<div class="sec-head"><h2 class="section">Bookmarks</h2></div><div class="card list">${marks.flatMap((m) => { known.set(m.title.id, m.title); return m.pages.map((p, k) => markRow(p, k, m.title)); }).slice(0, 60).join('')}</div>` : ''}
      <div class="sec-head"><h2 class="section">Your files</h2><span class="sec-state">${own.length || ''}</span></div>
      <div class="card list">${fileNote ? `<div class="card-note"><p class="warn">${esc(fileNote)}</p></div>` : ''}
        ${own.map((t) => { known.set(t.id, t); return `<button class="row" data-open="${esc(t.id)}"><span class="words"><span class="name">${esc(t.name)}</span><div class="detail">${t.count} pages</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}
        <button class="row" data-act="add"><span class="words"><span class="name" style="color:var(--soft)">Add a CBZ, ZIP or PDF</span></span><span class="chev">${icon('plus')}</span></button></div>
      <div class="sec-head"><h2 class="section">Settings</h2></div>
      <div class="card list">
        <button class="row" data-act="turn"><span class="words"><span class="name">How pages turn</span><div class="detail">${pr.turn === 'auto' ? 'Manga right to left, manhwa and manhua top to bottom, comics left to right' : 'Unless you change it while reading'}</div></span><span class="value">${TURN[pr.turn]}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="volume"><span class="words"><span class="name">Volume keys turn pages</span><div class="detail">Down goes on, up goes back</div></span><span class="value">${pr.volume ? 'On' : 'Off'}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="saver"><span class="words"><span class="name">Data saver</span><div class="detail">Smaller, less sharp pages from MangaDex</div></span><span class="value">${pr.saver ? 'On' : 'Off'}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="unseen"><span class="words"><span class="name">Private reading</span><div class="detail">${pr.unseen ? 'Where you leave off isn’t being remembered' : 'Reads without remembering where you left off'}</div></span><span class="value">${pr.unseen ? 'On' : 'Off'}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="news"><span class="words"><span class="name">New chapter notifications</span><div class="detail">For your favourites, a few times a day, even with Komiku closed</div></span><span class="value">${pr.news ? 'On' : 'Off'}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="lock"><span class="words"><span class="name">App lock</span><div class="detail">Asks for your fingerprint or the phone’s PIN</div></span><span class="value">${lockOn() ? 'On' : 'Off'}</span><span class="chev">${icon('chevron')}</span></button>
        ${Store.blocked().length ? `<button class="row" data-act="blocked"><span class="words"><span class="name">Blocked groups</span><div class="detail">Their chapters aren’t shown</div></span><span class="value">${Store.blocked().length}</span><span class="chev">${icon('chevron')}</span></button>` : ''}
        <button class="row" data-act="adult"><span class="words"><span class="name">+18 catalog</span><div class="detail">${pr.adult ? 'Turning it off also hides its titles from Favourites and View' : 'Adult titles, on their own or with the rest'}</div></span><span class="value">${pr.adult ? 'On' : 'Off'}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="services"><span class="words"><span class="name">Comic Vine and Metron</span><div class="detail">Lists of American comics, with your own key</div></span><span class="value">${esc(services || 'Off')}</span><span class="chev">${icon('chevron')}</span></button>
        <button class="row" data-act="backup"><span class="words"><span class="name">Save a backup</span><div class="detail">Favourites and where you are, in a file</div></span><span class="chev">${icon('upload')}</span></button>
        <button class="row" data-act="restore"><span class="words"><span class="name">Open a backup</span><div class="detail">Adds it to what is here</div></span><span class="chev">${icon('download')}</span></button></div>
      <p class="hint">Titles and chapters come from MangaDex and its scanlation groups, and from the Internet Archive. Pepper&amp;Carrot is by David Revoy, under the Creative Commons Attribution 4.0 licence. Scores come from AniList, MyAnimeList and Kitsu; other names from MangaUpdates.</p>`;
    Nova.init(el);
    keeping();
  }

  /** A bookmarked page: on View under its title's name, on the title's own page by its chapter. */
  const markRow = (m, k, t) => `<button class="row" data-mark="${k}"${t ? ` data-of="${esc(t.id)}"` : ''}><span class="words"><span class="name">${esc(t ? t.name : label(m))}</span><div class="detail">${t ? `${esc(label(m))} · ` : ''}page ${m.page + 1}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  const lockOn = () => { try { return !!root.KomikuAndroid.lockOn(); } catch (e) { return false; } };
  /** Hands the phone what to look for while Komiku is closed. An adult title goes without its name. */
  let handing = 0;
  function watch() {
    clearTimeout(handing);
    handing = setTimeout(() => phone('watch', JSON.stringify({ on: !!Store.prefs().news, blocked: Store.blocked().map((g) => g.id),
      titles: Store.favourites().filter((f) => f.title.src === 'md' && Store.shows(f.title)).map((f) => ({ id: f.title.id.slice(3), name: f.title.adult ? '' : f.title.name, at: f.seen || f.at })) })), 400);
  }

  // ---------------------------------------------------------------- chapters kept on the phone
  /** How keeping goes, wherever it is told: on View for all of it, on a title's page for its own. */
  function keeping() {
    document.querySelectorAll('[data-keeping]').forEach((el) => {
      const id = el.dataset.keeping, n = Keep.left(id), at = Keep.now(), here = at && (!id || at.title === id);
      const words = n ? `Keeping ${many(n, 'chapter')}${here ? ` · page ${at.page} of ${at.pages}` : ''}. Leave Komiku open.` : '';
      el.hidden = !words && !Keep.note;
      el.innerHTML = `${words ? `<p>${esc(words)}</p>` : ''}${Keep.note ? `<p class="warn">${esc(Keep.note)}</p>` : ''}`;
    });
  }
  Keep.changed = (whole) => {
    if (whole && open) { relist(open); draw(); }
    if (whole && !$('page-view').hidden) view();
    keeping();
  };
  function offline() {
    const { t, list } = open, own = Store.keptOf(t.id), left = Keep.left(t.id), queued = new Set(Store.queue().filter((x) => x.title.id === t.id).map((x) => x.chapter.key));
    const s = spot(t, list), away = list.slice(s ? s.k : 0).filter((c) => readable(c) && !own.some((x) => x.key === c.key) && !queued.has(c.key));
    const read = own.filter((c) => Store.hasRead(t.id, c.key)), n = away.length;
    const rows = [n && ['1', label(away[0])], n > 5 && ['5', 'The next 5'], n > 20 && ['20', 'The next 20'], n > 1 && [String(n), `All ${n} from here on`],
      left && ['stop', `Stop keeping ${many(left, 'chapter')}`], read.length && read.length < own.length && ['read', `Remove ${many(read.length, 'chapter')} you’ve read`],
      own.length && ['all', `Remove all ${own.length} (${size(total(t.id))})`]].filter(Boolean);
    dialog('Keep offline', `<div class="card inset list filter-list">${rows.map(([id, name]) => option(id, name)).join('') || '<div class="card-note" style="padding-bottom:14px"><p>Nothing more to keep from here on.</p></div>'}</div>`, (id) => {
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
    const me = open = { t, editions: null, i: 0, list: [], newest: false, shown: 60, info: null, since: f ? f.seen || f.at : Infinity };
    relist(me);
    $('title').hidden = false;
    $('title').scrollTop = 0;
    draw();
    Motion.pageIn($('title').querySelector('.page'));
    Sources.info(t).then((x) => { if (open === me && x) { me.info = x; draw(); } });
    Sources.similar(t, !!Store.prefs().adult).then((x) => { if (open === me && x.length) { me.similar = x; draw(); } }, () => {});
    if (t.src !== 'my' && Store.isFavourite(id) || Store.place(id)) {
      // kept a while ago: its status or cover may have changed
      if (t.src !== 'my') Sources.title(id).then((n) => { Store.refresh(n); known.set(id, n); if (open === me) { me.t = n; draw(); } }, () => {});
    }
    await chapters(me);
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
  const day = (at) => (at ? new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  function rowOf(c, k) {
    const { t, editions, i, since } = open, main = editions && editions[i], from = c.copies[0], away = from.link, stand = main && from.lang && !main.chapters.some((x) => x.key === c.key);
    const others = c.copies.filter((x) => !x.link && x.src !== 'off').length - 1, fresh = new Date(from.at).getTime() > since && !Store.hasRead(t.id, c.key);
    return `<button class="row${Store.hasRead(t.id, c.key) ? ' done' : ''}" data-chapter="${k}"><span class="words"><span class="name">${esc(label(c))}${stand ? `<span class="tag small">${esc(Sources.named(Sources.LANGS, from.lang))}</span>` : ''}${fresh ? '<span class="tag small">New</span>' : ''}</span>
      <div class="detail">${esc([c.num != null && c.num !== '' ? c.name : '', from.group, day(from.at), from.src === 'off' ? 'on this phone' : away ? 'opens its official site' : others > 0 ? `${others} backup${others > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '))}</div></span><span class="chev">${icon(away ? 'link' : 'chevron')}</span></button>`;
  }
  /** The official sites AniList and MangaDex know, its chapters' own among them, one for each site and language, Spanish first. */
  function officials(t, info, editions) {
    const all = [...((info && info.links) || []), ...Sources.linked(editions), ...(t.official || [])], key = (l) => `${l.name} ${l.detail}`.toLowerCase();
    return all.filter((l, k) => all.findIndex((x) => key(x) === key(l)) === k && !(l.detail === 'The original' && all.length > 1)).sort((a, b) => /spanish/i.test(b.detail) - /spanish/i.test(a.detail));
  }
  const readable = (c) => c.copies.some((x) => !x.link);
  function draw() {
    const { t, editions, i, list, info, newest, shown, error } = open, el = $('title'), y = el.scrollTop, fav = Store.isFavourite(t.id), go = spot(t, list);
    const first = list.findIndex(readable);
    const order = list.map((c, k) => [c, k]);
    if (newest) order.reverse();
    const facts = [['Status', statusOf(t)], ['Published', t.year], ['Country of origin', t.origin], ['Languages', t.langs.map((l) => Sources.named(Sources.LANGS, l)).join(', ')],
      ['Score', info && info.score ? `${info.score.toFixed(1)} on ${info.from}` : ''], ['Chapters in all', info && info.chapters], ['Issues in all', (t.src === 'cv' || t.src === 'me') && t.count]].filter(([, v]) => v);
    const main = editions && editions[i], others = (t.names || []).filter((n) => n !== t.name), gaps = Sources.missing(list), like = open.similar || [], bookmarks = Store.marksOf(t.id), groups = (editions && editions.groups) || [], barred = groups.filter((g) => Store.blocked().some((b) => b.id === g.id)).length;
    const links = open.links = officials(t, info, editions), away = first < 0 && (error || editions) ? links[0] : null;
    el.innerHTML = `<div class="page"><div class="bar-top"><button class="btn round" data-act="back" aria-label="Back">${icon('back')}</button>
        ${t.src === 'my' ? `<div style="display:flex;gap:8px"><button class="btn round" data-act="remove" aria-label="Remove this file">${icon('trash')}</button>` : '<div>'}<button class="btn round${fav ? ' on' : ''}" data-act="star" aria-pressed="${fav}" aria-label="Favourite">${icon('star', fav)}</button></div></div>
      <div class="lead-in">${pic(t, true)}<div class="words"><div class="kicker">${t.src === 'my' ? 'Your file' : esc(t.kind)}</div><h1>${esc(t.name)}</h1><p class="sub">${esc(t.authors.map((a) => a.name).join(', '))}</p></div></div>
      ${first >= 0 ? `<button class="btn lit main-act" data-act="read">${go ? `Continue ${esc(label(list[go.k]))}` : 'Start reading'}</button>` : ''}
      ${first >= 0 && t.src !== 'my' && Keep.can() ? `<button class="btn main-act" data-act="offline">${Store.keptOf(t.id).length ? `${many(Store.keptOf(t.id).length, 'chapter')} on this phone` : 'Keep offline'}</button><div class="hint" data-keeping="${esc(t.id)}" hidden></div>` : ''}
      ${fav ? `<button class="btn main-act" data-act="list">${Store.listOf(t.id) ? `List: ${esc(Store.listOf(t.id))}` : 'Add to a list'}</button>` : ''}
      ${away ? `<button class="btn lit main-act" data-link="0">Read on ${esc(away.name)}</button>` : ''}
      ${facts.length ? `<div class="card facts block">${facts.map(([k, v]) => `<div><span class="lbl">${k}</span><span class="val">${esc(v)}</span></div>`).join('')}</div>` : ''}
      ${t.about ? `<p class="body about block${open.about ? ' open' : ''}" data-act="about">${esc(t.about)}</p>` : ''}
      ${others.length ? `<p class="hint block">Also known as ${esc(others.slice(0, 8).join(' · '))}</p>` : ''}
      ${t.genres.length ? `<div class="tags block">${t.genres.map((g) => `<span class="tag">${esc(g)}</span>`).join('')}</div>` : ''}
      ${links.length ? `<div class="sec-head"><h2 class="section">Read officially</h2></div><div class="card list">${links.map((l, k) => `<button class="row" data-link="${k}"><span class="words"><span class="name">${esc(l.name)}</span>${l.detail ? `<div class="detail">${esc(l.detail)}</div>` : ''}</span><span class="chev">${icon('link')}</span></button>`).join('')}</div>` : ''}
      ${bookmarks.length ? `<div class="sec-head"><h2 class="section">Bookmarks</h2></div><div class="card list">${bookmarks.map((m, k) => markRow(m, k)).join('')}</div>` : ''}
      <div class="sec-head"><h2 class="section">${list.length ? `${list.length} chapter${list.length === 1 ? '' : 's'}` : 'Chapters'}</h2>${list.length > 1 ? `<button class="sec-state" data-act="order">${newest ? 'Newest first' : 'Oldest first'}</button>` : ''}</div>
      ${editions && editions.length > 1 ? `<div class="seg" style="margin-bottom:16px">${editions.map((e, k) => `<button aria-pressed="${k === i}">${esc(e.name)} · ${e.chapters.length}</button>`).join('')}</div>` : ''}
      ${gaps.length ? `<p class="hint" style="margin-bottom:12px">Missing ${gaps.length === 1 && !/ to /.test(gaps[0]) ? 'chapter' : 'chapters'} ${esc(gaps.slice(0, 6).join(', '))}${gaps.length > 6 ? ' and more' : ''}</p>` : ''}
      ${error ? `<div class="note" style="padding-top:0">${list.length ? 'Only what is on this phone. ' : ''}${esc(error)}<br><button class="btn" data-act="chapters">Try again</button></div>` : ''}
      ${error && !list.length ? ''
        : !editions && !list.length ? '<p class="note" style="padding-top:0">Looking for chapters</p>'
          : !list.length ? barred ? '<p class="note" style="padding-top:0">The chapters here are from groups you blocked.</p>' : `<p class="note" style="padding-top:0">None to read here in Spanish or English.${t.elsewhere && t.elsewhere !== 'Not available here' ? ` ${esc(t.elsewhere)}.` : ''}</p>`
            : `<div class="card list">${order.slice(0, shown).map(([c, k]) => rowOf(c, k)).join('')}</div>${order.length > shown ? `<div class="actions"><button class="btn" data-act="more">${order.length - shown} more</button></div>` : ''}
              ${main && list.length > main.chapters.length ? `<p class="hint">${esc(main.name)} has the ${i ? 'chapters you picked' : 'most to read here'}; the ones it lacks come from the other.</p>` : ''}`}
      ${groups.length ? `<div class="actions"><button class="btn" data-act="groups">Translation groups${barred ? ` · ${barred} blocked` : ''}</button></div>` : ''}
      ${like.length ? `<div class="sec-head"><h2 class="section">Similar titles</h2></div><div class="covers">${like.map((s, k) => `<button class="cover" data-similar="${k}">${pic(s)}<span class="name">${esc(s.name)}</span></button>`).join('')}</div>` : ''}</div>`;
    Nova.init(el);
    el.scrollTop = y;
    keeping();
    const seg = el.querySelector('.seg');
    if (seg) seg.addEventListener('pick', (e) => { open.i = e.detail; relist(open); draw(); });
  }
  function read(k, place) {
    const c = open.list[k];
    if (!readable(c)) return phone('open', c.copies[0].link);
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
  function shut() { open = null; $('title').hidden = true; $('title').innerHTML = ''; refresh(); }
  /** Searches the whole catalog for a title by name. */
  function lookFor(name) {
    shut();
    q = { ...blank(), text: name };
    document.querySelector('.tabbar [data-page="page-catalog"]').click();
    $('find').value = name;
    origin('');
  }
  function refresh() { going(); mark(); if (!$('page-favourites').hidden) favourites(); if (!$('page-view').hidden) view(); }

  // ---------------------------------------------------------------- dialogs
  let act = null;
  function dialog(title, html, onRow) {
    $('dlg-title').textContent = title;
    $('dlg-body').innerHTML = html;
    act = onRow;
    $('layer').hidden = false;
    Nova.init($('layer'));
    Motion.wipe($('dlg-title'), 40, 520);
  }
  let closed = null; // what waits for the dialog to close
  const shutDialog = () => { $('layer').hidden = true; $('dlg-body').innerHTML = ''; act = null; const then = closed; closed = null; if (then) then(); };
  const option = (id, name, on) => `<button class="row" data-row="${esc(id)}"><span class="words"><span class="name">${esc(name)}</span></span>${on ? `<span class="chev">${icon('check')}</span>` : ''}</button>`;
  const choices = (title, list, chosen, then) => dialog(title, `<div class="card inset list filter-list">${list.map(([id, name]) => option(id, name, id === (chosen || ''))).join('')}</div>`, (id) => { shutDialog(); then(id); });
  const plus = (list) => [['', 'Any'], ...list.map((x) => [x.id, x.name])];
  const set = (k) => (v) => { q[k] = v; parts(); find(); };

  const PICK = {
    origin: () => choices('Country of origin', plus(Sources.ORIGINS), q.origin, origin),
    lang: () => choices('Language', plus(Sources.LANGS), q.lang, set('lang')),
    status: () => choices('Status', plus(Sources.STATUSES), q.status, set('status')),
    year() {
      dialog('Year', `<form><input class="well" id="year" inputmode="numeric" maxlength="4" placeholder="${new Date().getFullYear()}" aria-label="Year published" value="${q.year || ''}"><p class="hint" id="year-note"></p>
        <div class="actions"><button type="button" class="btn" data-row="">Any year</button><button class="btn lit">Search</button></div></form>`, () => { shutDialog(); set('year')(null); });
      $('year').focus();
      $('dlg-body').querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const y = +$('year').value;
        if (!(y >= 1800 && y <= new Date().getFullYear() + 1)) { $('year-note').textContent = 'Type a year with four digits, such as 1998.'; return; }
        shutDialog(); set('year')(y);
      };
    },
    async genre() {
      let chosen = [...q.genres], list = [];
      dialog('Genre', `<input class="well" id="genre-find" type="search" placeholder="Find a genre" aria-label="Find a genre" autocomplete="off"><div class="card inset list filter-list" id="genre-list"><div class="card-note"><p>Getting the list</p></div></div>
        <div class="actions"><button class="btn" data-row="any">Any genre</button><button class="btn lit" data-row="done">Search</button></div>`, (id) => {
        if (id === 'done' || id === 'any') { shutDialog(); return set('genres')(id === 'any' ? [] : chosen); }
        const g = list.find((x) => x.id === id);
        chosen = chosen.some((x) => x.id === id) ? chosen.filter((x) => x.id !== id) : [...chosen, g];
        rows();
      });
      const rows = () => {
        const box = $('genre-list'), find = $('genre-find').value.toLowerCase(), y = box.scrollTop;
        box.innerHTML = list.filter((g) => g.name.toLowerCase().includes(find)).map((g) => { const on = chosen.some((x) => x.id === g.id); return `<button class="row" data-row="${esc(g.id)}" aria-pressed="${on}"><span class="tick${on ? ' on' : ''}">${on ? icon('check') : ''}</span><span class="words"><span class="name">${esc(g.name)}</span></span></button>`; }).join('') || '<div class="card-note" style="padding-bottom:14px"><p>No genre by that name.</p></div>';
        NovaIcons.render(box);
        box.scrollTop = y;
      };
      const box = $('genre-list');
      try { list = await Sources.genres(q); if (box.isConnected) { rows(); $('genre-find').oninput = rows; } } catch (e) { if (box.isConnected) box.innerHTML = `<div class="card-note" style="padding-bottom:14px"><p class="warn">${esc(e.message)}</p></div>`; }
    },
    author() {
      let list = [], typing = 0, turn = 0;
      dialog('Author', `<input class="well" id="who" type="search" placeholder="Writer or artist" aria-label="Writer or artist" autocomplete="off"><div class="card inset list filter-list" id="who-list"></div>
        <div class="actions"><button class="btn" data-row="any">Any author</button></div>`, (k) => { const a = list[+k]; shutDialog(); set('author')(k === 'any' ? null : a); });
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
            box.innerHTML = list.map((a, k) => option(k, a.name)).join('') || '<div class="card-note" style="padding-bottom:14px"><p>No one by that name.</p></div>';
          } catch (x) { if (me === turn && box.isConnected) box.innerHTML = `<div class="card-note" style="padding-bottom:14px"><p class="warn">${esc(x.message)}</p></div>`; }
        }, 400);
      };
    },
  };
  function services() {
    const p = Store.prefs(), well = (id, name, v, type) => `<label class="field"><span class="lbl">${name}</span><input class="well" id="${id}" type="${type || 'text'}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(v || '')}"></label>`;
    dialog('Services', `<form><p class="sub block">A key is free with an account at comicvine.gamespot.com/api; Metron’s name and password come from metron.cloud. They stay on this phone.</p>
      ${well('s-vine', 'Comic Vine key', p.vineKey, 'password')}${well('s-user', 'Metron name', p.metronUser)}${well('s-pass', 'Metron password', p.metronPass, 'password')}
      <div class="actions"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn lit">Save</button></div></form>`);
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
    dialog(title, `<p class="sub block">Tick a group to hide its chapters everywhere. Those already on this phone stay.</p><div class="card inset list filter-list" id="group-list">${rows()}</div><div class="actions"><button class="btn lit" data-row="done">Done</button></div>`, (k) => {
      if (k === 'done') return shutDialog();
      Store.toggleBlocked(groups[+k]);
      const box = $('group-list'), y = box.scrollTop;
      box.innerHTML = rows(); NovaIcons.render(box); box.scrollTop = y;
    });
    closed = () => { if (JSON.stringify(Store.blocked()) !== was) { watch(); then(); } };
  }
  const flip = (k) => { Store.setPref(k, !Store.prefs()[k]); view(); };
  const ACT = {
    close: shutDialog, back: shut, services, retry: () => find(page > 0), clear: () => { const { text, sort, adult } = q; q = { ...blank(), text, sort, adult }; origin(''); },
    filters: () => { filters = !filters; parts(); },
    sort: () => choices('Sort by', SORTS, q.sort, set('sort')),
    turn: () => choices('How pages turn', Object.entries(TURN), Store.prefs().turn, (v) => { Store.setPref('turn', v); view(); }),
    volume: () => flip('volume'), saver: () => flip('saver'), unseen: () => flip('unseen'),
    adult() {
      if (Store.prefs().adult) return setAdult(false);
      dialog('+18 catalog', '<p class="sub block">It lists titles with explicit sexual content. Turn it on only if you are 18 or older.</p><div class="actions"><button class="btn" data-act="close">Cancel</button><button class="btn lit" data-act="grown">I’m 18 or older</button></div>');
    },
    grown: () => { shutDialog(); setAdult(true); },
    star: () => { Store.toggleFavourite(open.t); draw(); mark(); },
    list() {
      const id = open.t.id, now = Store.listOf(id), to = (n) => { Store.setList(id, n); shutDialog(); draw(); };
      dialog('List', `<div class="card inset list filter-list">${Store.lists().map((n) => option(n, n, n === now)).join('')}${option('', 'None', !now)}</div>
        <form><label class="field"><span class="lbl">New list</span><input class="well" id="list-name" maxlength="40" autocomplete="off"></label><div class="actions"><button class="btn lit">Add</button></div></form>`, to);
      $('dlg-body').querySelector('form').onsubmit = (e) => { e.preventDefault(); if ($('list-name').value.trim()) to($('list-name').value); };
    },
    droplist: () => dialog('Remove list', `<p class="sub block">${esc(favList)} goes. Its titles stay in your favourites.</p><div class="actions"><button class="btn" data-act="close">Keep it</button><button class="btn lit" data-act="listgone">Remove</button></div>`),
    listgone: () => { Store.dropList(favList); shutDialog(); favourites(); },
    groups: () => block('Translation groups', open.editions.groups, () => { if (open) ACT.chapters(); }),
    blocked: () => block('Blocked groups', Store.blocked(), view),
    lock: () => phone('lock', !lockOn()),
    news() { if (Store.prefs().news) { flip('news'); watch(); } else if (root.KomikuAndroid) phone('askNews'); },
    about: () => { open.about = !open.about; draw(); },
    order: () => { open.newest = !open.newest; draw(); },
    more: () => { open.shown += 200; draw(); },
    chapters: () => { open.editions = null; const me = open; draw(); open.error = ''; chapters(me); },
    read() { const s = spot(open.t, open.list); if (s) read(s.k, s.place); else read(open.list.findIndex(readable), null); },
    offline,
    backup() { if (!root.KomikuAndroid) return; phone('saveBackup', Store.backup(), `Komiku ${new Date().toISOString().slice(0, 10)}.json`); },
    restore: () => phone('openBackup'),
    add: () => { fileNote = ''; if (root.KomikuAndroid) phone('addFiles'); else { fileNote = 'Files are added in the Android app.'; view(); } },
    remove: () => dialog('Remove file', `<p class="sub block">${esc(open.t.name)} goes from Komiku. The file you added it from stays where it is.</p><div class="actions"><button class="btn" data-act="close">Keep it</button><button class="btn lit" data-act="removed">Remove</button></div>`),
    removed: () => { const t = open.t; if (Store.isFavourite(t.id)) Store.toggleFavourite(t); Store.forget(t.id); Store.dropMarks(t.id); phone('removeFile', t.id.slice(3)); shutDialog(); shut(); },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act], [data-open], [data-resume], [data-pick], [data-row], [data-chapter], [data-link], [data-similar], [data-mark]');
    if (!b || e.target.closest('#reader')) return;
    const d = b.dataset;
    if (!b.classList.contains('round') && !b.classList.contains('dim')) Nova.feel('tap');
    if (d.act) ACT[d.act]();
    else if (d.open) show(d.open);
    else if (d.resume) resume(d.resume);
    else if (d.pick) PICK[d.pick]();
    else if (d.row != null) act && act(d.row);
    else if (d.chapter) { const p = Store.place(open.t.id), c = open.list[+d.chapter]; read(+d.chapter, p && p.chapter.key === c.key && !p.over ? p : null); }
    else if (d.mark) toMark(d.of || open.t.id, Store.marksOf(d.of || open.t.id)[+d.mark]);
    else if (d.similar) lookFor(open.similar[+d.similar].name);
    else if (d.link) phone('open', open.links[+d.link].url);
  });

  // ---------------------------------------------------------------- what the phone asks of the page
  root.Komiku = {
    arrived: Sources.arrived,
    /** Back: the dialog, the reader, the title's page, the catalog; then the app closes. */
    back() {
      if (!$('layer').hidden) { shutDialog(); return true; }
      if (Reader.close()) return true;
      if (open) { shut(); return true; }
      if ($('page-catalog').hidden) { document.querySelector('.tabbar [data-page="page-catalog"]').click(); return true; }
      return false;
    },
    /** A notification was tapped: to the favourites. */
    arrivedAt() { if (root.KomikuAndroid.goingTo() === 'favourites') { while (Komiku.back()); document.querySelector('.tabbar [data-page="page-favourites"]').click(); } },
    newsAllowed(ok) {
      if (!ok) return say('New chapter notifications', 'Android isn’t letting Komiku show notifications. Allow them in the phone’s settings, under Apps, Komiku, then try again.');
      Store.setPref('news', true); watch(); view();
    },
    lockChanged(on, why) {
      if (why === 'none') say('App lock', 'This phone has no screen lock. Set a PIN, pattern or fingerprint in its settings first.');
      if (why === 'gone') say('App lock', 'It’s off now, because this phone no longer has a screen lock.');
      view();
    },
    keeping: Keep.page,
    kept: Keep.done,
    backupSaved(ok) { say('Save a backup', ok ? 'Saved. Your own files, chapters kept offline and service keys aren’t in it.' : 'It couldn’t be saved there. Try another folder.'); },
    backupOpened(text) {
      const n = Store.restore(text);
      say('Open a backup', n == null ? 'This file isn’t a Komiku backup.' : `Added. It had ${many(n, 'favourite')}.`);
      refresh();
    },
    filesChanged(note) { fileNote = note || ''; view(); },
  };

  const say = (title, words) => dialog(title, `<p class="sub block">${esc(words)}</p><div class="actions"><button class="btn lit" data-act="close">Done</button></div>`);

  catalog();
  mark();
  news();
  Keep.start();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) news(); });
  const seen = { 'page-favourites': favourites, 'page-view': view };
  // before the kit shows the page (its own listener comes after), so it assembles what is there now
  document.querySelectorAll('.tabbar button').forEach((b) => b.addEventListener('click', () => { scrollTo(0, 0); (seen[b.dataset.page] || (() => {}))(); }));
  Nova.init(document.querySelector('.tabbar').parentElement);
  if (root.KomikuAndroid && root.KomikuAndroid.goingTo) Komiku.arrivedAt();
})(window);
