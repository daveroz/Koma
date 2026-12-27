/*
 * Every service Komiroll asks, behind one door. Spanish and English only.
 *
 *   To read      MangaDex (manga, manhwa, manhua), the Internet Archive (American comics marked public domain),
 *                Pepper&Carrot (Creative Commons) and your own files on the phone
 *   To know      AniList, then Jikan, then Kitsu (score, how many chapters there are, where to read officially): each
 *                answers when the one before it can't. Comic Vine, then Metron, list American comics, with your own key
 *
 * Sources.search(query, page) -> { items: [title], total, more }
 * Sources.title(id)           -> title
 * Sources.editions(title)     -> [edition], the one with the most chapters first
 * Sources.merge(editions, i)  -> [chapter]: edition i, its gaps filled from the others. A chapter has `copies`, best
 *                                first; when one won't load the reader goes on to the next
 * Sources.pages(copy)         -> [image url]
 * Sources.info(title)         -> { score, chapters, from, links } or null
 *
 * query.origin 'of' is the official shelf: titles with chapters on their publisher's site, as MangaDex links them.
 * query: { adult, text, genres: [id], without: [id], any, demo, author: { id, name }, origin, lang, year, status, sort }
 *   genres: the tags it must have, all of them or, with `any`, at least one; without: those it must not have
 */
(function (root) {
  const MD = 'https://api.mangadex.org', COVERS = 'https://uploads.mangadex.org/covers', IA = 'https://archive.org',
    ANILIST = 'https://graphql.anilist.co', JIKAN = 'https://api.jikan.moe/v4', KITSU = 'https://kitsu.io/api/edge', MU = 'https://api.mangaupdates.com/v1',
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
  // the only two languages Komiroll reads; Spanish wins a tie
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
  const isArchive = (q) => q.origin === 'us', isOfficial = (q) => q.origin === 'of';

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
      const e = new Error(status === 0 ? 'No connection. Check the network and try again.'
        : status === 404 ? 'This title or chapter is no longer there.'
          : status === 429 ? 'Too many requests. Wait a minute and try again.'
            : `The service answered with an error (${status}). Try again later.`);
      e.status = status;
      throw e;
    }
    try { return JSON.parse(body); } catch (x) { throw new Error('The service sent something Komiroll can’t read. Try again later.'); }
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
  const tongue = (code) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code); } catch (e) { return code; } };
  /** What to say of a title with nothing in Spanish or English; '' when it has something. */
  function mdElsewhere(a) {
    const has = [...new Set((a.availableTranslatedLanguages || []).filter(Boolean))];
    return has.some((l) => CODES.includes(l)) ? '' : !has.length ? 'Not available here' : has.length > 2 ? `Only in ${has.length} other languages` : `Only in ${has.map(tongue).join(' and ')}`;
  }
  const SITES = { 'mangaplus.shueisha.co.jp': 'MANGA Plus', 'namicomi.com': 'NamiComi', 'medibang.com': 'MediBang' };
  /** What a site is called: toomics.com is Toomics, comic.naver.co.kr is Naver. */
  function siteName(url) {
    const host = new URL(url).hostname.replace(/^www\./, ''), part = host.split('.').slice(0, -1);
    if (part.length > 1 && /^(co|com|or|ne|org|net)$/.test(part[part.length - 1])) part.pop();
    const n = part[part.length - 1] || host;
    return SITES[host] || n[0].toUpperCase() + n.slice(1);
  }
  /** Its official site, in English if there is one, else the original. */
  function mdOfficial(a) {
    const l = a.links || {}, url = [l.engtl, l.raw].find((x) => /^https:\/\//.test(x || ''));
    if (!url) return [];
    return [{ name: siteName(url), detail: url === l.engtl ? 'English' : 'The original', url }];
  }
  const mdNames = (a) => [...new Set([a.title, ...(a.altTitles || [])].flatMap((x) => Object.values(x || {})))];
  function mdTitle(m) {
    const a = m.attributes, rel = m.relationships || [];
    const cover = rel.find((r) => r.type === 'cover_art' && r.attributes);
    const origin = ORIGINS.find((o) => o.codes.includes(a.originalLanguage));
    const people = rel.filter((r) => (r.type === 'author' || r.type === 'artist') && r.attributes);
    const file = cover && `${COVERS}/${m.id}/${cover.attributes.fileName}`;
    return {
      id: 'md:' + m.id, src: 'md', name: mdName(a), names: mdNames(a), elsewhere: mdElsewhere(a), official: mdOfficial(a),
      about: plain(words(a.description, 'en', 'es-la', 'es')),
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
      group: group.join(', ') || 'No group', groups, link: a.externalUrl || '' };
  }
  async function mdCopies(id) {
    const out = [];
    for (let offset = 0; offset < MD_LAST; offset += FEED) {
      const r = await ask(`${MD}/manga/${id}/feed?` + qs([['limit', FEED], ['offset', offset], ['translatedLanguage[]', CODES], ['contentRating[]', [...RATINGS, ...ADULT]],
        ['includes[]', ['scanlation_group']], ['order[chapter]', 'asc']]));
      out.push(...r.data.map(mdCopy));
      if (offset + FEED >= r.total || !r.data.length) break;
    }
    return out;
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
  /** Copies of chapters (one language each) as editions, the one with most chapters to read here first
   *  (many chapters on MangaDex only link to an official site). Of several copies of a chapter, the one
   *  that can be read here comes first, then the one from whoever made the most of the edition.
   *  When every chapter only links elsewhere, Spanish comes first. */
  function toEditions(copies) {
    return LANGS.map((l) => {
      const own = copies.filter((c) => c.lang === l.id), made = new Map(), by = new Map();
      for (const c of own) made.set(c.group, (made.get(c.group) || 0) + 1);
      for (const c of own) { const k = keyOf(c); if (by.has(k)) by.get(k).push(c); else by.set(k, [c]); }
      const chapters = [...by].map(([key, list]) => {
        list.sort((a, b) => !!a.link - !!b.link || made.get(b.group) - made.get(a.group));
        return { key, num: list[0].num, name: (list.find((c) => c.name) || {}).name || '', copies: list };
      }).sort(inOrder);
      return { id: l.id, name: l.name, chapters, here: chapters.filter((c) => c.copies.some((x) => !x.link)).length };
    }).filter((e) => e.chapters.length).sort((a, b) => b.here - a.here || (b.here && b.chapters.length - a.chapters.length));
  }
  function merge(editions, i) {
    const by = new Map();
    for (const e of [editions[i], ...editions.filter((x, k) => k !== i)].filter(Boolean)) {
      for (const c of e.chapters) {
        const had = by.get(c.key);
        if (had) had.copies = [...had.copies, ...c.copies]; else by.set(c.key, { ...c, copies: [...c.copies] });
      }
    }
    // what can be read here before what only opens elsewhere, the edition's own order kept otherwise
    return [...by.values()].map((c) => ({ ...c, copies: [...c.copies.filter((x) => !x.link), ...c.copies.filter((x) => x.link)] })).sort(inOrder);
  }

  /** Where an edition's newest chapter opens on each official site it links to: [{ name, detail, url }]. */
  function linked(editions) {
    return (editions || []).flatMap((e) => {
      const by = new Map();
      for (const c of e.chapters) for (const x of c.copies) if (/^https:\/\//.test(x.link || '')) by.set(siteName(x.link), x.link);
      return [...by].map(([name, url]) => ({ name, detail: e.name, url }));
    });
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
  function iaTitle(d) {
    const subjects = several(d.subject).flatMap((s) => String(s).split(/\s*[;,]\s*/)).filter(Boolean);
    const spoken = String(several(d.language)[0] || ''), lang = LANGS.find((l) => l.ia.some((x) => x.toLowerCase() === spoken.toLowerCase()));
    return {
      id: 'ia:' + d.identifier, src: 'ia', name: String(several(d.title)[0] || d.identifier).replace(/_+/g, ' ').trim(),
      about: plain(several(d.description).join('\n').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')).replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, '’'),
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
    return copies.length ? made([{ key: 'all', num: null, name: 'The whole issue', copies }]) : [];
  }
  /** A series known to Comic Vine or Metron: its issues are whatever public-domain scans the Archive has of it. */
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
    about: 'A young witch, Pepper, and her cat, Carrot, in a world of potions, magic and strange creatures.\nBy David Revoy, free to share under the Creative Commons Attribution 4.0 licence. Each episode ends with its credits.',
    authors: [{ id: '', name: AUTHOR }], origin: 'France', kind: 'Comic', year: 2014, status: 'ongoing', genres: ['Fantasy', 'Comedy', 'Magic'], langs: ['es', 'en'], ids: {},
    official: [{ name: 'peppercarrot.com', detail: 'Spanish', url: PEPPER + '/es/' }], strip: false,
    thumb: pepperFile('ep01_Potion-of-Flight', 'es', ''), cover: pepperFile('ep01_Potion-of-Flight', 'es', '') });
  /** Whether it answers a search: by its name or its author's; with nothing typed, on the official shelf and France's. */
  function pepperFits(q) {
    const typed = fold(q.text || '').filter((w) => !SMALL.has(w)), own = ['pepper', 'carrot', 'david', 'revoy'];
    if (q.adult === 'only' || (q.genres || []).length || q.demo || q.author || (q.year && +q.year !== 2014) || (q.status && q.status !== 'ongoing') || !['', 'of', 'fr'].includes(q.origin || '')) return false;
    return typed.length ? typed.every((w) => own.some((o) => slip(w, o) || (w.length > 3 && o.startsWith(w)))) : !(q.text || '').trim() && !!q.origin;
  }
  async function pepperEditions() {
    const all = await ask(PEPPER + '/0_sources/episodes.json');
    return toEditions(all.filter((e) => /^ep\d\d_[\w-]+$/.test(e.name)).flatMap((e) => [['es', 'es', 'Spanish'], ['mx', 'es', 'Mexican Spanish'], ['en', 'en', 'English']]
      .filter(([code]) => e.translated_languages.includes(code)).map(([code, lang, name]) => ({ src: 'pc', id: `${e.name}/${code}`, num: String(+e.name.slice(2, 4)),
        name: e.name.slice(5).replace(/-/g, ' '), lang, at: null, group: `${AUTHOR}, ${name}`, count: e.total_pages + 1, link: '' }))));
  }

  // ---------------------------------------------------------------- the official shelf
  /*
   * MangaDex lists chapters that only open on their publisher's site, the newest first: the titles are gathered from
   * them, a few hundred chapters at a time, and then asked for with the search's own filters.
   */
  let shelf = null;
  async function officialSearch(q, page) {
    if (!page) shelf = { seen: new Set(), at: 0, done: false };
    const s = shelf, lang = byId(LANGS, q.lang) || LANGS[0], items = !page && pepperFits(q) ? [{ ...pepperTitle(), site: 'To read here' }] : [];
    for (let k = 0; k < 4 && !s.done && items.length < PAGE; k++) {
      const r = await ask(`${MD}/chapter?` + qs([['limit', 100], ['offset', s.at], ['translatedLanguage[]', lang.codes], ['includeExternalUrl', '1'], ['order[readableAt]', 'desc'],
        ['contentRating[]', ratings(q)]]));
      s.at += 100;
      s.done = s.at >= Math.min(r.total, MD_LAST - 100) || !r.data.length;
      const sites = new Map();
      for (const c of r.data) {
        const m = (c.relationships.find((x) => x.type === 'manga') || {}).id, url = c.attributes.externalUrl;
        if (m && /^https:\/\//.test(url || '') && !s.seen.has(m)) { s.seen.add(m); sites.set(m, siteName(url)); }
      }
      if (!sites.size) continue;
      const found = (await ask(mdSearchUrl({ ...q, lang: lang.id }, 0, 100) + '&' + qs([['ids[]', [...sites.keys()]]]))).data;
      for (const [id, site] of sites) { const m = found.find((x) => x.id === id); if (m) items.push({ ...mdTitle(m), site: 'On ' + site }); }
    }
    return { items: await grown(items), total: 0, more: !s.done };
  }

  // ---------------------------------------------------------------- Comic Vine, then Metron: what American comics there are
  const keys = () => (root.Store ? root.Store.prefs() : {});
  const listed = { src: 'cv', kind: 'Comic', origin: 'United States', status: '', genres: [], langs: ['en'], ids: {}, strip: false };
  const vineTitle = (v) => ({ ...listed, id: 'cv:' + v.id, name: v.name || '', about: plain(String(v.deck || v.description || '').replace(/<\/p>/gi, '\n')),
    authors: v.publisher ? [{ id: '', name: v.publisher.name }] : [], year: parseInt(v.start_year, 10) || null, count: v.count_of_issues || 0,
    thumb: (v.image || {}).small_url || '', cover: (v.image || {}).medium_url || '' });
  const metronTitle = (v) => ({ ...listed, id: 'me:' + v.id, src: 'me', name: String(v.name || v.series || '').replace(/\s*\(\d{4}\)$/, ''), about: plain(v.desc),
    authors: v.publisher ? [{ id: '', name: v.publisher.name || '' }] : [], year: v.year_began || null, count: v.issue_count || 0, thumb: '', cover: '' });
  const metronAuth = () => { const k = keys(); return k.metronUser && k.metronPass ? 'Basic ' + btoa(unescape(encodeURIComponent(`${k.metronUser}:${k.metronPass}`))) : ''; };
  const canList = () => !!(keys().vineKey || metronAuth());
  async function vine(path, pairs) {
    const r = await ask(`${VINE}/${path}/?` + qs([['api_key', keys().vineKey], ['format', 'json'], ...pairs]));
    if (r.status_code !== 1) throw new Error(r.status_code === 100 ? 'Comic Vine doesn’t accept this key. Check it in Settings.' : 'Comic Vine can’t answer now. Try again later.');
    return r;
  }
  async function listSearch(q, page) {
    const text = (q.text || '').trim(), errors = [];
    if (keys().vineKey) {
      try {
        const r = await vine('volumes', [['limit', PAGE], ['offset', page * PAGE], ['filter', text ? `name:${text.replace(/[,:|]/g, ' ')}` : ''],
          ['sort', q.sort === 'newest' ? 'date_added:desc' : q.sort === 'updated' ? 'date_last_updated:desc' : 'count_of_issues:desc'],
          ['field_list', 'id,name,deck,start_year,publisher,image,count_of_issues']]);
        return { items: r.results.map(vineTitle), total: r.number_of_total_results, more: (page + 1) * PAGE < r.number_of_total_results };
      } catch (e) { errors.push(e); }
    }
    if (metronAuth()) {
      try {
        const r = await ask(`${METRON}/series/?` + qs([['name', text], ['year_began', q.year], ['page', page + 1]]), { auth: metronAuth() });
        return { items: r.results.map(metronTitle), total: r.count, more: !!r.next };
      } catch (e) { errors.push(e.status === 401 ? new Error('Metron doesn’t accept this name and password. Check them in Settings.') : e); }
    }
    throw errors[0] || new Error('Add a Comic Vine key or a Metron account in Settings to list these.');
  }

  // ---------------------------------------------------------------- what is known about a title, from whoever answers
  const OFFICIAL = { al: 'AniList', mal: 'MyAnimeList', kt: 'Kitsu' };
  async function anilist(id) {
    const query = 'query($id:Int){Media(id:$id,type:MANGA){averageScore chapters externalLinks{site url language type}}}';
    const m = (await ask(ANILIST, { post: JSON.stringify({ query, variables: { id: +id } }) })).data.Media;
    const links = (m.externalLinks || []).filter((l) => l.type === 'STREAMING' && /^https:/.test(l.url) && (!l.language || /english|spanish|español/i.test(l.language)));
    return { score: m.averageScore ? m.averageScore / 10 : null, chapters: m.chapters, links: links.map((l) => ({ name: l.site, detail: l.language || '', url: l.url })) };
  }
  async function jikan(id) {
    const m = (await ask(`${JIKAN}/manga/${+id}`)).data;
    return { score: m.score || null, chapters: m.chapters, links: [] };
  }
  async function kitsu(id) {
    const r = (await ask(/^\d+$/.test(id) ? `${KITSU}/manga/${id}` : `${KITSU}/manga?` + qs([['filter[slug]', id]]))).data, m = (Array.isArray(r) ? r[0] : r).attributes;
    return { score: m.averageRating ? +m.averageRating / 10 : null, chapters: m.chapterCount, links: [] };
  }
  async function info(t) {
    for (const [k, get] of [['al', anilist], ['mal', jikan], ['kt', kitsu]]) {
      if (!t.ids || !t.ids[k]) continue;
      try { return { ...(await get(t.ids[k])), from: OFFICIAL[k] }; } catch (e) { /* the next one */ }
    }
    return null;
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
    const said = (x) => new Set(fold(plain(x.about)).filter((w) => w.length > 3)), all = [t, ...pool], n = all.length;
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
      return { ...x, near, why: by ? 'Same author' : both.join(', ') || (next ? 'Its readers’ pick' : '') };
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
    const next = await readers, best = rank(t, [...pool.values()], next.map((x) => x.al)).slice(0, 30), items = (await grown(best)).slice(0, 12);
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
  /** What else a title is called, as MangaUpdates (it keeps names in every language), then AniList, know it: [{ name, as, near }]. */
  async function calledElsewhere(text) {
    const mu = async () => (await ask(MU + '/series/search', { post: JSON.stringify({ search: text, perpage: 10 }) })).results
      .map((r) => ({ name: String(r.record.title).replace(/\s*\([^)]*\)$/, ''), as: r.hit_title, near: alike(text, r.hit_title) })).filter((x) => x.near >= 0.6).slice(0, 3);
    const al = async () => {
      const query = 'query($q:String){Page(perPage:3){media(search:$q,type:MANGA){title{romaji english native}}}}';
      const r = await ask(ANILIST, { post: JSON.stringify({ query, variables: { q: text } }) });
      return r.data.Page.media.map((m) => ({ name: m.title.native || m.title.english || m.title.romaji, as: '', near: 0.7 })).filter((x) => x.name);
    };
    return (await Promise.all([mu().catch(() => []), al().catch(() => [])])).flat();
  }
  /**
   * The titles whose names come closest to what was typed, the closest first, without those already found. Those with
   * nothing to read in Spanish or English are among them, and say so (elsewhere).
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
    if (isArchive(q) && q.shelf === 'all') return listSearch(q, page);
    if (isArchive(q)) {
      if (q.status && q.status !== 'completed') return { items: [], total: 0, more: false };
      const r = (await ask(iaSearchUrl(q, page))).response || { docs: [], numFound: 0 };
      return { items: r.docs.map(iaTitle), total: r.numFound, more: (page + 1) * PAGE < r.numFound && r.docs.length > 0 };
    }
    if (isOfficial(q)) return officialSearch(q, page);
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
    if (!m) throw new Error('This title is no longer there.');
    return iaTitle(m);
  }
  async function editions(t) {
    if (t.src === 'md') { const { copies, groups } = unblocked(await mdCopies(t.id.slice(3))); return Object.assign(toEditions(copies), { groups }); }
    if (t.src === 'pc') return pepperEditions();
    if (t.src === 'ia') return iaEditions(t);
    if (t.src === 'my') return [{ id: 'my', name: 'Your file', chapters: [{ key: 'all', num: null, name: 'The whole file', copies: [{ src: 'my', id: t.id.slice(3), group: 'Your file', count: t.count, link: '' }] }] }];
    return seriesEditions(t);
  }
  async function pages(c) {
    if (c.src === 'off') return Array.from({ length: c.count }, (_, i) => `/kept/${encodeURIComponent(c.id)}/${i}`);
    if (c.src === 'my') return Array.from({ length: c.count }, (_, i) => `/my/${encodeURIComponent(c.id)}/${i}`);
    if (c.src === 'md') {
      const r = await ask(`${MD}/at-home/server/${c.id}`);
      if (!r.chapter.data.length) throw new Error('This chapter has no pages here.');
      const light = keys().saver && (r.chapter.dataSaver || []).length === r.chapter.data.length; // the same pages, smaller files
      return (light ? r.chapter.dataSaver : r.chapter.data).map((f) => `${r.baseUrl}/${light ? 'data-saver' : 'data'}/${r.chapter.hash}/${f}`);
    }
    if (c.src === 'pc') { const [dir, lang] = c.id.split('/'); return Array.from({ length: c.count }, (_, i) => pepperFile(dir, lang, 'P' + String(i).padStart(2, '0'))); }
    const v = c.sub ? c : (await volumes(c.id))[0];
    if (!v) throw new Error('The Archive has no page pictures for this one.');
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

  const Sources = { PAGE, ORIGINS, LANGS, STATUSES, DEMOS, GROUPS, rank, named, byId, isArchive, isOfficial, linked, canList, arrived, search, title, editions, merge, unblocked, missing, similar, withKept, since, pages, info, genres, authors,
    toEditions, alike, siteName, pepperFits, mdSearchUrl, iaSearchUrl, iaQuery, mdTitle, iaTitle, mdCopy, plain };
  root.Sources = Sources;
  if (typeof module !== 'undefined') module.exports = Sources;
})(typeof window !== 'undefined' ? window : globalThis);
