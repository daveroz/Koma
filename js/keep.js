/*
 * Chapters on their way to the phone, one at a time, from their first copy that has all its pages. The line is kept too:
 * what is left when the app closes, or the connection goes, goes on the next time. Fetching and files are the phone's (Kept.java).
 */
(function (root) {
  const waiting = new Map(); // folder id -> what to do when the phone is done with it
  let busy = false, now = null, stopped = false; // now: { id, key, page, pages } of the chapter being fetched
  const can = () => !!(root.KomikuAndroid && root.KomikuAndroid.keep);
  /** A random UUID, as crypto.randomUUID makes them; WebViews before version 92 don't have it. */
  const uuid = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
  const isAt = (x, id, key) => x.title.id === id && x.chapter.key === key;
  const changed = (whole) => Keep.changed(whole);

  function add(t, chapters) {
    const q = Store.queue(), had = new Set(Store.keptOf(t.id).map((c) => c.key));
    const more = chapters.filter((c) => !had.has(c.key) && !q.some((x) => isAt(x, t.id, c.key)))
      .map((c) => ({ title: t, chapter: { key: c.key, num: c.num, name: c.name, copies: c.copies.filter((x) => !x.link && x.src !== 'off') } }));
    Store.setQueue([...q, ...more]);
    Keep.note = '';
    work();
  }
  /** Takes chapters off the phone, and out of the line. */
  function drop(id, keys) {
    for (const c of Store.keptOf(id)) if (keys.includes(c.key)) { root.KomikuAndroid.drop(c.copy.id); Store.dropKept(id, c.key); }
    Store.setQueue(Store.queue().filter((x) => !(x.title.id === id && keys.includes(x.chapter.key))));
    if (now && now.title === id && keys.includes(now.key)) root.KomikuAndroid.drop(now.id);
  }
  const fetchAll = (id, urls, cover) => new Promise((done) => { waiting.set(id, done); root.KomikuAndroid.keep(id, JSON.stringify(urls), cover); });

  async function work() {
    if (busy || !can()) return;
    busy = true;
    stopped = false;
    while (Store.queue().length && !stopped) {
      const { title, chapter } = Store.queue()[0], line = () => Store.queue().some((x) => isAt(x, title.id, chapter.key));
      let why = '';
      for (const copy of chapter.copies) {
        try {
          const urls = await Sources.pages(copy);
          if (!line()) break;
          now = { title: title.id, key: chapter.key, id: uuid(), page: 0, pages: urls.length };
          changed(false);
          const { id } = now, bytes = await fetchAll(id, urls, title.thumb || '');
          now = null;
          if (bytes > 0 && line()) {
            Store.setKept(title, { key: chapter.key, num: chapter.num, name: chapter.name, bytes,
              copy: { src: 'off', from: copy.src, id, count: urls.length, lang: copy.lang, group: copy.group, at: copy.at, link: '' } });
            why = '';
            break;
          }
          if (bytes > 0) root.KomikuAndroid.drop(id); // taken out just as it arrived
          if (!line()) break;
          why = 'pages';
        } catch (e) { why = e.status === 0 ? 'offline' : 'pages'; if (why === 'offline') break; }
      }
      if (why === 'offline' || (why && navigator.onLine === false)) { stopped = true; Keep.note = I18n.T('Waiting for a connection.'); break; }
      if (why) Keep.note = I18n.T('{x} of {title} couldn’t be kept. Try it again later.', { x: Reader.label(chapter), title: title.name });
      Store.setQueue(Store.queue().filter((x) => !isAt(x, title.id, chapter.key)));
      changed(true);
    }
    busy = false;
    changed(true);
  }
  function start() {
    if (!can()) return;
    root.KomikuAndroid.keepOnly(JSON.stringify(Store.kept().flatMap((k) => Object.values(k.chapters).map((c) => c.copy.id))));
    work();
  }
  function go() { if (!busy && Store.queue().length) { Keep.note = ''; work(); } }
  root.addEventListener('online', go);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });

  const Keep = {
    can, add, drop, start, note: '', changed: () => {}, now: () => now,
    left: (id) => Store.queue().filter((x) => !id || x.title.id === id).length,
    // from the phone
    page(id, n) { if (now && now.id === id) { now.page = n; changed(false); } },
    done(id, bytes) { const f = waiting.get(id); waiting.delete(id); if (f) f(bytes); },
  };
  root.Keep = Keep;
})(window);
