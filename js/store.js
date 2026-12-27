/*
 * What Komiku keeps, on this phone only: favourites, where you are in each title, the chapters you've read, those kept
 * to read offline, and how pages turn. Everything is one entry in localStorage.
 */
(function (root) {
  const KEY = 'komiku', RECENT = 400;
  const blank = () => ({ v: 1, favourites: {}, reading: {}, read: {}, turn: {}, kept: {}, queue: [], checked: 0, prefs: { turn: 'auto' } });
  let s = blank();
  try { const had = JSON.parse(root.localStorage.getItem(KEY)); if (had && had.v === 1) s = { ...s, ...had, prefs: { ...s.prefs, ...had.prefs } }; } catch (e) { /* a first start */ }
  const save = () => { try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* full or blocked: this visit still works */ } };
  // enough of a title to show it, and open it, without asking again
  const brief = ({ id, src, name, kind, origin, year, status, authors, genres, langs, thumb, cover, count, strip, about, ids, adult, elsewhere, official }) =>
    ({ id, src, name, kind, origin, year, status, authors, genres, langs, thumb, cover, count, strip, about: String(about || '').slice(0, 1200), ids, adult: !!adult, elsewhere, official });
  const latest = (o) => Object.values(o).sort((a, b) => b.at - a.at);
  const isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

  root.Store = {
    prefs: () => s.prefs,
    /** Adult titles show only while the +18 catalog is on. */
    shows: (t) => !t.adult || !!s.prefs.adult,
    setPref(k, v) { s.prefs[k] = v; save(); },
    isFavourite: (id) => !!s.favourites[id],
    favourites: () => latest(s.favourites),
    toggleFavourite(t) {
      if (s.favourites[t.id]) delete s.favourites[t.id]; else s.favourites[t.id] = { at: Date.now(), seen: Date.now(), fresh: 0, title: brief(t) };
      save();
      return !!s.favourites[t.id];
    },
    /** A title opened again brings its newest details to what is kept of it. */
    refresh(t) {
      for (const o of [s.favourites, s.reading, s.kept]) if (o[t.id]) o[t.id].title = brief(t);
      save();
    },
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
      s.reading[t.id] = { at: Date.now(), title: brief(t), chapter: { key: chapter.key, num: chapter.num, name: chapter.name }, page, pages, into: into || 0, over: !!over };
      for (const old of latest(s.reading).slice(RECENT)) if (!s.favourites[old.title.id]) delete s.reading[old.title.id];
      if (page >= pages - 1) { const r = s.read[t.id] || (s.read[t.id] = []); if (!r.includes(chapter.key)) r.push(chapter.key); }
      save();
    },
    forget(id) { delete s.reading[id]; save(); },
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
      return JSON.stringify({ komiku: 1, at: Date.now(), favourites: own(s.favourites), reading: own(s.reading), read: own(s.read), turn: own(s.turn), prefs: { turn: s.prefs.turn } });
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
      for (const [id, list] of Object.entries(b.read)) if (Array.isArray(list)) s.read[id] = [...new Set([...(s.read[id] || []), ...list.map(String)])];
      for (const [id, v] of Object.entries(b.turn)) if (!s.turn[id] && ['ltr', 'rtl', 'down'].includes(v)) s.turn[id] = v;
      save();
      return Object.keys(b.favourites).length;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
