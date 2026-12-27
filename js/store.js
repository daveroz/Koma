/*
 * What Komiroll keeps, on this phone only: favourites, where you are in each title, the chapters you've read, those kept
 * to read offline, and how pages turn. Everything is one entry in localStorage.
 */
(function (root) {
  const KEY = 'komiku', RECENT = 400;
  const blank = () => ({ v: 1, favourites: {}, reading: {}, read: {}, turn: {}, kept: {}, marks: {}, lists: ['Reading', 'To read', 'Finished'], queue: [], checked: 0, prefs: { turn: 'auto' } });
  let s = blank();
  try { const had = JSON.parse(root.localStorage.getItem(KEY)); if (had && had.v === 1) s = { ...s, ...had, prefs: { ...s.prefs, ...had.prefs } }; } catch (e) { /* a first start */ }
  let told = null; // who wants to know that something changed
  const save = () => { try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* full or blocked: this visit still works */ } if (told) told(); };
  // enough of a title to show it, and open it, without asking again
  const brief = ({ id, src, name, kind, origin, year, status, authors, genres, langs, thumb, cover, count, strip, about, ids, adult, elsewhere }) =>
    ({ id, src, name, kind, origin, year, status, authors, genres, langs, thumb, cover, count, strip, about: String(about || '').slice(0, 1200), ids, adult: !!adult, elsewhere });
  const latest = (o) => Object.values(o).sort((a, b) => b.at - a.at);
  const isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

  root.Store = {
    prefs: () => s.prefs,
    onSave(f) { told = f; },
    /** Adult titles show only while the +18 catalog is on. */
    shows: (t) => !t.adult || !!s.prefs.adult,
    setPref(k, v) { s.prefs[k] = v; save(); },
    /** The tags you search with, counted, so the usual ones can be offered first. */
    pickedTags(ids) { s.tags = { ...s.tags }; for (const id of ids) s.tags[id] = (s.tags[id] || 0) + 1; if (ids.length) save(); },
    oftenTags: () => Object.entries(s.tags || {}).sort((a, b) => b[1] - a[1]).map(([id]) => id),
    isFavourite: (id) => !!s.favourites[id],
    favourites: () => latest(s.favourites),
    toggleFavourite(t) {
      if (s.favourites[t.id]) delete s.favourites[t.id]; else s.favourites[t.id] = { at: Date.now(), seen: Date.now(), fresh: 0, title: brief(t) };
      save();
      return !!s.favourites[t.id];
    },
    /** A title opened again brings its newest details to what is kept of it. */
    refresh(t) {
      for (const o of [s.favourites, s.reading, s.kept, s.marks]) if (o[t.id]) o[t.id].title = brief(t);
      save();
    },
    // your lists: a favourite is in one, or in none
    lists: () => s.lists,
    listOf: (id) => (s.favourites[id] || {}).list || '',
    setList(id, name) {
      const n = String(name).trim().slice(0, 40), had = s.lists.find((x) => x.toLowerCase() === n.toLowerCase());
      if (!s.favourites[id]) return;
      if (n && !had) s.lists.push(n);
      if (n) s.favourites[id].list = had || n; else delete s.favourites[id].list;
      save();
    },
    /** A new, empty list; nothing when there is one by that name. */
    addList(name) {
      const n = String(name).trim().slice(0, 40);
      if (n && !s.lists.some((x) => x.toLowerCase() === n.toLowerCase())) { s.lists.push(n); save(); }
    },
    /** A list goes; its titles stay among your favourites. */
    dropList(name) { s.lists = s.lists.filter((x) => x !== name); for (const f of Object.values(s.favourites)) if (f.list === name) delete f.list; save(); },

    // bookmarks: pages you marked, { title, at, pages: [{ key, num, name, page, at }] } for each title
    marks: () => latest(s.marks),
    marksOf: (id) => (s.marks[id] || { pages: [] }).pages,
    isMarked: (id, key, page) => (s.marks[id] || { pages: [] }).pages.some((m) => m.key === key && m.page === page),
    toggleMark(t, c, page) {
      const m = s.marks[t.id] || (s.marks[t.id] = { pages: [] }), k = m.pages.findIndex((x) => x.key === c.key && x.page === page);
      if (k >= 0) m.pages.splice(k, 1); else m.pages.push({ key: c.key, num: c.num, name: c.name, page, at: Date.now() });
      m.pages.sort((a, b) => (parseFloat(a.num) || 0) - (parseFloat(b.num) || 0) || a.page - b.page);
      m.at = Date.now(); m.title = brief(t);
      if (!m.pages.length) delete s.marks[t.id];
      save();
      return k < 0;
    },
    dropMarks(id) { delete s.marks[id]; save(); },

    /** Groups whose chapters you don't want: [{ id, name }]. */
    blocked: () => s.prefs.blocked || [],
    toggleBlocked(g) { const had = this.blocked(); s.prefs.blocked = had.some((x) => x.id === g.id) ? had.filter((x) => x.id !== g.id) : [...had, { id: g.id, name: g.name }]; save(); },

    /** How many chapters came out since you last opened a favourite; opening it makes them seen. */
    fresh: (id) => (s.favourites[id] || {}).fresh || 0,
    setFresh(id, n) { if (s.favourites[id]) { s.favourites[id].fresh = n; save(); } },
    see(id) { const f = s.favourites[id]; if (f) { f.seen = Date.now(); f.fresh = 0; save(); } },
    checked: () => s.checked,
    setChecked() { s.checked = Date.now(); save(); },

    place: (id) => s.reading[id] || null,
    reading: () => latest(s.reading),
    /** `into`: how far down the page, 0 to 1, when pages run top to bottom. `over`: its end was reached. */
    setPlace(t, chapter, page, pages, into, over) {
      if (s.prefs.unseen) return; // private reading
      const had = s.reading[t.id], tally = had && had.tally && { ...had.tally, k: had.chapter.key === chapter.key ? had.tally.k : -1 };
      s.reading[t.id] = { at: Date.now(), title: brief(t), chapter: { key: chapter.key, num: chapter.num, name: chapter.name }, page, pages, into: into || 0, over: !!over, ...(tally ? { tally } : {}) };
      for (const old of latest(s.reading).slice(RECENT)) if (!s.favourites[old.title.id]) delete s.reading[old.title.id];
      if (page >= pages - 1) { const r = s.read[t.id] || (s.read[t.id] = []); if (!r.includes(chapter.key)) r.push(chapter.key); }
      save();
    },
    /** How far the chapter you are at is through the title's own: { k, all, last }, for where its list isn't at hand. */
    setTally(id, list) {
      const p = s.reading[id], k = p ? list.findIndex((c) => c.key === p.chapter.key) : -1;
      if (k < 0) return;
      const tally = { k, all: list.length, last: String(list[list.length - 1].num || '') };
      if (JSON.stringify(tally) !== JSON.stringify(p.tally)) { p.tally = tally; save(); }
    },
    forget(id) { delete s.reading[id]; save(); },
    /** Where you are in a title and what you read of it; bookmarks, shelves and what is kept stay. */
    hasHistory: (id) => !!s.reading[id] || !!(s.read[id] || []).length,
    clearHistory(id) { delete s.reading[id]; delete s.read[id]; save(); },
    hasRead: (id, key) => (s.read[id] || []).includes(key),

    // chapters kept on the phone: { title, at, chapters: { key: { key, num, name, copy, bytes } } }, and those on their way
    kept: () => latest(s.kept),
    keptOf: (id) => Object.values((s.kept[id] || { chapters: {} }).chapters),
    setKept(t, c) { const k = s.kept[t.id] || (s.kept[t.id] = { chapters: {} }); k.at = Date.now(); k.title = brief(t); k.chapters[c.key] = c; save(); },
    dropKept(id, key) { const k = s.kept[id]; if (!k) return; delete k.chapters[key]; if (!Object.keys(k.chapters).length) delete s.kept[id]; save(); },
    queue: () => s.queue,
    setQueue(q) { s.queue = q.map((x) => ({ ...x, title: brief(x.title) })); save(); },

    /** How a title's pages turn: as you last set it for the title, else as you set it for all, else by its kind. */
    turn(t) {
      if (s.turn[t.id]) return s.turn[t.id];
      if (s.prefs.turn !== 'auto') return s.prefs.turn;
      return t.strip || t.kind === 'Manhwa' || t.kind === 'Manhua' ? 'down' : t.kind === 'Manga' ? 'rtl' : 'ltr';
    },
    setTurn(id, turn) { s.turn[id] = turn; save(); },

    /** Favourites, places, what's read and how pages turn. Your own files, chapters kept and keys stay out of it. */
    backup() {
      const own = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => !id.startsWith('my:')));
      return JSON.stringify({ komiku: 1, at: Date.now(), fresh: !Object.keys(s.favourites).length && !Object.keys(s.reading).length && !Object.keys(s.marks).length, favourites: own(s.favourites), reading: own(s.reading), read: own(s.read), turn: own(s.turn), marks: own(s.marks), lists: s.lists, blocked: s.prefs.blocked || [], prefs: { turn: s.prefs.turn } });
    },
    /** Adds a backup to what is here; where both know a title, the later one stays. Null when it isn't a backup. */
    restore(text) {
      let b;
      try { b = JSON.parse(text); } catch (e) { return null; }
      if (!isMap(b) || b.komiku !== 1 || ![b.favourites, b.reading, b.read, b.turn].every(isMap)) return null;
      const good = ([id, x]) => isMap(x) && x.at > 0 && isMap(x.title) && x.title.id === id && typeof x.title.name === 'string' && ['authors', 'genres', 'langs'].every((k) => Array.isArray(x.title[k]));
      for (const k of ['favourites', 'reading']) for (const [id, x] of Object.entries(b[k]).filter(good)) {
        if (k === 'reading' && !isMap(x.chapter)) continue;
        if (!s[k][id] || s[k][id].at < x.at) s[k][id] = x;
      }
      const line = (x) => typeof x === 'string' && x.length > 0 && x.length <= 40;
      for (const x of Array.isArray(b.lists) ? b.lists.filter(line) : []) if (!s.lists.includes(x)) s.lists.push(x);
      for (const f of Object.values(s.favourites)) if (f.list && !s.lists.includes(f.list)) delete f.list;
      for (const g of Array.isArray(b.blocked) ? b.blocked : []) if (isMap(g) && typeof g.id === 'string' && typeof g.name === 'string' && !this.blocked().some((x) => x.id === g.id)) this.toggleBlocked(g);
      for (const [id, x] of Object.entries(isMap(b.marks) ? b.marks : {}).filter(good)) {
        const pages = (Array.isArray(x.pages) ? x.pages : []).filter((m) => isMap(m) && typeof m.key === 'string' && Number.isInteger(m.page) && m.page >= 0 && !this.isMarked(id, m.key, m.page));
        if (pages.length) s.marks[id] = { at: x.at, title: x.title, pages: [...this.marksOf(id), ...pages] };
      }
      for (const [id, list] of Object.entries(b.read)) if (Array.isArray(list)) s.read[id] = [...new Set([...(s.read[id] || []), ...list.map(String)])];
      for (const [id, v] of Object.entries(b.turn)) if (!s.turn[id] && ['ltr', 'rtl', 'down'].includes(v)) s.turn[id] = v;
      save();
      return Object.keys(b.favourites).length;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
