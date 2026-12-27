const test = require('node:test');
const assert = require('node:assert');
const S = require('../js/sources.js');

const copy = (num, lang, group, link) => ({ src: 'md', id: `${num}-${lang}-${group}`, num, lang, group, link: link || '', name: '' });
const params = (url) => new URL(url).searchParams;

test('the language with the most chapters comes first, Spanish on a tie', () => {
  const more = S.toEditions([copy('1', 'es', 'A'), copy('1', 'en', 'B'), copy('2', 'en', 'B')]);
  assert.deepEqual(more.map((e) => [e.id, e.chapters.length]), [['en', 2], ['es', 1]]);
  assert.equal(S.toEditions([copy('1', 'en', 'B'), copy('1', 'es', 'A')])[0].id, 'es');
});
test('uploads of the same chapter count once', () => {
  assert.equal(S.toEditions([copy('1', 'es', 'A'), copy('1.0', 'es', 'B')])[0].chapters.length, 1);
});
test('the group with the most chapters is read first, the rest are backups', () => {
  const [e] = S.toEditions([copy('1', 'es', 'A'), copy('1', 'es', 'B'), copy('2', 'es', 'B')]);
  assert.deepEqual(e.chapters[0].copies.map((c) => c.group), ['B', 'A']);
});
test('gaps are filled from the other language, in order; a copy that only links elsewhere is left out', () => {
  const eds = S.toEditions([copy('1', 'es', 'A'), copy('3', 'es', 'A', 'https://x'), copy('10', 'es', 'A'), copy('2', 'en', 'B'), copy('3', 'en', 'B')]);
  const all = S.merge(eds, 0);
  assert.deepEqual(all.map((c) => c.key), ['1', '2', '3', '10']);
  assert.deepEqual(all[2].copies.map((c) => c.lang), ['en']);
});
test('chapters that only open elsewhere are not listed', () => {
  const eds = S.toEditions([copy('1', 'en', 'Official', 'https://x'), copy('2', 'en', 'Official', 'https://x'), copy('1', 'es', 'A')]);
  assert.deepEqual(eds.map((e) => e.id), ['es']);
});
test('a title goes by its English name', () => {
  const t = S.mdTitle({ id: 'x', attributes: { title: { 'ko-ro': 'Na Honjaman Level-Up' }, altTitles: [{ ko: '나' }, { en: 'Solo Leveling' }], originalLanguage: 'ko' } });
  assert.deepEqual([t.name, t.kind], ['Solo Leveling', 'Manhwa']);
});
test('every filter reaches MangaDex', () => {
  const p = params(S.mdSearchUrl({ text: 'a b', genres: ['g1', 'g2'], author: { id: 'w' }, origin: 'zh', lang: 'es', year: 2019, status: 'hiatus', sort: '' }, 2));
  assert.equal(p.get('title'), 'a b');
  assert.deepEqual(p.getAll('includedTags[]'), ['g1', 'g2']);
  assert.equal(p.get('authorOrArtist'), 'w');
  assert.deepEqual(p.getAll('originalLanguage[]'), ['zh', 'zh-hk']);
  assert.deepEqual(p.getAll('availableTranslatedLanguage[]'), ['es-la', 'es']);
  assert.equal(p.get('year'), '2019');
  assert.deepEqual(p.getAll('status[]'), ['hiatus']);
  assert.equal(p.get('offset'), '48');
});
test('only Spanish and English, only safe ratings, whatever is picked', () => {
  const p = params(S.mdSearchUrl({}, 0));
  assert.deepEqual(p.getAll('availableTranslatedLanguage[]'), ['es-la', 'es', 'en']);
  assert.deepEqual(p.getAll('contentRating[]'), ['safe', 'suggestive']);
});
test('the Archive is only asked for what is marked public domain', () => {
  const q = S.iaQuery({ text: 'x) OR (y', genres: ['horror'], author: { name: 'Matt "Baker"' }, year: 1948 });
  assert.match(q, /licenseurl:\*publicdomain\*/);
  assert.match(q, /year:\[1890 TO 1963\]/);
  assert.match(q, /title:\("x" AND "OR" AND "y"\)/);
  assert.match(q, /creator:"Matt  Baker"/);
  assert.match(q, /year:1948/);
});
test('a chapter kept on the phone is read from there first, and is there when no service answers', () => {
  const kept = [{ key: '2', num: '2', name: '', copy: { src: 'off', id: 'k' } }], list = S.merge(S.toEditions([copy('1', 'es', 'A'), copy('2', 'es', 'A'), copy('3', 'es', 'A')]), 0);
  assert.deepEqual(S.withKept(list, kept)[1].copies.map((c) => c.src), ['off', 'md']);
  assert.deepEqual(S.withKept([list[0], list[2]], kept).map((c) => c.key), ['1', '2', '3']);
  assert.deepEqual(S.withKept([], kept).map((c) => c.key), ['2']);
});
test('a name is close to another by meaning, in Spanish or English, and despite a slip', () => {
  for (const x of ['Beautiful New World', 'Maravilloso nuevo mundo', 'brave new wrold']) assert.equal(S.alike(x, 'A Wonderful New World'), 1, x);
  assert.equal(S.alike('Solo Levelling', 'Solo Leveling'), 1);
  assert.ok(S.alike('Beautiful New World', 'New Game') < 0.66);
  assert.ok(S.alike('One Piece', 'One Punch Man') < 0.66);
});
test('a title is known to read here by its newest chapter, else by asking for one that does', async () => {
  const had = globalThis.fetch, asked = [], say = (o) => ({ status: 200, text: async () => JSON.stringify(o) });
  const chapter = (id, lang, link) => ({ id, attributes: { chapter: '1', translatedLanguage: lang, externalUrl: link || null }, relationships: [] });
  globalThis.fetch = async (url) => { asked.push(url); return url.includes('/chapter?') ? say({ data: [chapter('a', 'en'), chapter('b', 'en', 'https://x'), chapter('c', 'fr')] }) : say({ total: url.includes('/manga/2/') ? 0 : 3, data: [] }); };
  try {
    const t = (id, last, more) => ({ id: 'md:' + id, src: 'md', last, ...more }), all = [t('1', 'a'), t('2', 'b'), t('3', 'c'), t('4', '', { elsewhere: 'Only in Italian' }), { id: 'pc:1', src: 'pc' }];
    assert.deepEqual(await S.sure(all), [true, null, null, false, true]);
    assert.deepEqual([await S.here(all[1]), await S.here(all[2])], [false, true]);
    assert.ok(asked[1].includes('includeExternalUrl=0')); assert.equal(asked.length, 3);
    assert.deepEqual(await S.sure(all), [true, false, true, false, true]); assert.equal(asked.length, 3);
  } finally { globalThis.fetch = had; }
});
test('Pepper&Carrot answers to its name and its author, and to nothing else', () => {
  for (const text of ['Pepper&Carrot', 'pepper and carrot', 'peper', 'David Revoy']) assert.ok(S.pepperFits({ text }), text);
  for (const q of [{}, { text: 'one' }, { text: 'red pepper' }, { text: 'pepper', adult: 'only' }, { origin: 'ja' }, { text: '!!', origin: 'fr' }]) assert.ok(!S.pepperFits(q), JSON.stringify(q));
  assert.ok(S.pepperFits({ origin: 'fr' }));
});
test('the chapters a list lacks are told, halves and unnumbered ones aside', () => {
  const list = (...n) => n.map((num) => ({ num }));
  assert.deepEqual(S.missing(list('1', '2', '2.5', '4', '8', null)), ['3', '5 to 7']);
  assert.deepEqual(S.missing(list('3', '0')), ['1 to 2']);
  assert.deepEqual(S.missing(list('1', '1.5', '2')), []);
  assert.deepEqual(S.missing([]), []);
});
test('a blocked group’s copies go, joint ones too, and every group stays listed', () => {
  global.Store = { prefs: () => ({ blocked: [{ id: 'b', name: 'B' }] }) };
  const by = (num, ...ids) => ({ ...copy(num, 'es', ids.join()), groups: ids.map((id) => ({ id, name: id.toUpperCase() })) });
  const { copies, groups } = S.unblocked([by('1', 'a'), by('2', 'a', 'b'), by('3', 'b'), copy('4', 'es', 'none')]);
  assert.deepEqual(copies.map((c) => c.num), ['1', '4']);
  assert.deepEqual(groups.map((g) => [g.id, g.n]), [['a', 2], ['b', 2]]);
});
test('lists, bookmarks and blocked groups come back with a backup; broken entries don’t', () => {
  const kept = {}; global.localStorage = { getItem: (k) => kept[k] || null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => delete kept[k] };
  const load = () => { delete require.cache[require.resolve('../js/store.js')]; const m = require('../js/store.js'); return m && m.backup ? m : global.Store; };
  const t = { id: 'md:1', src: 'md', name: 'One', authors: [], genres: [], langs: [] }; let s = load();
  s.toggleFavourite(t); s.setList('md:1', ' rainy days '); s.toggleMark(t, { key: '2', num: '2', name: '' }, 4); s.toggleBlocked({ id: 'g', name: 'G' });
  const file = JSON.parse(s.backup()); for (const k of Object.keys(kept)) delete kept[k];
  file.marks['md:9'] = { title: null, pages: 'x' }; file.lists.push(7);
  s = load(); assert.deepEqual(s.marks(), []); s.restore(JSON.stringify(file));
  assert.equal(s.listOf('md:1'), 'rainy days'); assert.ok(s.isMarked('md:1', '2', 4)); assert.equal(s.marks().length, 1); assert.deepEqual(s.blocked(), [{ id: 'g', name: 'G' }]); assert.equal(s.lists().length, 4);
});
test('tags are included or left out as on MangaDex, and what is never listed stays out whatever is picked', () => {
  const p = params(S.mdSearchUrl({ genres: ['a', 'b'], without: ['c'], any: true, demo: 'josei', sort: 'rating' }, 0));
  assert.deepEqual([p.getAll('includedTags[]'), p.get('includedTagsMode'), p.get('excludedTagsMode'), p.getAll('publicationDemographic[]'), p.get('order[rating]')], [['a', 'b'], 'OR', 'OR', ['josei'], 'desc']);
  assert.deepEqual(p.getAll('excludedTags[]'), ['2d1f5d56-a1e5-4d0d-a961-2193588b08ec', 'ddefd648-5140-4e5f-ba18-4eca4071d19b', 'c']);
  assert.match(S.iaQuery({ genres: ['horror', 'crime'], any: true, without: ['war'] }), /\(subject:"horror" OR subject:"crime"\) AND NOT subject:"war"/);
});
test('similar titles: rarer tags and a like description come first; itself and its own editions stay out', () => {
  const t = (id, name, genres, about, more) => ({ id, name, genres, about, authors: [], names: [name], ids: {}, origin: 'Japan', ...more });
  const one = t('1', 'Quiet Kitchen', ['Comedy', 'Cooking'], 'A chef opens a small restaurant by the harbour');
  const all = S.rank(one, [one, t('2', 'Loud Fists', ['Comedy'], 'Two rivals fight'), t('3', 'Harbour Table', ['Comedy', 'Cooking'], 'A chef and her restaurant'), t('4', 'Quiet Kitchen (Colored)', ['Comedy', 'Cooking'], 'A chef opens a small restaurant'), t('5', 'Knives', ['Drama', 'Cooking'], 'War of cooks'), t('6', 'Far Away', ['Mecha'], 'Robots')]);
  assert.equal(all[0].id, '3'); assert.equal(all[0].why, 'Cooking, Comedy');
  assert.ok(all.findIndex((x) => x.id === '5') < all.findIndex((x) => x.id === '2')); assert.ok(!all.some((x) => ['1', '4', '6'].includes(x.id)));
});

test('MangaBaka’s record: its score out of ten, names in Spanish, English and as written at home', () => {
  const m = { title: 'Attack on Titan', native_title: '進撃の巨人', romanized_title: 'Shingeki no Kyojin', original_language: 'ja', rating: 84.9, total_chapters: '141', description: 'Walls.\n\n(Source: Someone)',
    titles: [{ language: 'fr', title: 'L’Attaque des Titans' }, { language: 'en', title: 'AoT' }, { language: 'es-la', title: 'Ataque a los titanes' }, { language: 'ja', title: '進撃の巨人' }] };
  assert.deepEqual(S.bakaFacts(m), { score: 8.49, chapters: 141, names: ['Ataque a los titanes', 'AoT', '進撃の巨人', 'Shingeki no Kyojin'], about: 'Walls.' });
  assert.deepEqual(S.bakaFacts({ title: 'x' }), { score: null, chapters: null, names: [], about: '' });
});
test('an Archive item’s name tells its series and number, however it is written', () => {
  const of = (n) => { const x = S.issueOf(n); return [x.series, x.num]; };
  for (const [name, series, num] of [['Phantom Lady 17', 'Phantom Lady', '17'], ['Phantom Lady #017', 'Phantom Lady', '17'], ['Forbidden_Worlds_number_12', 'Forbidden Worlds', '12'], ['ATOMIC SPY CASES, Vol. 1, No. 1 - 1950', 'ATOMIC SPY CASES', '1'],
    ['Tom Corbett, Space Cadet v02n01 [1955-05/06]', 'Tom Corbett, Space Cadet', '1'], ['Sad_Sack_Comics_Volume_1_37_', 'Sad Sack Comics', '37'], ['Four Color #20 (Barney Baxter) (Dell) [1943]', 'Four Color', '20'], ['ATOMIC WAR! No. 2 - Comic Book, 1952', 'ATOMIC WAR!', '2'],
    ['Abbott And Costello N° 2 1948', 'Abbott And Costello', '2'], ['Forbidden_Worlds_25_to_32_', 'Forbidden Worlds', null], ['Jo_Jo_Congo_King_10_11_12_', 'Jo Jo Congo King', null], ['Rocket To The Moon (Avon, 1951)', 'Rocket To The Moon', null]]) assert.deepEqual(of(name), [series, num], name);
});
test('a comic is only told about when its series is sure', () => {
  const v = (name, year, count = 1) => ({ name, year, count }), pick = (name, year, all) => (S.itsSeries({ year }, S.issueOf(name), all) || {}).year;
  const all = [v('Phantom Lady', 1994), v('Phantom Lady', 1947), v('Phantom Lady', 1941), v('The Phantom Lady Returns', 1948)];
  assert.equal(pick('Phantom Lady 17', 1948, all), 1947); assert.equal(pick('Phantom Lady 17', 1930, all), undefined); assert.equal(pick('Phantom Lady 17', null, all), undefined);
  assert.equal(pick('Bambi', 1928, [v('Bambi', 1920)]), undefined); assert.equal(pick('Atom-Age Combat', 1952, [v('Atom Age Combat', 1952)]), 1952); assert.equal(pick('The 3', 1950, [v('Comics', 1940)]), undefined);
});
