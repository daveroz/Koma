/*
 * Every service KOMA asks, behind one door. Spanish and English only.
 *
 *   To read      MangaDex (manga, manhwa, manhua), the Internet Archive (American comics marked public domain),
 *                Pepper&Carrot (Creative Commons) and your own files on the phone
 *   To know      AniList, then Jikan, then Kitsu (score, how many chapters there are): each
 *                answers when the one before it can't. Comic Vine, then Metron, tell about the Archive's comics; neither is
 *                ever listed or read from
 *
 * Sources.search(query, page) -> { items: [title], total, more }
 * Sources.title(id)           -> title
 * Sources.editions(title)     -> [edition], the one with the most chapters first
 * Sources.merge(editions, i)  -> [chapter]: edition i, its gaps filled from the others. A chapter has `copies`, best
 *                                first; when one won't load the reader goes on to the next
 * Sources.pages(copy)         -> [image url]
 * Sources.info(title)         -> { score, chapters, from } or null; for an American comic also { about, issues, publisher, cover }
 *
 * query: { adult, text, genres: [id], without: [id], any, demo, author: { id, name }, origin, lang, year, status, sort }
 *   genres: the tags it must have, all of them or, with `any`, at least one; without: those it must not have
 */
(function (root) {
  const I18n = root.I18n || require('./i18n.js'), { T } = I18n;
  const MD = 'https://api.mangadex.org', COVERS = 'https://uploads.mangadex.org/covers', IA = 'https://archive.org',
    ANILIST = 'https://graphql.anilist.co', JIKAN = 'https://api.jikan.moe/v4', KITSU = 'https://kitsu.io/api/edge', MU = 'https://api.mangaupdates.com/v1', MB = 'https://api.mangabaka.org/v1',
    PEPPER = 'https://www.peppercarrot.com', VINE = 'https://comicvine.gamespot.com/api', METRON = 'https://metron.cloud/api';
  const PAGE = 24, FEED = 500, MD_LAST = 10000; // MangaDex lists no further than its first 10,000 results

  // MangaDex knows a title's original language, not its country: each country here stands for its language
  const ORIGINS = [
    { id: 'ja', name: 'Japan', kind: 'Manga', codes: ['ja'] },
    { id: 'ko', name: 'South Korea', kind: 'Manhwa', codes: ['ko'] },
    { id: 'zh', name: 'China, Hong Kong and Taiwan', kind: 'Manhua', codes: ['zh', 'zh-hk'] },
    { id: 'us', name: 'United States', kind: 'Comic', codes: [] },
    { id: 'en', name: 'Other, in English', kind: 'Comic', codes: ['en'] },
    { id: 'es', name: 'Spain and Latin America', kind: 'Comic', codes: ['es', 'es-la'] },
    { id: 'fr', name: 'France', kind: 'Comic', codes: ['fr'] },
    { id: 'pt', name: 'Brazil and Portugal', kind: 'Comic', codes: ['pt-br', 'pt'] },
    { id: 'id', name: 'Indonesia', kind: 'Comic', codes: ['id'] },
    { id: 'th', name: 'Thailand', kind: 'Comic', codes: ['th'] },
    { id: 'vi', name: 'Vietnam', kind: 'Comic', codes: ['vi'] },
  ];
  // the only two languages KOMA reads; Spanish wins a tie
  const LANGS = [
    { id: 'es', name: 'Spanish', codes: ['es-la', 'es'], ia: ['spa', 'Spanish'] },
    { id: 'en', name: 'English', codes: ['en'], ia: ['eng', 'English'] },
  ];
  const CODES = LANGS.flatMap((l) => l.codes);
  const langOf = (code) => (LANGS.find((l) => l.codes.includes(code)) || LANGS[1]).id;
  const STATUSES = [
    { id: 'ongoing', name: 'In progress' },
    { id: 'completed', name: 'Finished' },
    { id: 'hiatus', name: 'On hiatus' },
    { id: 'cancelled', name: 'Cancelled' },
  ];
  /** Who a manga's magazine is for, as MangaDex puts it. */
  const DEMOS = [{ id: 'shounen', name: 'Shounen (boys)' }, { id: 'shoujo', name: 'Shoujo (girls)' }, { id: 'seinen', name: 'Seinen (men)' }, { id: 'josei', name: 'Josei (women)' }];
  const IA_GENRES = ['Adventure', 'Crime', 'Detective', 'Funny animals', 'Horror', 'Humor', 'Jungle', 'Mystery', 'Romance',
    'Science fiction', 'Superhero', 'Teen', 'War', 'Western'].map((n) => ({ id: n.toLowerCase(), name: n }));

  const byId = (list, id) => list.find((x) => x.id === id);
  const named = (list, id) => (byId(list, id) || {}).name || '';
  const isArchive = (q) => q.origin === 'us';

  // ---------------------------------------------------------------- asking
  /*
   * In the app, answers come through the phone (KomikuAndroid.ask), as not every service lets a page of another origin
   * read it; in a browser (the tests), through fetch. Requests to MangaDex leave at most four a second: its limit is five.
   */
  let next = 0, serial = 0;
  const waiting = new Map();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function arrived(id, status, body) {
    const done = waiting.get(id);
    waiting.delete(id);
    if (done) done({ status, body });
  }
  function raw(url, o) {
    const bridge = root.KomikuAndroid;
    if (bridge && bridge.ask) return new Promise((done) => { const id = String(++serial); waiting.set(id, done); bridge.ask(id, url, o.post || '', o.auth || ''); });
    const init = o.post ? { method: 'POST', body: o.post, headers: { 'Content-Type': 'application/json' } } : {};
    if (o.auth) init.headers = { ...init.headers, Authorization: o.auth };
    return fetch(url, init).then(async (r) => ({ status: r.status, body: await r.text() }), () => ({ status: 0, body: '' }));
  }
  async function ask(url, o = {}, again = false) {
    if (url.startsWith(MD)) {
      const now = Date.now(), at = Math.max(now, next);
      next = at + 250;
      if (at > now) await wait(at - now);
    }
    const { status, body } = await raw(url, o);
    if (status === 429 && !again) { await wait(2000); return ask(url, o, true); }
    if (status < 200 || status > 299) {
      const e = new Error(status === 0 ? T('No connection. Check the network and try again.')
        : status === 404 ? T('This title or chapter is no longer there.')
          : status === 429 ? T('Too many requests. Wait a minute and try again.')
            : T('The service answered with an error ({n}). Try again later.', { n: status }));
      e.status = status;
      throw e;
    }
    try { return JSON.parse(body); } catch (x) { throw new Error(T('The service sent something KOMA can’t read. Try again later.')); }
  }
  /** A query string; a list gives its name once a value. */
  function qs(pairs) {
    return pairs.flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : v == null || v === '' ? [] : [[k, v]]))
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  }

  // ---------------------------------------------------------------- MangaDex
  const RATINGS = ['safe', 'suggestive'], ADULT = ['erotica', 'pornographic']; // the +18 catalog is asked for on its own
  // never listed: Loli and Shota anywhere, nor adult titles set in a school, unless AniList says it is a college (grown)
  const BARRED = ['2d1f5d56-a1e5-4d0d-a961-2193588b08ec', 'ddefd648-5140-4e5f-ba18-4eca4071d19b'], SCHOOL = 'caaa44eb-cd40-4177-b930-79d3ef2afe87';
  const ratings = (q) => ({ only: ADULT, all: [...RATINGS, ...ADULT] }[q.adult] || RATINGS);
  /** `any`: also the titles with nothing in Spanish or English. */
  function mdSearchUrl(q, page, limit = PAGE, any = false) {
    const origin = byId(ORIGINS, q.origin), lang = byId(LANGS, q.lang), text = (q.text || '').trim();
    const order = text && !q.sort ? ['order[relevance]', 'desc']
      : { updated: ['order[latestUploadedChapter]', 'desc'], newest: ['order[year]', 'desc'], rating: ['order[rating]', 'desc'], added: ['order[createdAt]', 'desc'], name: ['order[title]', 'asc'] }[q.sort] || ['order[followedCount]', 'desc'];
    return `${MD}/manga?` + qs([
      ['limit', limit], ['offset', page * limit], ['includes[]', ['cover_art', 'author', 'artist']], ['contentRating[]', ratings(q)],
      ['excludedTags[]', [...BARRED, ...(q.without || [])]], ['excludedTagsMode', 'OR'],
      ['hasAvailableChapters', any ? null : 'true'], ['title', text],
      ['includedTags[]', q.genres || []], ['includedTagsMode', (q.genres || []).length ? (q.any ? 'OR' : 'AND') : null], ['publicationDemographic[]', q.demo ? [q.demo] : []],
      ['authorOrArtist', q.author && q.author.id], ['originalLanguage[]', origin ? origin.codes : []],
      ['availableTranslatedLanguage[]', any ? [] : lang ? lang.codes : CODES], ['year', q.year], ['status[]', q.status ? [q.status] : []], order,
    ]);
  }
  const words = (o, ...langs) => { for (const l of langs) if (o && o[l]) return o[l]; return o ? Object.values(o)[0] || '' : ''; };
  const plain = (s) => String(s || '').split(/\n-{3,}/)[0].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_]{2,}|<[^>]+>/g, '').trim();
  /** Its English name, else its Spanish one, else as it is written in Latin letters. */
  function mdName(a) {
    const all = [a.title, ...(a.altTitles || [])];
    for (const l of ['en', 'es-la', 'es', 'ja-ro', 'ko-ro', 'zh-ro']) { const t = all.find((x) => x && x[l]); if (t) return t[l]; }
    return words(a.title);
  }
  const tongue = (code) => { try { return new Intl.DisplayNames([I18n.locale], { type: 'language' }).of(code); } catch (e) { return code; } };
  /** What to say of a title with nothing in Spanish or English; '' when it has something. */
  function mdElsewhere(a) {
    const has = [...new Set((a.availableTranslatedLanguages || []).filter(Boolean))];
    return has.some((l) => CODES.includes(l)) ? '' : !has.length ? T('Not available here') : has.length > 2 ? T('Only in {n} other languages', { n: has.length }) : T('Only in {x}', { x: has.map(tongue).join(T(' and ')) });
  }
  const mdNames = (a) => [...new Set([a.title, ...(a.altTitles || [])].flatMap((x) => Object.values(x || {})))];
  /** What it is about, in the app's language when MangaDex has it so. `told`
   * is always the English one where there is one, so that titles are measured against each other in the same words. */
  function mdAbout(o) {
    const has = (...langs) => langs.find((l) => o && o[l]), l = I18n.lang === 'es' ? has('es-la', 'es', 'en') : has('en', 'es-la', 'es');
    return { about: plain(l ? o[l] : words(o)), told: plain(words(o, 'en', 'es-la', 'es')) };
  }
  function mdTitle(m) {
    const a = m.attributes, rel = m.relationships || [];
    const cover = rel.find((r) => r.type === 'cover_art' && r.attributes);
    const origin = ORIGINS.find((o) => o.codes.includes(a.originalLanguage));
    const people = rel.filter((r) => (r.type === 'author' || r.type === 'artist') && r.attributes);
    const file = cover && `${COVERS}/${m.id}/${cover.attributes.fileName}`;
    return {
      id: 'md:' + m.id, src: 'md', name: mdName(a), names: mdNames(a), elsewhere: mdElsewhere(a), last: a.latestUploadedChapter || '',
      ...mdAbout(a.description),
      authors: people.filter((p, i) => people.findIndex((x) => x.id === p.id) === i).map((p) => ({ id: p.id, name: p.attributes.name })),
      origin: origin ? origin.name : '', kind: origin ? origin.kind : 'Comic', year: a.year || null, status: a.status || '',
      genres: (a.tags || []).map((t) => words(t.attributes.name, 'en')), demo: a.publicationDemographic || '',
      langs: LANGS.filter((l) => l.codes.some((c) => (a.availableTranslatedLanguages || []).includes(c))).map((l) => l.id),
      ids: { al: (a.links || {}).al, mal: (a.links || {}).mal, kt: (a.links || {}).kt },
      thumb: file ? file + '.256.jpg' : '', cover: file ? file + '.512.jpg' : '',
      adult: ADULT.includes(a.contentRating), school: (a.tags || []).some((t) => t.id === SCHOOL),
      strip: (a.tags || []).some((t) => words(t.attributes.name, 'en') === 'Long Strip'),
    };
  }
  function mdCopy(c) {
    const a = c.attributes, groups = (c.relationships || []).filter((r) => r.type === 'scanlation_group' && r.attributes).map((r) => ({ id: r.id, name: r.attributes.name })), group = groups.map((g) => g.name);
    return { src: 'md', id: c.id, num: a.chapter, name: a.title || '', lang: langOf(a.translatedLanguage), at: a.publishAt,
      group: group.join(', ') || T('No group'), groups, link: a.externalUrl || '' };
  }
  async function mdCopies(id) {
    const out = [];
    for (let offset = 0; offset < MD_LAST; offset += FEED) {
      const r = await ask(`${MD}/manga/${id}/feed?` + qs([['limit', FEED], ['offset', offset], ['translatedLanguage[]', CODES], ['contentRating[]', [...RATINGS, ...ADULT]], ['includeExternalUrl', '0'],
        ['includes[]', ['scanlation_group']], ['order[chapter]', 'asc']]));
      out.push(...r.data.map(mdCopy));
      if (offset + FEED >= r.total || !r.data.length) break;
    }
    return out;
  }

  /*
   * Whether a title has a chapter that reads here: MangaDex counts those that only open on a publisher's site too. The
   * newest chapters of a whole page of titles are asked for at once, which settles most; the rest are asked one by one.
   * Answers are kept a week.
   */
  const HERE = 'komiku-here', WEEK = 6048e5;
  let settled = {};
  try { settled = JSON.parse(root.localStorage.getItem(HERE)) || {}; } catch (e) { /* none yet */ }
  const answer = (id) => { const a = settled[id]; return a && Date.now() - a[1] < WEEK ? !!a[0] : null; };
  function settle(id, yes) {
    settled[id] = [yes ? 1 : 0, Date.now()];
    const all = Object.entries(settled);
    if (all.length > 3000) settled = Object.fromEntries(all.sort((a, b) => b[1][1] - a[1][1]).slice(0, 2000));
    try { root.localStorage.setItem(HERE, JSON.stringify(settled)); } catch (e) { /* this visit still knows */ }
    return yes;
  }
  /** Titles by what is known of them so far: true, false, or null when `here` has to be asked. */
  async function sure(titles) {
    const open = titles.filter((t) => t.src === 'md' && !t.elsewhere && answer(t.id) === null), ids = open.map((t) => t.last).filter(Boolean);
    if (ids.length) {
      try {
        const newest = new Map((await ask(`${MD}/chapter?` + qs([['limit', 100], ['ids[]', ids.slice(0, 100)], ['contentRating[]', [...RATINGS, ...ADULT]]]))).data.map((c) => [c.id, c.attributes]));
        for (const t of open) { const c = newest.get(t.last); if (c && !c.externalUrl && CODES.includes(c.translatedLanguage)) settle(t.id, true); }
      } catch (e) { /* asked one by one, then */ }
    }
    return titles.map((t) => (t.src !== 'md' ? true : t.elsewhere ? false : answer(t.id)));
  }
  async function here(t) {
    const known = t.src !== 'md' || answer(t.id);
    if (known !== null) return known;
    try {
      return settle(t.id, (await ask(`${MD}/manga/${t.id.slice(3)}/feed?` + qs([['limit', 1], ['translatedLanguage[]', CODES], ['contentRating[]', [...RATINGS, ...ADULT]], ['includeExternalUrl', '0']]))).total > 0);
    } catch (e) { return true; } // unanswered: its page will tell
  }

  const blocked = () => new Set((keys().blocked || []).map((g) => g.id));
  /** Copies without those of the groups you blocked, and every group there is with how many it made: { copies, groups }. */
  function unblocked(copies) {
    const no = blocked(), by = new Map();
    for (const c of copies) for (const g of c.groups || []) if (g.id) { const x = by.get(g.id) || by.set(g.id, { ...g, n: 0 }).get(g.id); x.n++; }
    return { copies: copies.filter((c) => !(c.groups || []).some((g) => no.has(g.id))), groups: [...by.values()].sort((a, b) => b.n - a.n) };
  }

  // ---------------------------------------------------------------- editions: who has the most, and who can stand in
  const keyOf = (c) => (c.num != null && c.num !== '' ? String(parseFloat(c.num)) : 'x:' + (c.name || '').toLowerCase());
  const inOrder = (a, b) => (parseFloat(a.num) || 0) - (parseFloat(b.num) || 0);
  /** Chapters by language, the language with the most first. Chapters that only link to another site don't count: what
   *  can't be read here isn't shown. Of several copies, the one from whoever made the most of the edition comes first. */
  function toEditions(all) {
    const copies = all.filter((c) => !c.link);
    return LANGS.map((l) => {
      const own = copies.filter((c) => c.lang === l.id), made = new Map(), by = new Map();
      for (const c of own) made.set(c.group, (made.get(c.group) || 0) + 1);
      for (const c of own) { const k = keyOf(c); if (by.has(k)) by.get(k).push(c); else by.set(k, [c]); }
      const chapters = [...by].map(([key, list]) => {
        list.sort((a, b) => made.get(b.group) - made.get(a.group));
        return { key, num: list[0].num, name: (list.find((c) => c.name) || {}).name || '', copies: list };
      }).sort(inOrder);
      return { id: l.id, name: l.name, chapters };
    }).filter((e) => e.chapters.length).sort((a, b) => b.chapters.length - a.chapters.length);
  }
  function merge(editions, i) {
    const by = new Map();
    for (const e of [editions[i], ...editions.filter((x, k) => k !== i)].filter(Boolean)) {
      for (const c of e.chapters) {
        const had = by.get(c.key);
        if (had) had.copies = [...had.copies, ...c.copies]; else by.set(c.key, { ...c, copies: [...c.copies] });
      }
    }
    return [...by.values()].sort(inOrder);
  }

  /** The whole numbers no chapter of the list has, as they are said: ['2', '5 to 7']. */
  function missing(list) {
    const has = [...new Set(list.map((c) => Math.floor(parseFloat(c.num))).filter((n) => n >= 0))].sort((a, b) => a - b), out = [];
    let last = 0;
    for (const n of has) { if (n - last > 1) out.push(n - last === 2 ? String(n - 1) : `${last + 1} to ${n - 1}`); last = n; }
    return out;
  }

  /** The chapters with those kept on the phone: their copy goes first, and those no service answered with are added. */
  function withKept(list, kept) {
    const out = list.map((c) => { const k = kept.find((x) => x.key === c.key); return k ? { ...c, copies: [k.copy, ...c.copies] } : c; });
    const extra = kept.filter((k) => !list.some((c) => c.key === k.key)).map((k) => ({ key: k.key, num: k.num, name: k.name, copies: [k.copy] }))
      .sort((a, b) => inOrder(a, b) || String(a.name).localeCompare(b.name, 'en', { numeric: true }));
    return extra.length ? [...out, ...extra].sort(inOrder) : out;
  }
  /** The chapters of a title that came out since `at`, to read here, in either language: [key]. */
  async function since(t, at) {
    if (t.src !== 'md') return [];
    const r = await ask(`${MD}/manga/${t.id.slice(3)}/feed?` + qs([['limit', 100], ['translatedLanguage[]', CODES], ['contentRating[]', [...RATINGS, ...ADULT]],
      ['publishAtSince', new Date(at).toISOString().slice(0, 19)], ['includeExternalUrl', '0'], ['excludedGroups[]', [...blocked()]], ['order[publishAt]', 'desc']]));
    return [...new Set(r.data.map(mdCopy).filter((c) => !c.link).map(keyOf))];
  }

  // ---------------------------------------------------------------- Internet Archive
  const several = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const phrase = (s) => `"${String(s).replace(/["\\]/g, ' ').trim()}"`;
  /*
   * American comics that are free to share. The uploader's public-domain mark alone isn't enough (it is on Fables and
   * Spider-Man too), so an issue also has to be dated 1963 or earlier, when a copyright lapsed unless it was renewed, and
   * not be from a publisher or of a character known to have renewed theirs. That is a careful guess, not a legal finding.
   */
  const FREE = 'licenseurl:*publicdomain* AND year:[1890 TO 1963]';
  const RENEWED = ['marvel', 'timely', 'atlas', 'dc comics', 'national comics', 'detective comics', 'action comics', 'strange adventures', 'superman', 'batman',
    'wonder woman', 'captain america', 'spider man', 'ec comics', 'tales from the crypt', 'crime illustrated', 'mad magazine', 'disney', 'disneys', 'mickey mouse',
    'donald duck', 'archie', 'dick tracy', 'tarzan', 'popeye', 'peanuts', 'super detective library', 'thriller picture library', 'mars attacks', 'pooh', 'ironman', 'yank', 'saint'];
  const NOT = `NOT title:(${RENEWED.map((w) => `"${w}"`).join(' OR ')}) AND NOT creator:(${RENEWED.slice(0, 5).concat('ec comics', 'disney', 'archie').map((w) => `"${w}"`).join(' OR ')}) AND NOT title:*disney*`;
  function iaQuery(q) {
    const lang = byId(LANGS, q.lang), text = (q.text || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
    return ['mediatype:texts', '(collection:comics OR subject:"comic books" OR subject:"comics" OR subject:"golden age comics")', FREE, NOT,
      ...(text ? [`title:(${text.split(/\s+/).map((w) => `"${w}"`).join(' AND ')})`] : []),
      ...((q.genres || []).length ? [q.genres.map((g) => `subject:${phrase(g)}`).join(q.any ? ' OR ' : ' AND ')].map((x) => `(${x})`) : []),
      ...(q.without || []).map((g) => `NOT subject:${phrase(g)}`),
      ...(q.author ? [`creator:${phrase(q.author.name)}`] : []),
      `language:(${(lang ? lang.ia : LANGS.flatMap((l) => l.ia)).map(phrase).join(' OR ')})`,
      ...(q.year ? [`year:${+q.year}`] : [])].join(' AND ');
  }
  function iaSearchUrl(q, page) {
    const sort = { updated: 'publicdate desc', newest: 'date desc', rating: 'avg_rating desc', added: 'publicdate desc', name: 'titleSorter asc' }[q.sort] || 'downloads desc';
    return `${IA}/advancedsearch.php?` + qs([['q', iaQuery(q)], ['fl[]', ['identifier', 'title', 'creator', 'year', 'language', 'subject', 'description']],
      ['sort[]', sort], ['rows', PAGE], ['page', page + 1], ['output', 'json']]);
  }
  /** A description that comes as a web page, as text. Comic Vine's may end in a table of who drew each cover. */
  const prose = (html) => plain(String(html || '').replace(/<(table|figure)\b[^]*?<\/\1>/gi, '').replace(/<h\d[^>]*>\s*List of covers[^]*?<\/h\d>/gi, '').replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, '\n'))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, '’').replace(/&amp;/g, '&').trim();
  function iaTitle(d) {
    const subjects = several(d.subject).flatMap((s) => String(s).split(/\s*[;,]\s*/)).filter(Boolean);
    const spoken = String(several(d.language)[0] || ''), lang = LANGS.find((l) => l.ia.some((x) => x.toLowerCase() === spoken.toLowerCase()));
    return {
      id: 'ia:' + d.identifier, src: 'ia', name: String(several(d.title)[0] || d.identifier).replace(/_+/g, ' ').trim(),
      about: prose(several(d.description).join('\n')),
      authors: several(d.creator).map((n) => ({ id: '', name: String(n) })), origin: 'United States', kind: 'Comic',
      year: parseInt(d.year || d.date, 10) || null, status: 'completed', genres: subjects.slice(0, 8), langs: [lang ? lang.id : 'en'], ids: {},
      thumb: `${IA}/services/img/${d.identifier}`, cover: `${IA}/services/img/${d.identifier}`, count: 0, strip: false,
    };
  }

  const same = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|comics?|comic book)\b/g, ' ').replace(/\b0+(?=\d)/g, '').replace(/\s+/g, ' ').trim();
  /** The issues in an Archive item, each with its pages counted: an upload may hold one or a whole run. */
  const held = new Map();
  async function volumes(id) {
    if (!held.has(id)) {
      const files = (await ask(`${IA}/metadata/${encodeURIComponent(id)}`)).files || [];
      held.set(id, files.filter((f) => /_jp2\.zip$/.test(f.name) && +f.filecount > 0).map((f) => ({ sub: f.name.replace(/_jp2\.zip$/, ''), count: +f.filecount })));
    }
    return held.get(id);
  }
  const iaCopy = (id, lang, v) => ({ src: 'ia', id, num: null, name: '', lang, at: null, group: 'Internet Archive', link: '', ...v });
  async function iaEditions(t) {
    const id = t.id.slice(3), own = await volumes(id), lang = t.langs[0], made = (chapters) => [{ id: lang, name: named(LANGS, lang), chapters }];
    if (own.length > 1) {
      return made(own.map((v) => ({ key: v.sub, num: null, name: v.sub.split('/').pop().replace(/_+/g, ' ').trim(), copies: [iaCopy(id, lang, v)] }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })));
    }
    // one issue: other scans of it stand by, the one with the most pages first
    const copies = own.map((v) => iaCopy(id, lang, v));
    try {
      const twins = (await ask(iaSearchUrl({ text: t.name }, 0))).response.docs.map(iaTitle).filter((x) => same(x.name) === same(t.name) && x.id !== t.id).slice(0, 3);
      for (const x of twins) { const v = await volumes(x.id.slice(3)); if (v.length === 1) copies.push(iaCopy(x.id.slice(3), x.langs[0], v[0])); }
    } catch (e) { /* no spare copy */ }
    copies.sort((a, b) => b.count - a.count);
    return copies.length ? made([{ key: 'all', num: null, name: T('The whole issue'), copies }]) : [];
  }
  /** A series saved from when Comic Vine and Metron were listed: its issues are whatever public-domain scans the Archive has of it. */
  async function seriesEditions(t) {
    const r = (await ask(iaSearchUrl({ text: t.name }, 0))).response || { docs: [] }, by = new Map();
    for (const x of r.docs.map(iaTitle)) {
      const rest = same(x.name).startsWith(same(t.name)) ? same(x.name).slice(same(t.name).length).trim() : null;
      if (rest == null) continue;
      const num = (rest.match(/^(?:no |issue |v\d+ )?(\d{1,3})\b/) || [])[1] || null, key = num ? String(+num) : 'x:' + same(x.name);
      const had = by.get(key);
      if (had) had.copies.push(iaCopy(x.id.slice(3), x.langs[0])); else by.set(key, { key, num, name: x.name, copies: [iaCopy(x.id.slice(3), x.langs[0])] });
    }
    const chapters = [...by.values()].sort(inOrder);
    return chapters.length ? [{ id: 'en', name: 'English', chapters }] : [];
  }

  // ---------------------------------------------------------------- Pepper&Carrot, by David Revoy (CC BY 4.0)
  /*
   * Its site keeps an index of episodes for apps: www.peppercarrot.com/en/documentation/130_API.html. A page is a jpg,
   * but for the few that move; the index doesn't say which. The last page of each episode is its credits.
   */
  const MOVING = ['04P05', '12P06', '28P02'], AUTHOR = 'David Revoy';
  const pepperFile = (dir, lang, page) => `${PEPPER}/0_sources/${dir}/low-res/${lang}_Pepper-and-Carrot_by-David-Revoy_E${dir.slice(2, 4)}${page}.${MOVING.includes(dir.slice(2, 4) + page) ? 'gif' : 'jpg'}`;
  const pepperTitle = () => ({ id: 'pc:all', src: 'pc', name: 'Pepper&Carrot', names: ['Pepper&Carrot'],
    about: T('A young witch, Pepper, and her cat, Carrot, in a world of potions, magic and strange creatures.\nBy David Revoy, free to share under the Creative Commons Attribution 4.0 licence. Each episode ends with its credits.'),
    authors: [{ id: '', name: AUTHOR }], origin: 'France', kind: 'Comic', year: 2014, status: 'ongoing', genres: ['Fantasy', 'Comedy', 'Magic'], langs: ['es', 'en'], ids: {},
    strip: false,
    thumb: pepperFile('ep01_Potion-of-Flight', 'es', ''), cover: pepperFile('ep01_Potion-of-Flight', 'es', '') });
  /** Whether it answers a search: by its name or its author's; with nothing typed, under France. */
  function pepperFits(q) {
    const typed = fold(q.text || '').filter((w) => !SMALL.has(w)), own = ['pepper', 'carrot', 'david', 'revoy'];
    if (q.adult === 'only' || (q.genres || []).length || q.demo || q.author || (q.year && +q.year !== 2014) || (q.status && q.status !== 'ongoing') || !['', 'fr'].includes(q.origin || '')) return false;
    return typed.length ? typed.every((w) => own.some((o) => slip(w, o) || (w.length > 3 && o.startsWith(w)))) : !(q.text || '').trim() && !!q.origin;
  }
  async function pepperEditions() {
    const all = await ask(PEPPER + '/0_sources/episodes.json');
    return toEditions(all.filter((e) => /^ep\d\d_[\w-]+$/.test(e.name)).flatMap((e) => [['es', 'es', 'Spanish'], ['mx', 'es', 'Mexican Spanish'], ['en', 'en', 'English']]
      .filter(([code]) => e.translated_languages.includes(code)).map(([code, lang, name]) => ({ src: 'pc', id: `${e.name}/${code}`, num: String(+e.name.slice(2, 4)),
        name: e.name.slice(5).replace(/-/g, ' '), lang, at: null, group: `${AUTHOR}, ${name}`, count: e.total_pages + 1, link: '' }))));
  }

  // ---------------------------------------------------------------- Comic Vine, then Metron: what is known of American comics
  const keys = () => (root.Store ? root.Store.prefs() : {});
  const listed = { src: 'cv', kind: 'Comic', origin: 'United States', status: '', genres: [], langs: ['en'], ids: {}, strip: false };
  const vineTitle = (v) => ({ ...listed, id: 'cv:' + v.id, name: v.name || '', about: prose(v.deck || v.description),
    authors: v.publisher ? [{ id: '', name: v.publisher.name }] : [], year: parseInt(v.start_year, 10) || null, count: v.count_of_issues || 0,
    thumb: (v.image || {}).small_url || '', cover: (v.image || {}).medium_url || '' });
  const metronTitle = (v) => ({ ...listed, id: 'me:' + v.id, src: 'me', name: String(v.name || v.series || '').replace(/\s*\(\d{4}\)$/, ''), about: plain(v.desc),
    authors: v.publisher ? [{ id: '', name: v.publisher.name || '' }] : [], year: v.year_began || null, count: v.issue_count || 0, thumb: '', cover: '' });
  const metronAuth = () => { const k = keys(); return k.metronUser && k.metronPass ? 'Basic ' + btoa(unescape(encodeURIComponent(`${k.metronUser}:${k.metronPass}`))) : ''; };
  /** The app may bring its own key, which it adds itself as it asks: the page only knows that there is one. */
  const vineOwn = () => { const b = root.KomikuAndroid; return !!(b && b.vine && b.vine()); };
  async function vine(path, pairs) {
    const r = await ask(`${VINE}/${path}/?` + qs([['api_key', keys().vineKey], ['format', 'json'], ...pairs])).catch((e) => { if (e.status === 401) return { status_code: 100 }; throw e; });
    const typed = r.status_code === 100 && !!keys().vineKey;
    if (r.status_code !== 1) throw Object.assign(new Error(typed ? T('Comic Vine doesn’t accept this key.') : T('Comic Vine can’t answer now. Try again later.')), { key: typed });
    return r;
  }
  /**
   * The series and the number in an Archive item's name, however its uploader wrote it: "Forbidden_Worlds_number_12",
   * "Tom Corbett, Space Cadet v02n01 [1955-05/06]". `num` is null for a run of several issues, or when none is said.
   */
  function issueOf(name) {
    const s = String(name).replace(/_+/g, ' ').replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/\b(1[89]|20)\d\d\b/g, ' ').replace(/\s+/g, ' ').trim();
    const m = s.match(/^(.*?\p{L}.*?)(?:[\s,:-]+|(?=#))(?:v(?:ol(?:ume)?)?\.?\s*\d+(?!\d)[\s,]*)?(?:number|issue|no|n)?[.°º]?\s*#?\s*(\d{1,3})(?!\d)(.*)$/iu);
    return m ? { series: m[1], num: /\d/.test(m[3]) ? null : String(+m[2]), numbered: true } : { series: s, num: null, numbered: false };
  }
  /** Which of the series by that name an item is from: the last to begin by its year; one with no number, that very year or so. */
  function itsSeries(t, of, all) {
    const mine = all.filter((v) => same(v.name) && same(v.name) === same(of.series));
    if (!t.year) return mine.length === 1 && of.numbered ? mine[0] : null;
    return mine.filter((v) => v.year && v.year <= t.year && (of.numbered || t.year - v.year < 2)).sort((a, b) => b.year - a.year || b.count - a.count)[0] || null;
  }
  const comicFacts = (v, issue, from) => ({ score: null, chapters: null, about: (issue && issue.about) || v.about, issues: v.count, publisher: (v.authors[0] || {}).name || '', cover: (issue && issue.cover) || '', from });
  async function vineFacts(t, of) {
    const r = await vine('volumes', [['limit', 100], ['filter', `name:${of.series.replace(/[,:|]/g, ' ')}`], ['field_list', 'id,name,deck,description,start_year,publisher,image,count_of_issues']]);
    const v = itsSeries(t, of, r.results.map(vineTitle));
    if (!v) return null;
    const i = of.num && (await vine('issues', [['limit', 1], ['filter', `volume:${v.id.slice(3)},issue_number:${of.num}`], ['field_list', 'id,deck,description,image']]).catch(() => ({ results: [] }))).results[0];
    return comicFacts(v, i && { about: prose(i.deck || i.description), cover: (i.image || {}).medium_url }, 'Comic Vine');
  }
  async function metronFacts(t, of) {
    const auth = { auth: metronAuth() }, v = itsSeries(t, of, (await ask(`${METRON}/series/?` + qs([['name', of.series]]), auth)).results.map(metronTitle));
    if (!v) return null;
    const id = v.id.slice(3), whole = await ask(`${METRON}/series/${id}/`, auth).then(metronTitle, () => v);
    const i = of.num && (await ask(`${METRON}/issue/?` + qs([['series_id', id], ['number', of.num]]), auth).catch(() => ({ results: [] }))).results[0];
    return comicFacts({ ...whole, count: whole.count || v.count }, i && { cover: i.image }, 'Metron');
  }
  /** What Comic Vine, else Metron, tells of an American comic read from the Archive. Null when neither is sure to know it. */
  const told = new Map(); // Comic Vine answers only so many times an hour
  async function comicInfo(t) {
    if (told.has(t.id)) return told.get(t.id);
    const of = issueOf(t.name);
    for (const [on, get] of [[keys().vineKey || vineOwn(), vineFacts], [metronAuth(), metronFacts]]) {
      if (!on) continue;
      try { const x = await get(t, of); if (x) { told.set(t.id, x); return x; } } catch (e) { /* the next one */ }
    }
    return null;
  }
  /** What is wrong with the key, or the name and password, typed in Settings; '' when nothing is known to be. */
  async function wrongKey() {
    if (keys().vineKey) try { await vine('volumes', [['limit', 1], ['field_list', 'id']]); } catch (e) { if (e.key) return e.message; }
    if (metronAuth()) try { await ask(`${METRON}/series/?name=none`, { auth: metronAuth() }); } catch (e) { if (e.status === 401) return T('Metron doesn’t accept this name and password. Check them in Settings.'); }
    return '';
  }

  // ---------------------------------------------------------------- what is known about a title, from whoever answers
  const OFFICIAL = { al: 'AniList', mal: 'MyAnimeList', kt: 'Kitsu' };
  async function anilist(id) {
    const query = 'query($id:Int){Media(id:$id,type:MANGA){averageScore chapters}}';
    const m = (await ask(ANILIST, { post: JSON.stringify({ query, variables: { id: +id } }) })).data.Media;
    return { score: m.averageScore ? m.averageScore / 10 : null, chapters: m.chapters };
  }
  async function jikan(id) {
    const m = (await ask(`${JIKAN}/manga/${+id}`)).data;
    return { score: m.score || null, chapters: m.chapters };
  }
  async function kitsu(id) {
    const r = (await ask(/^\d+$/.test(id) ? `${KITSU}/manga/${id}` : `${KITSU}/manga?` + qs([['filter[slug]', id]]))).data, m = (Array.isArray(r) ? r[0] : r).attributes;
    return { score: m.averageRating ? +m.averageRating / 10 : null, chapters: m.chapterCount };
  }
  /*
   * MangaBaka keeps one record a title out of AniList, MyAnimeList, MangaUpdates, Kitsu and others: its score is theirs
   * averaged, and its names are in every language. Kept here: those in Spanish and English, and as it is written at home.
   */
  function bakaFacts(m) {
    const all = m.titles || [], home = m.original_language || '', of = (test) => all.filter((x) => x.title && test(x.language || '')).map((x) => x.title);
    const names = [...of((l) => /^es\b/.test(l)), ...of((l) => /^en\b/.test(l)), m.native_title, m.romanized_title, ...of((l) => l === home || l === home + '-Latn')];
    return { score: m.rating > 0 ? m.rating / 10 : null, chapters: parseInt(m.total_chapters, 10) || null, names: [...new Set(names.filter(Boolean))], about: plain(String(m.description || '').replace(/\n+\s*\(Source:[^]*$/i, '')) };
  }
  const bakaNames = (m) => [...new Set([m.title, m.native_title, m.romanized_title, ...(m.titles || []).map((x) => x.title)].filter(Boolean))];
  const bakaSearch = async (text, n) => ((await ask(`${MB}/series/search?` + qs([['q', text], ['limit', n]]))).data || []).filter((m) => m.type !== 'novel');
  /** Its record: by its number at another site, else by its name, when the author or the year is the same too. */
  async function baka(t) {
    const ids = t.ids || {};
    for (const [site, id] of [['anilist', ids.al], ['my-anime-list', ids.mal], ['kitsu', ids.kt]]) {
      if (!(+id > 0)) continue;
      try { const all = (await ask(`${MB}/source/${site}/${+id}`)).data.series, m = all.find((x) => x.state === 'active') || all[0]; if (m) return bakaFacts(m); } catch (e) { if (e.status !== 404) throw e; }
    }
    const by = new Set((t.authors || []).map((a) => fold(a.name).sort().join(' ')));
    const m = (await bakaSearch(t.name, 5)).find((x) => bakaNames(x).some((n) => fold(n).join(' ') === fold(t.name).join(' ')) && ((x.authors || []).some((a) => by.has(fold(a).sort().join(' '))) || (t.year && Math.abs(x.year - t.year) < 2)));
    return m ? bakaFacts(m) : null;
  }
  async function info(t) {
    if (t.src === 'ia') return comicInfo(t);
    const known = t.src === 'md' ? await baka(t).catch(() => null) : null;
    if (known && known.score) return { ...known, from: 'MangaBaka' };
    for (const [k, get] of [['al', anilist], ['mal', jikan], ['kt', kitsu]]) {
      if (!t.ids || !t.ids[k]) continue;
      try { const x = await get(t.ids[k]); return { ...known, ...x, chapters: x.chapters || (known && known.chapters), from: OFFICIAL[k] }; } catch (e) { /* the next one */ }
    }
    return known;
  }

  /** What AniList's readers liked next: [{ al, name, thumb, adult }]. Held to the same limits as the catalog. */
  async function liked(t, adult) {
    if (!t.ids || !(+t.ids.al > 0)) return [];
    const query = 'query($id:Int){Media(id:$id,type:MANGA){recommendations(perPage:20,sort:RATING_DESC){nodes{mediaRecommendation{id type format isAdult title{english romaji} coverImage{large} tags{name}}}}}}';
    const r = (await ask(ANILIST, { post: JSON.stringify({ query, variables: { id: +t.ids.al } }) })).data.Media.recommendations;
    return ((r && r.nodes) || []).map((n) => n.mediaRecommendation).filter((m) => {
      const tags = m ? (m.tags || []).map((x) => x.name) : [];
      return m && m.type === 'MANGA' && m.format !== 'NOVEL' && !tags.some((x) => /^(Loli|Shota)$/.test(x)) && (!m.isAdult || (adult && !tags.some((x) => YOUNG.test(x))));
    }).slice(0, 12).map((m) => ({ al: String(m.id || ''), adult: !!m.isAdult, name: m.title.english || m.title.romaji, thumb: /^https:/.test((m.coverImage || {}).large || '') ? m.coverImage.large : '' }));
  }

  /*
   * Titles like this one. MangaDex is asked for those that share its rarer tags, in every mix of them, and its author's
   * others; each is then measured against it: the tags they share (a rare one says more than Action does), what their
   * descriptions tell, their country, readership and author, and whether AniList's readers went from one to the other.
   */
  const WIDE = new Set(['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Slice of Life', 'School Life', 'Supernatural']);
  const FORM = new Set(['Long Strip', 'Full Color', 'Web Comic', 'Adaptation', 'Official Colored', 'Fan Colored', 'Oneshot', 'Anthology', 'Award Winning', 'Self-Published', 'Doujinshi', '4-Koma']);
  const telling = (t) => t.genres.filter((g) => !FORM.has(g)).sort((a, b) => WIDE.has(a) - WIDE.has(b));
  const bare = (n) => n.replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || n; // without its edition: (Official Colored)
  function rank(t, pool, readers = []) {
    const said = (x) => new Set(fold(plain(x.told || x.about)).filter((w) => w.length > 3)), all = [t, ...pool], n = all.length;
    const told = new Map(all.map((x) => [x, said(x)])), inWords = new Map(), count = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    for (const x of all) told.get(x).forEach((w) => count(inWords, w));
    // how rare a tag is can't be told from these titles, which were asked for by it
    const tagWeight = (g) => (FORM.has(g) ? 0.15 : WIDE.has(g) ? 0.5 : 1), wordWeight = (w) => Math.log(n / inWords.get(w)) ** 2;
    const share = (a, b, weight) => { let both = 0, one = 0, other = 0; for (const k of a) { const w = weight(k); one += w; if (b.has(k)) both += w; } for (const k of b) other += weight(k); return one && other ? both / Math.sqrt(one * other) : 0; };
    const mine = new Set(t.genres), people = new Set(t.authors.map((a) => a.id || a.name)), names = t.names && t.names.length ? t.names : [t.name];
    return pool.map((x) => {
      const by = x.authors.some((a) => people.has(a.id || a.name)), next = !!(x.ids && x.ids.al && readers.includes(String(x.ids.al)));
      const near = 0.55 * share(mine, new Set(x.genres), tagWeight) + 0.6 * share(told.get(t), told.get(x), wordWeight) + 0.05 * (x.origin === t.origin) + 0.05 * !!(t.demo && x.demo === t.demo) + 0.1 * by + 0.2 * next;
      const both = telling(t).filter((g) => x.genres.includes(g)).slice(0, 2);
      return { ...x, near, why: by ? T('Same author') : both.map((g) => T(g)).join(', ') || (next ? T('Its readers’ pick') : '') };
    }).filter((x) => x.why && x.id !== t.id && !names.some((a) => (x.names && x.names.length ? x.names : [x.name]).some((b) => alike(bare(a), bare(b)) > 0.8))).sort((a, b) => b.near - a.near)
      // one of each: a coloured edition or a spin-off by nearly the same name says nothing new
      .filter((x, k, list) => !list.slice(0, k).some((y) => alike(bare(x.name), bare(y.name)) > 0.8));
  }
  /** { items: [title with `why`], liked: [{ name, thumb }] }: the closest titles, and AniList's own that aren't among them.
   * One request at a time, so that whatever is tapped next never waits behind them; `still` says whether it is wanted yet. */
  async function similar(t, adult, still = () => true) {
    if (t.src === 'my') return { items: [], liked: [] };
    const readers = liked(t, adult).catch(() => []), pool = new Map(), tell = telling(t), put = (list) => list.forEach((x) => { if (x.id !== t.id) pool.set(x.id, x); });
    if (t.src === 'ia') {
      const subjects = tell.filter((g) => !/comic|golden age|magazine|book/i.test(g)).slice(0, 3);
      if (subjects.length) put(((await ask(iaSearchUrl({ origin: 'us', genres: subjects, any: true }, 0))).response || { docs: [] }).docs.map(iaTitle));
    } else if (t.src === 'md' || t.src === 'pc') {
      const ids = new Map((await genres({})).map((g) => [g.name, g.id])), tag = tell.map((g) => ids.get(g)).filter(Boolean), q = { adult: t.adult && adult ? 'all' : '' };
      const mixes = [tag.slice(0, 3), tag.slice(0, 2), [tag[0], tag[2]], [tag[1], tag[3]]].map((m) => m.filter(Boolean)).filter((m, k, all) => m.length && all.findIndex((x) => String(x) === String(m)) === k);
      const asks = [...mixes.map((m) => ({ ...q, genres: m })), t.src === 'md' && t.authors[0] && { ...q, author: t.authors[0] }].filter(Boolean);
      let failed = null;
      for (const x of asks) {
        if (!still()) return { items: [], liked: [] };
        try { put((await ask(mdSearchUrl(x, 0, 100))).data.map(mdTitle)); } catch (e) { failed = e; }
      }
      if (failed && !pool.size) throw failed;
    }
    const next = await readers, best = rank(t, [...pool.values()], next.map((x) => x.al)).slice(0, 30), good = await grown(best), items = [];
    const known = await sure(good);
    for (let k = 0; k < good.length && items.length < 12 && still(); k++) if (known[k] || (known[k] === null && await here(good[k]))) items.push(good[k]);
    return { items, liked: next.filter((x) => !items.some((y) => (y.ids && String(y.ids.al) === x.al) || alike(x.name, y.name) > 0.8)).slice(0, 9) };
  }

  // ---------------------------------------------------------------- one door to all of them
  // ---------------------------------------------------------------- a title by another of its names
  /*
   * MangaDex matches every word typed against a title's names, in any language, but only as they are written there. When
   * that finds little, the same words are tried otherwise: each group here is one meaning, in English and Spanish, its
   * first word the one asked for. Then one word at a time is left out, and AniList says what else a title is called.
   */
  const MEANING = new Map(`wonderful beautiful brave amazing marvelous splendid bright happy maravilloso maravillosa bello bella hermoso hermosa feliz increible
    new nuevo nueva|world mundo|love amor|girl chica|boy chico|woman mujer|man hombre|house home casa hogar|king rey|queen reina|prince principe|princess princesa
    hero heroe heroina|demon devil demonio diablo|god dios|goddess diosa|death muerte|life vida|night noche|day dia|moon luna|sun sol|star estrella|sky heaven cielo
    sword espada|knight caballero|wizard mage magician mago|witch bruja|magic magical magia magico magica|dragon|monster monstruo|blood sangre|war guerra
    school escuela instituto|academy academia|teacher professor maestro maestra profesor profesora|secret secreto secreta|dream sueno|friend amigo amiga
    sister hermana|brother hermano|mother mom madre mama|father dad padre papa|wife esposa|husband esposo marido|family familia|daughter hija|son hijo
    black negro negra|white blanco blanca|red rojo roja|blue azul|last final ultimo ultima|first primero primera|strongest fuerte|return regreso retorno
    revenge vengeance venganza|villainess villana|villain villano|emperor emperador|empress emperatriz|duke duque|city ciudad|island isla|garden jardin
    flower flor|heart corazon|time tiempo|tower torre|hunter cazador|player jugador|game juego|master amo|two dos|three tres|perfect perfecto perfecta|my mi mis`
    .split(/[|\n]/).flatMap((g) => { const all = g.trim().split(/\s+/); return all.map((w) => [w, all[0]]); }));
  const SMALL = new Set('a an the of in on to and is el la los las un una de del en y al'.split(' '));
  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const meant = (s) => { const all = fold(s), main = all.filter((w) => !SMALL.has(w)); return (main.length ? main : all).map((w) => MEANING.get(w) || w); };
  /** Whether two words are the same but for one slip: a letter wrong, missing, added, or two swapped. */
  function slip(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0;
    while (i < a.length && a[i] === b[i]) i++;
    while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
    return (x.length < 2 && y.length < 2) || (x.length === 2 && x === y[1] + y[0]);
  }
  /** How alike two names are, 0 to 1: the words they share by meaning, over all the words they have. */
  function alike(a, b) {
    const x = meant(a), y = meant(b), left = [...y];
    let n = 0;
    for (const w of x) { const k = left.findIndex((v) => slip(w, v)); if (k >= 0) { n++; left.splice(k, 1); } }
    return x.length + y.length ? 2 * n / (x.length + y.length) : 0;
  }
  /** What else a title is called, as MangaBaka and MangaUpdates (they keep names in every language), then AniList, know it: [{ name, as, near }]. */
  async function calledElsewhere(text) {
    const mu = async () => (await ask(MU + '/series/search', { post: JSON.stringify({ search: text, perpage: 10 }) })).results
      .map((r) => ({ name: String(r.record.title).replace(/\s*\([^)]*\)$/, ''), as: r.hit_title, near: alike(text, r.hit_title) })).filter((x) => x.near >= 0.6).slice(0, 3);
    const mb = async () => (await bakaSearch(text, 10)).map((m) => { const [near, as] = bakaNames(m).map((n) => [alike(text, n), n]).sort((a, b) => b[0] - a[0])[0]; return { name: m.title, as, near }; })
      .filter((x) => x.near >= 0.6).sort((a, b) => b.near - a.near).slice(0, 3);
    const al = async () => {
      const query = 'query($q:String){Page(perPage:3){media(search:$q,type:MANGA){title{romaji english native}}}}';
      const r = await ask(ANILIST, { post: JSON.stringify({ query, variables: { q: text } }) });
      return r.data.Page.media.map((m) => ({ name: m.title.native || m.title.english || m.title.romaji, as: '', near: 0.7 })).filter((x) => x.name);
    };
    const all = (await Promise.all([mb().catch(() => []), mu().catch(() => []), al().catch(() => [])])).flat(), key = (x) => fold(x.name).join(' ') || x.name;
    return all.filter((x, i) => all.findIndex((y) => key(y) === key(x)) === i); // the same title from two of them is asked for once
  }
  /**
   * The titles whose names come closest to what was typed, the closest first, without those already found. Those with
   * nothing to read in Spanish or English are among them, marked (elsewhere).
   */
  async function close(q, had) {
    const text = q.text.trim(), all = meant(text), tries = new Set([text, all.join(' ')]), found = new Map();
    if (all.length > 1 && all.length < 7) all.forEach((w, k) => tries.add(all.filter((x, i) => i !== k).join(' ')));
    const others = await calledElsewhere(text), wanted = (t) => !t.langs.length || !q.lang || t.langs.includes(q.lang);
    for (const o of [...others, ...[...tries].map((name) => ({ name }))].slice(0, 12)) {
      const r = await ask(mdSearchUrl({ ...q, text: o.name, sort: '' }, 0, 100, true));
      for (const t of r.data.map(mdTitle)) {
        if (!wanted(t) || had.some((x) => x.id === t.id)) continue;
        const best = t.names.map((n) => [alike(text, n), n]).sort((a, b) => b[0] - a[0])[0];
        const known = o.near && t.names.some((n) => alike(o.name, n) > 0.9) && o.near > best[0], near = known ? o.near : best[0], aka = known ? o.as : best[1];
        if (!found.has(t.id) || found.get(t.id).close < near) found.set(t.id, { ...t, aka: aka === t.name ? '' : aka, close: near });
      }
    }
    // what can be read here first, among names as close
    return grown([...found.values()].filter((t) => t.close >= 0.66).sort((a, b) => b.close - a.close || !!a.elsewhere - !!b.elsewhere).slice(0, PAGE));
  }

  const YOUNG = /^(School|Boarding School|Loli|Shota|Kids|Teens' Love|Primarily (Child|Teen) Cast)$/;
  /** Leaves out adult titles about minors, by AniList's tags. One set in a school needs AniList to say it is a college. */
  async function grown(items) {
    const adult = items.filter((t) => t.adult), ids = adult.map((t) => +t.ids.al).filter(Boolean), tags = new Map();
    if (ids.length) {
      const query = 'query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:MANGA){id tags{name}}}}';
      try { for (const m of (await ask(ANILIST, { post: JSON.stringify({ query, variables: { ids } }) })).data.Page.media) tags.set(m.id, m.tags.map((x) => x.name)); } catch (e) { /* unconfirmed, so those set in a school stay out */ }
    }
    return items.filter((t) => {
      const known = tags.get(+t.ids.al) || [];
      return !t.adult || (!known.some((n) => YOUNG.test(n)) && (!t.school || known.includes('College')));
    });
  }
  async function search(q, page) {
    if (isArchive(q)) {
      if (q.status && q.status !== 'completed') return { items: [], total: 0, more: false };
      const r = (await ask(iaSearchUrl(q, page))).response || { docs: [], numFound: 0 };
      return { items: r.docs.map(iaTitle), total: r.numFound, more: (page + 1) * PAGE < r.numFound && r.docs.length > 0 };
    }
    const r = await ask(mdSearchUrl(q, page)), own = !page && pepperFits(q) ? [pepperTitle()] : [];
    const items = [...own, ...await grown(r.data.map(mdTitle))], text = (q.text || '').trim();
    if (text && !page && items.length < 6) {
      try { const more = await close(q, items); return { items, total: items.length, close: more, more: false }; } catch (e) { /* what was found stands */ }
    }
    return { items, total: r.total + own.length, more: (page + 1) * PAGE < Math.min(r.total, MD_LAST - PAGE) && r.data.length > 0 };
  }
  async function title(id) {
    const [src, key] = [id.slice(0, 2), id.slice(3)];
    if (src === 'md') return mdTitle((await ask(`${MD}/manga/${key}?` + qs([['includes[]', ['cover_art', 'author', 'artist']]]))).data);
    if (src === 'pc') return pepperTitle();
    if (src === 'cv') return vineTitle((await vine(`volume/4050-${key}`, [['field_list', 'id,name,deck,description,start_year,publisher,image,count_of_issues']])).results);
    if (src === 'me') return metronTitle(await ask(`${METRON}/series/${key}/`, { auth: metronAuth() }));
    const m = (await ask(`${IA}/metadata/${encodeURIComponent(key)}`)).metadata;
    if (!m) throw new Error(T('This title is no longer there.'));
    return iaTitle(m);
  }
  async function editions(t) {
    if (t.src === 'md') { const { copies, groups } = unblocked(await mdCopies(t.id.slice(3))); return Object.assign(toEditions(copies), { groups }); }
    if (t.src === 'pc') return pepperEditions();
    if (t.src === 'ia') return iaEditions(t);
    if (t.src === 'my') return [{ id: 'my', name: 'Your file', chapters: [{ key: 'all', num: null, name: T('The whole file'), copies: [{ src: 'my', id: t.id.slice(3), group: T('Your file'), count: t.count, link: '' }] }] }];
    return seriesEditions(t);
  }
  async function pages(c) {
    if (c.src === 'off') return Array.from({ length: c.count }, (_, i) => `/kept/${encodeURIComponent(c.id)}/${i}`);
    if (c.src === 'my') return Array.from({ length: c.count }, (_, i) => `/my/${encodeURIComponent(c.id)}/${i}`);
    if (c.src === 'md') {
      const r = await ask(`${MD}/at-home/server/${c.id}`);
      if (!r.chapter.data.length) throw new Error(T('This chapter has no pages here.'));
      const light = keys().saver && (r.chapter.dataSaver || []).length === r.chapter.data.length; // the same pages, smaller files
      return (light ? r.chapter.dataSaver : r.chapter.data).map((f) => `${r.baseUrl}/${light ? 'data-saver' : 'data'}/${r.chapter.hash}/${f}`);
    }
    if (c.src === 'pc') { const [dir, lang] = c.id.split('/'); return Array.from({ length: c.count }, (_, i) => pepperFile(dir, lang, 'P' + String(i).padStart(2, '0'))); }
    const v = c.sub ? c : (await volumes(c.id))[0];
    if (!v) throw new Error(T('The Archive has no page pictures for this one.'));
    const at = `${IA}/download/${encodeURIComponent(c.id)}/${v.sub.split('/').map(encodeURIComponent).join('/')}/page`;
    return Array.from({ length: v.count }, (_, i) => `${at}/n${i}_w1200.jpg`);
  }
  let tags = null;
  const GROUPS = [['format', 'Format'], ['genre', 'Genre'], ['theme', 'Theme'], ['content', 'Content']];
  /** The tags to pick from, each in its group: MangaDex's own, or the Archive's usual subjects. */
  async function genres(q) {
    if (isArchive(q)) return IA_GENRES.map((g) => ({ ...g, group: 'genre' }));
    if (!tags) tags = (await ask(`${MD}/manga/tag`)).data.map((t) => ({ id: t.id, name: words(t.attributes.name, 'en'), group: t.attributes.group })).sort((a, b) => a.name.localeCompare(b.name));
    return tags.filter((t) => !BARRED.includes(t.id));
  }
  /** People by name. The Archive has no list of them: the name typed is searched as it is. */
  async function authors(q, name) {
    if (isArchive(q)) return [{ id: '', name }];
    return (await ask(`${MD}/author?` + qs([['name', name], ['limit', 20]]))).data.map((a) => ({ id: a.id, name: a.attributes.name }));
  }

  const Sources = { PAGE, ORIGINS, LANGS, STATUSES, DEMOS, GROUPS, rank, named, byId, isArchive, here, sure, vineOwn, wrongKey, issueOf, itsSeries, arrived, search, title, editions, merge, unblocked, missing, similar, withKept, since, pages, info, bakaFacts, genres, authors,
    toEditions, alike, pepperFits, mdSearchUrl, iaSearchUrl, iaQuery, mdTitle, iaTitle, mdCopy, plain };
  root.Sources = Sources;
  if (typeof module !== 'undefined') module.exports = Sources;
})(typeof window !== 'undefined' ? window : globalThis);
