/*
 * What Komiku keeps, on this phone only: favourites, where you are in each title, the chapters you've read, and how
 * pages turn. Everything is one entry in localStorage.
 */
(function (root) {
  const KEY = 'komiku', RECENT = 60;
  const blank = () => ({ v: 1, favourites: {}, reading: {}, read: {}, turn: {}, prefs: { turn: 'auto' } });
  let s = blank();
  try { const kept = JSON.parse(root.localStorage.getItem(KEY)); if (kept && kept.v === 1) s = { ...s, ...kept, prefs: { ...s.prefs, ...kept.prefs } }; } catch (e) { /* a first start */ }
  const save = () => { try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* full or blocked: this visit still works */ } };
  // enough of a title to show it, and open it, without asking again
  const brief = ({ id, src, name, kind, origin, year, status, authors, genres, langs, thumb, cover, count, strip, about, ids }) =>
    ({ id, src, name, kind, origin, year, status, authors, genres, langs, thumb, cover, count, strip, about, ids });
  const latest = (o) => Object.values(o).sort((a, b) => b.at - a.at);

  root.Store = {
    prefs: () => s.prefs,
    setPref(k, v) { s.prefs[k] = v; save(); },
    isFavourite: (id) => !!s.favourites[id],
    favourites: () => latest(s.favourites),
    toggleFavourite(t) {
      if (s.favourites[t.id]) delete s.favourites[t.id]; else s.favourites[t.id] = { at: Date.now(), title: brief(t) };
      save();
      return !!s.favourites[t.id];
    },
    /** A title opened again brings its newest details to what is kept of it. */
    refresh(t) {
      if (s.favourites[t.id]) s.favourites[t.id].title = brief(t);
      if (s.reading[t.id]) s.reading[t.id].title = brief(t);
      save();
    },
    place: (id) => s.reading[id] || null,
    reading: () => latest(s.reading),
    setPlace(t, chapter, page, pages) {
      s.reading[t.id] = { at: Date.now(), title: brief(t), chapter: { key: chapter.key, num: chapter.num, name: chapter.name }, page, pages };
      for (const old of latest(s.reading).slice(RECENT)) if (!s.favourites[old.title.id]) delete s.reading[old.title.id];
      if (page >= pages - 1) { const r = s.read[t.id] || (s.read[t.id] = []); if (!r.includes(chapter.key)) r.push(chapter.key); }
      save();
    },
    forget(id) { delete s.reading[id]; save(); },
    hasRead: (id, key) => (s.read[id] || []).includes(key),
    /** How a title's pages turn: as you last set it for the title, else as you set it for all, else by its kind. */
    turn(t) {
      if (s.turn[t.id]) return s.turn[t.id];
      if (s.prefs.turn !== 'auto') return s.prefs.turn;
      return t.strip || t.kind === 'Manhwa' || t.kind === 'Manhua' ? 'down' : t.kind === 'Manga' ? 'rtl' : 'ltr';
    },
    setTurn(id, turn) { s.turn[id] = turn; save(); },
  };
})(window);
