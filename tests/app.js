/*
 * The whole app in a browser, its services played by this file: node tests/app.js [folder for screenshots]
 * HALF=1, 2 or 3 runs only that part, so all can run at once.
 * Needs Playwright.
 */
const { chromium } = require('playwright');
const assert = require('node:assert');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };
const svg = (w, h, words, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${c}"/><rect x="${w * .06}" y="${h * .05}" width="${w * .88}" height="${h * .4}" fill="none" stroke="#fff" stroke-width="4"/><rect x="${w * .06}" y="${h * .5}" width="${w * .4}" height="${h * .42}" fill="none" stroke="#fff" stroke-width="4"/><text x="50%" y="30%" fill="#fff" font-size="${w / 9}" text-anchor="middle">${words}</text></svg>`;
const COLOURS = ['#45566D', '#6F5D44', '#476767', '#755665', '#536752', '#604541'];
const names = ['The Paper Lantern', 'Night Ferry', 'Salt & Iron', 'A Very Long Name for a Story About a Lighthouse Keeper', 'Glass Garden', 'Third Moon'];
const manga = (n) => ({ id: 'm' + n, relationships: [{ type: 'cover_art', id: 'c', attributes: { fileName: 'c.jpg' } }, { type: 'author', id: 'a1', attributes: { name: 'Mika Orimoto' } }, { type: 'artist', id: 'a1', attributes: { name: 'Mika Orimoto' } }],
  attributes: { title: { en: names[n % 6] }, description: { en: 'A keeper finds a letter in the lamp. **Every night** it says something new.<img src=x onerror=window.hacked=1>\n\n---\n[Links](http://x)' }, originalLanguage: ['ja', 'ko', 'zh'][n % 3], year: 2015 + n % 8, status: ['ongoing', 'hiatus', 'completed'][n % 3], availableTranslatedLanguages: ['es-la', 'en', 'fr'], links: { al: '1', mal: '2' }, latestUploadedChapter: 'l' + n,
    tags: [{ attributes: { name: { en: 'Drama' }, group: 'genre' } }, { attributes: { name: { en: 'Mystery' }, group: 'genre' } }] } });
const ch = (num, lang, group, link) => ({ id: `${num}-${lang}-${group}`, attributes: { chapter: num, title: num === '1' ? 'The lamp' : '', translatedLanguage: lang, pages: 6, publishAt: '2024-03-02T00:00:00Z', externalUrl: link || null }, relationships: [{ type: 'scanlation_group', id: 'g-' + group.toLowerCase(), attributes: { name: group } }] });
const feed = [ch('1', 'es-la', 'Faro'), ch('1', 'es', 'Otro'), ch('2', 'es-la', 'Faro'), ch('3', 'es-la', 'Faro'), ch('4', 'es-la', 'Faro'), ch('1', 'en', 'Keepers'), ch('5', 'en', 'Keepers'), ch('6', 'en', 'Official', 'https://mangaplus.example/6')];

(async () => {
  const server = http.createServer((q, r) => { if (q.url.startsWith('/kept/')) { r.writeHead(200, { 'content-type': 'image/svg+xml' }); return r.end(svg(800, 1200, 'Kept', '#536752')); } const f = path.join(ROOT, q.url.split('?')[0].slice(1) || 'index.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(d); }); }).listen(0);
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 400, height: 860 }, hasTouch: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(8000);
  const asked = [], errors = [];
  let deadGroup = '', baka = false, anilistDown = true, offline = false, tagsDown = false, slow = 0, late = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e.stack); });
  await page.route(/^https:/, async (route) => {
    if (slow) await new Promise((go) => setTimeout(go, slow));
    const u = new URL(route.request().url()), json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    const pic = (w, h, t, k) => route.fulfill({ contentType: 'image/svg+xml', body: svg(w, h, t, COLOURS[k % 6]) });
    if (offline) return route.abort();
    asked.push(u.href);
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (u.host === 'uploads.mangadex.org') return pic(256, 384, '', +u.pathname.match(/m(\d+)/)[1]);
    if (u.pathname === '/manga/tag') return json({ data: [{ id: 't1', attributes: { name: { en: 'Drama' }, group: 'genre' } }, { id: 't2', attributes: { name: { en: 'Mystery' }, group: 'genre' } }, { id: 't3', attributes: { name: { en: 'Gore' }, group: 'content' } }, { id: '2d1f5d56-a1e5-4d0d-a961-2193588b08ec', attributes: { name: { en: 'Loli' }, group: 'theme' } },
      ...['Action', 'Adventure', 'Comedy', 'Crime', 'Fantasy', 'Historical', 'Isekai', 'Romance'].map((n) => ({ id: 'g' + n, attributes: { name: { en: n }, group: 'genre' } })), { id: 'f1', attributes: { name: { en: 'Long Strip' }, group: 'format' } }, { id: 'h1', attributes: { name: { en: 'Time Travel' }, group: 'theme' } }] });
    if (u.pathname === '/manga' && u.searchParams.getAll('contentRating[]').includes('erotica')) {
      // 0 and 1 are set in a school, 2 is one AniList knows better, 3 is plain
      return json({ total: 4, data: [0, 1, 2, 3].map((n) => { const m = manga(n); m.attributes.contentRating = 'erotica'; m.attributes.links = { al: String(100 + n) }; if (n < 2) m.attributes.tags.push({ id: 'caaa44eb-cd40-4177-b930-79d3ef2afe87', attributes: { name: { en: 'School Life' }, group: 'theme' } }); return m; }) });
    }
    if (u.pathname === '/0_sources/episodes.json') return json([{ name: 'ep01_Potion-of-Flight', total_pages: 3, translated_languages: ['en', 'es', 'mx'] }, { name: 'ep04_Stroke-of-genius', total_pages: 5, translated_languages: ['en', 'es'] }]);
    if (u.host === 'www.peppercarrot.com') return pic(800, 1100, '', 3);
    if (u.pathname === '/chapter') return json({ data: u.searchParams.getAll('ids[]').map((id) => ({ ...ch('9', 'en', 'Keepers', id === 'l21' || id === 'l22' ? 'https://mangaplus.shueisha.co.jp/viewer/1' : ''), id })) });
    if (u.searchParams.has('ids[]')) return json({ total: 3, data: u.searchParams.getAll('ids[]').reverse().map((id) => { const m = manga(+id.slice(1)); return m; }) });
    if (u.pathname.endsWith('/feed') && u.searchParams.get('limit') === '1') return json({ total: u.pathname.includes('/m21/') ? 0 : 3, data: [] }); // 21 only links elsewhere
    if (/^\/manga\/m9\d\/feed/.test(u.pathname)) return json({ total: 3, data: [ch('1', 'en', 'Official', 'https://mangaplus.shueisha.co.jp/viewer/8'), ch('2', 'en', 'Official', 'https://mangaplus.shueisha.co.jp/viewer/9'), ch('1', 'es', 'Official', 'https://mangaplus.shueisha.co.jp/viewer/7')] });
    if (u.host === 'api.mangabaka.org') {
      const m = { title: 'Brave New World', native_title: '멋진 신세계', original_language: 'ko', type: 'manhwa', state: 'active', rating: 86.4, total_chapters: '262', year: 2016, authors: ['Mika Orimoto'], titles: [{ language: 'es', title: 'Un mundo feliz' }, { language: 'fr', title: 'Le Meilleur des mondes' }] };
      return !baka ? json({ status: 404 }, 404) : u.pathname.startsWith('/v1/source/') ? json({ data: { series: [m] } }) : json({ data: /mundo feliz/.test(u.searchParams.get('q')) ? [m] : [] });
    }
    if (u.host === 'api.mangaupdates.com') return json({ results: /seguidoras/.test(route.request().postData()) ? [{ hit_title: 'El faro y sus discípulas', record: { title: 'The Lighthouse Choir (SOMEONE)' } }, { hit_title: 'Algo muy distinto', record: { title: 'Else' } }] : [] });
    if (u.pathname === '/manga' && u.searchParams.get('title') === 'The Lighthouse Choir') {
      const m = manga(5); m.id = 'm55'; m.attributes.title = { en: 'The lighthouse choir' }; m.attributes.availableTranslatedLanguages = ['it']; m.attributes.links = { engtl: 'https://toomics.example.com/en/7', raw: 'https://raw.example/7' };
      return json(u.searchParams.has('hasAvailableChapters') ? { total: 0, data: [] } : { total: 1, data: [m] });
    }
    if (u.pathname.startsWith('/manga/m55/feed')) return json({ total: 0, data: [] });
    if (/seguidoras|faro|lighthouse/i.test(u.searchParams.get('title') || '')) return json({ total: 0, data: [] });
    if (u.pathname === '/manga' && /world/i.test(u.searchParams.get('title') || '')) { // found by "new world" alone
      const m = manga(1); m.attributes.title = { en: 'Brave New World' }; m.attributes.altTitles = [{ ko: '멋진 신세계' }, { en: 'A Wonderful New World' }, { es: 'Otro mundo' }];
      return json(u.searchParams.get('title') === 'new world' ? { total: 1, data: [m] } : { total: 0, data: [] });
    }
    if (u.pathname === '/manga') { const o = +u.searchParams.get('offset'); return json({ total: 60, data: Array.from({ length: Math.min(24, 60 - o) }, (_, i) => manga(o + i)) }); }
    if (u.searchParams.has('publishAtSince')) return json({ total: late.length, data: late });
    if (u.pathname.endsWith('/feed')) return json({ total: feed.length, data: feed });
    if (/^\/manga\/m\d+$/.test(u.pathname)) return json({ data: manga(+u.pathname.slice(8)) });
    if (u.pathname === '/author') return json({ data: [{ id: 'a1', attributes: { name: 'Mika Orimoto' } }] });
    if (u.pathname.startsWith('/at-home/')) { const id = decodeURIComponent(u.pathname.split('/').pop()); return json({ baseUrl: 'https://node.mangadex.network', chapter: { hash: id, data: [0, 1, 2, 3, 4, 5].map((n) => n + '.png'), dataSaver: [0, 1, 2, 3, 4, 5].map((n) => n + '.png') } }); }
    if (u.host === 'node.mangadex.network') { if (deadGroup && u.pathname.includes(deadGroup)) return route.fulfill({ status: 500 }); const n = +u.pathname.match(/(\d)\.png/)[1]; return pic(800, 1200, 'Page ' + (n + 1), n); }
    if (u.host === 'graphql.anilist.co' && /recommendations/.test(route.request().postData())) {
      const one = (name, more) => ({ mediaRecommendation: { type: 'MANGA', format: 'MANGA', isAdult: false, title: { english: name }, coverImage: { large: 'https://uploads.mangadex.org/covers/m1/c.jpg' }, tags: [], ...more } });
      return json({ data: { Media: { recommendations: { nodes: [one('Harbour Bells'), one('Grown'  , { isAdult: true }), one('Barred', { tags: [{ name: 'Loli' }] }), one('A novel', { format: 'NOVEL' }), { mediaRecommendation: null }] } } } });
    }
    if (u.host === 'graphql.anilist.co' && /id_in/.test(route.request().postData())) return tagsDown ? json({}, 500) : json({ data: { Page: { media: [{ id: 100, tags: [{ name: 'College' }] }, { id: 101, tags: [{ name: 'College' }, { name: 'School' }] }, { id: 102, tags: [{ name: 'Primarily Teen Cast' }] }, { id: 103, tags: [] }] } } });
    if (u.host === 'graphql.anilist.co') return anilistDown ? json({}, 500) : json({ data: { Media: { averageScore: 81, chapters: 40, externalLinks: [{ site: 'Manga Plus', url: 'https://mangaplus.example', language: 'Spanish', type: 'STREAMING' }, { site: 'Raw', url: 'https://raw.example', language: 'Japanese', type: 'STREAMING' }] } } });
    if (u.host === 'api.jikan.moe') return json({ data: { score: 7.9, chapters: 41 } });
    if (u.pathname === '/advancedsearch.php') return json({ response: { numFound: 2, docs: [{ identifier: 'pl17', title: 'Phantom Lady 17', creator: 'Matt Baker', year: 1948, subject: 'comics;crime' }, { identifier: 'pl17b', title: 'Phantom Lady #017', year: 1948 }] } });
    if (u.pathname.startsWith('/metadata/')) return json({ metadata: { identifier: u.pathname.split('/').pop(), title: 'Phantom Lady 17', creator: 'Matt Baker', year: 1948, subject: 'comics;crime' }, files: [{ name: 'issue_jp2.zip', filecount: u.pathname.endsWith('pl17b') ? '36' : '4' }] });
    if (u.host === 'comicvine.gamespot.com' && u.pathname.startsWith('/api/')) {
      if (u.searchParams.get('api_key') !== 'right') return json({ error: 'Invalid API Key', status_code: 100, results: [] }, 401);
      const image = (n) => ({ medium_url: `https://uploads.mangadex.org/covers/m${n}/issue.jpg` });
      if (u.pathname === '/api/issues/') return json({ status_code: 1, results: [{ id: 9, description: '<p>The lady finds a map.</p><h4>List of covers and their creators:</h4><table><tr><td>Someone</td></tr></table>', image: image(4) }] });
      return json({ status_code: 1, results: [['Phantom Lady', 1994, 2], ['Phantom Lady', 1947, 11], ['Phantom Lady Returns', 1948, 5]].map(([name, start_year, count_of_issues], id) => ({ id, name, start_year, count_of_issues, deck: 'A series.', publisher: { name: 'Example Comics' }, image: image(id) })) });
    }
    if (u.host === 'archive.org') return pic(700, 1000, '', 2);
    return route.fulfill({ status: 404 });
  });
  const last = (part) => decodeURIComponent(asked.filter((u) => u.includes(part)).pop() || '');
  const shot = async (n) => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const text = (s) => page.locator(s).first().innerText();
  const foot = () => page.locator('.r-line .fig').innerText();
  const until = (f, x) => page.waitForFunction(f, x);
  const told = () => page.evaluate(() => document.querySelector('.r-foot .detail').textContent);
  /** Opens the reader's card, if it is shut. */
  const more = async () => { if (!(await page.locator('#reader.more').count())) await page.click('.r-grip'); };
  /** How pages turn: 0 to the right, 1 to the left, 2 down. */
  const turn = async (n) => { await more(); await page.click(`#reader .seg button >> nth=${n}`); };
  const shelf = async (name) => { await mine('Shelves'); await page.locator('.album').filter({ hasText: name }).click(); };
  /** One of My list's parts. */
  const mine = async (name) => { await page.click('.tabbar >> text=My list'); await page.click(`#page-favourites .seg.lead >> text=${name}`); };
  /** Opens an American comic, saved from when the catalog had them. */
  const american = async () => {
    await page.evaluate(async () => { const t = (await Sources.search({ genres: [], origin: 'us' }, 0)).items[0]; if (!Store.isFavourite(t.id)) Store.toggleFavourite(t); });
    await mine('Saved'); await page.click('#page-favourites [data-open="ia:pl17"]');
  };
  const unsave = () => page.evaluate(() => { Store.toggleFavourite({ id: 'ia:pl17' }); });
  let second = false;
  const step = async (name, f, part) => { if (process.env.HALF && process.env.HALF !== (part || (second ? '2' : '1'))) return; const at = Date.now(); await f(); console.log(`ok  ${name} (${((Date.now() - at) / 1000).toFixed(1)} s)`); };

  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await step('the catalog lists titles and goes on as you scroll', async () => {
    await page.waitForSelector('.cover');
    await until(() => document.querySelectorAll('.cover').length === 23); // the 22nd only links to its publisher
    await until(() => document.querySelectorAll('.kind img.in').length === 4); await shot('catalog'); assert.equal(await page.locator('[data-open="md:m21"]').count(), 0); assert.equal(await page.getAttribute('.cover:last-child', 'data-open'), 'md:m22'); // asked for on its own, so last
    await page.evaluate(() => scrollTo(0, 1e6)); await until(() => document.querySelectorAll('.cover').length === 47);
    await page.evaluate(() => scrollTo(0, 1e6)); await until(() => document.querySelectorAll('.cover').length === 59);
    await page.evaluate(() => scrollTo(0, 0));
  });
  await step('search by title, genre, author, origin, language, year and status', async () => {
    await page.fill('#find', 'lantern'); await page.waitForTimeout(1000);
    assert.match(last('/manga?'), /title=lantern/);
    await page.click('[data-act="filters"]');
    await page.click('[data-pick="tags"]'); await page.waitForSelector('.tag-row .sign'); assert.equal(await page.locator('.tag-row').count(), 10); assert.equal(await page.locator('#tag-mode').isVisible(), false); assert.equal(await page.locator('#tag-often .tag').count(), 0);
    const sign = (words) => page.click(`.sign[aria-label="${words}"]`);
    const tall = () => page.evaluate(() => document.querySelector('.dialog').offsetHeight), was = await tall(); await sign('Include Mystery'); await sign('Include Drama'); assert.ok(Math.abs(await tall() - was) <= 1 && was < 860 * 0.9); await page.click('#tag-mode button >> nth=1'); await sign('Leave out Crime'); await sign('Leave out Crime'); assert.equal(await page.locator('.sign.on').count(), 2);
    await sign('Leave out Drama'); assert.equal(await page.locator('#tag-mode').isVisible(), false); await sign('Include Drama'); assert.equal(await page.locator('.sign.on').count(), 2, 'one or the other, never both');
    await page.click('#tag-groups >> text=Theme'); assert.doesNotMatch(await text('#tag-list'), /Loli/i); assert.match(await text('#tag-list'), /Time Travel/); await page.fill('#tag-find', 'lol'); assert.match(await text('#tag-list'), /No tag/);
    await page.fill('#tag-find', 'gor'); assert.match(await text('#tag-list'), /Gore\s*Content/); await sign('Leave out Gore'); await page.fill('#tag-find', ''); await page.click('#tag-groups >> text=Genre'); assert.equal(await text('#tag-sum'), 'With Mystery and Drama, without Gore'); await page.waitForTimeout(500); await shot('genre'); await page.click('[data-row="done"]');
    assert.deepEqual(await page.locator('#picked .tag').allInnerTexts(), ['MYSTERY', 'DRAMA', 'NOT GORE']); await page.waitForTimeout(500);
    assert.ok(last('/manga?').includes('includedTagsMode=OR')); assert.ok(last('/manga?').includes('excludedTags[]=t3')); assert.ok(last('/manga?').includes('2d1f5d56-a1e5-4d0d-a961-2193588b08ec'));
    await page.click('[data-pick="tags"]'); await page.waitForSelector('#tag-often .tag'); assert.equal(await page.locator('#tag-often .tag.in').count(), 2); await page.click('#tag-often >> text=Drama'); assert.equal(await page.locator('#tag-often .tag.in').count(), 1); await page.waitForTimeout(500); await shot('often'); await page.click('[data-row="done"]');
    assert.deepEqual(await page.locator('#picked .tag').allInnerTexts(), ['MYSTERY', 'NOT GORE']);
    await page.click('[data-pick="demo"]'); await page.click('.dialog >> text=Seinen'); await page.waitForTimeout(500); assert.ok(last('/manga?').includes('publicationDemographic[]=seinen')); await page.click('[data-untag="demo"]'); assert.equal(await page.locator('#picked .tag').count(), 2);
    await page.click('[data-pick="author"]'); await page.fill('#who', 'mika'); await page.click('#who-list .row');
    await page.click('[data-pick="origin"]'); await page.click('.dialog >> text=South Korea');
    await page.click('[data-pick="lang"]'); await page.click('.dialog >> text=Spanish');
    await page.click('[data-pick="year"]'); await page.fill('#year', '20'); await page.click('.dialog .lit'); assert.match(await text('#year-note'), /four digits/); await page.fill('#year', '2018'); await page.click('.dialog .lit');
    await page.click('[data-pick="status"]'); await page.click('.dialog >> text=On hiatus');
    await page.waitForTimeout(1800);
    for (const x of ['includedTags[]=t2', 'authorOrArtist=a1', 'originalLanguage[]=ko', 'availableTranslatedLanguage[]=es', 'year=2018', 'status[]=hiatus']) assert.ok(last('/manga?').includes(x), x);
    await shot('search');
    await page.click('[data-act="clear"]'); await page.fill('#find', ''); await page.waitForTimeout(900); await page.click('[data-act="filters"]');
  });
  await step('a title: the edition with most chapters first, its gaps filled, info from the next service', async () => {
    await page.click('.cover >> nth=0'); await page.waitForSelector('[data-chapter]');
    assert.match(await text('#title .seg button[aria-pressed="true"]'), /spanish · 4/i);
    assert.equal(await page.locator('[data-chapter]').count(), 5); // the sixth only links elsewhere
    await page.waitForSelector('#title .score[aria-label="7.9 of 10"]'); assert.deepEqual(await page.$$eval('.score i', (l) => [l.length, l[6].style.cssText, l[7].style.cssText, l[8].style.cssText].map((x) => String(x).replace(/[^\d]/g, ''))), ['10', '100', '90', '0']);
    assert.equal(await page.evaluate(() => window.hacked), undefined);
    await page.click('[data-act="star"]'); await shot('title');
  });
  await step('right to left, page by page', async () => {
    await page.click('[data-act="read"]'); await until(() => document.querySelector('.sheet.ok'));
    assert.equal(await page.locator('.pages').getAttribute('dir'), 'rtl');
    assert.equal(await foot(), '1 / 6'); await shot('reader');
    await page.mouse.click(40, 430); await page.waitForTimeout(1100); assert.equal(await foot(), '2 / 6');
    await page.mouse.click(360, 430); await page.waitForTimeout(1100); assert.equal(await foot(), '1 / 6');
  });
  await step('the card opens and shuts: by its handle, its title, a swipe', async () => {
    const isOpen = () => page.locator('.r-more').isVisible(), swipe = async (by) => { const b = await page.locator('.r-words').boundingBox(); await page.mouse.move(200, b.y + 20); await page.mouse.down(); await page.mouse.move(200, b.y + 20 + by, { steps: 4 }); await page.mouse.up(); };
    assert.equal(await isOpen(), false); await page.click('.r-grip'); assert.equal(await isOpen(), true); await shot('reader-open'); await page.click('.r-words'); assert.equal(await isOpen(), false);
    await swipe(-60); assert.equal(await isOpen(), true); await swipe(10); assert.equal(await isOpen(), false, 'a short drag is a tap'); await swipe(-60); await swipe(60); assert.equal(await isOpen(), false);
    const away = () => page.locator('#reader.quiet.slid').count(), hint = page.locator('.r-hint'); assert.equal(await hint.isVisible(), false);
    await swipe(60); await page.waitForTimeout(500); assert.equal(await away(), 1); assert.equal(await page.locator('.r-foot').isVisible(), false); assert.equal(await page.locator('.r-top').isVisible(), false); assert.equal(await hint.isVisible(), true); await shot('reader-away');
    await hint.click(); await page.waitForTimeout(500); assert.equal(await away(), 0); assert.equal(await page.locator('.r-foot').isVisible(), true); assert.equal(await isOpen(), false);
    await swipe(60); await page.waitForTimeout(500); const h = await hint.boundingBox(); await page.mouse.move(200, h.y + 15); await page.mouse.down(); await page.mouse.move(200, h.y - 60, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(500); assert.equal(await away(), 0); assert.equal(await page.locator('.r-foot').isVisible(), true);
  });
  await step('left to right, then top to bottom, on the same page', async () => {
    await turn(0);
    await page.mouse.click(360, 430); await page.waitForTimeout(1100); assert.equal(await foot(), '2 / 6');
    await turn(2); await page.waitForTimeout(500); assert.equal(await foot(), '2 / 6');
    await page.evaluate(() => { const p = document.querySelector('.pages'); p.scrollTop += 1300; }); await page.waitForTimeout(500);
    assert.ok(parseInt(await foot(), 10) > 2); await shot('reader-down');
    await page.mouse.click(200, 400); await page.waitForTimeout(400); assert.ok(await page.locator('#reader.quiet').count());
    await page.mouse.click(200, 400); await page.waitForTimeout(400);
  });
  await step('a double tap zooms a page, another puts it back', async () => {
    await turn(0); await page.waitForTimeout(400);
    await page.mouse.dblclick(200, 400); await page.waitForTimeout(200); assert.ok(await page.locator('.sheet.zoom').count());
    assert.ok(await page.evaluate(() => document.querySelector('.sheet.zoom img').clientWidth > 800));
    await page.waitForTimeout(400); await page.mouse.dblclick(200, 400); await page.waitForTimeout(200); assert.equal(await page.locator('.sheet.zoom').count(), 0);
  });
  await step('the end leads to the next chapter; the next gap is read in the other language', async () => {
    await page.click('.r-foot [data-r="next"]'); await page.waitForTimeout(700); assert.match(await told(), /Chapter 2/);
    for (let i = 0; i < 3; i++) { await page.click('.r-foot [data-r="next"]'); await page.waitForTimeout(700); }
    assert.match(await told(), /Chapter 5 · English/);
    assert.ok(await page.locator('.r-foot [data-r="next"]').isDisabled(), 'chapter 6 only opens elsewhere, so it is not there');
    await page.click('.r-top [data-r="close"]');
  });
  await step('a copy that fails gives way to its backup', async () => {
    deadGroup = 'Faro';
    await page.reload(); // or the pictures already seen would still show
    await page.click('.cover >> nth=0'); await page.waitForSelector('[data-chapter]');
    await page.click('[data-chapter="0"]'); await until(() => document.querySelector('.sheet.ok'));
    assert.match(await told(), /Chapter 1 · Spanish/); assert.equal(await page.evaluate(() => document.querySelector('.r-by').textContent), 'By Otro');
    deadGroup = ''; assert.equal(await page.evaluate(() => Komiku.back()), true); assert.equal(await page.evaluate(() => Komiku.back()), true);
  });
  await step('favourites and where you left off', async () => {
    await mine('Saved'); assert.equal(await page.locator('#page-favourites .cover').count(), 1); await shot('favourites');
    await mine('Reading'); assert.match(await text('#page-favourites'), /Today[^]*Chapter 1 · page 1 of 6/i); assert.ok(await page.evaluate(() => { const p = document.querySelector('#page-favourites .pic').getBoundingClientRect(), n = document.querySelector('#page-favourites .name').getBoundingClientRect(); return p.width === 84 && Math.abs(n.left - (p.right + p.left + 16)) < 1; }), 'covers on the column, names beside it'); await shot('view');
    await page.reload(); await mine('Reading'); await page.click('#page-favourites [data-resume]'); await until(() => document.querySelector('.sheet.ok'));
    await page.evaluate(() => { Komiku.back(); Komiku.back(); Komiku.back(); });
  });
  await step('American comics aren’t in the catalog; one that was saved still reads, its fullest scan first', async () => {
    await page.reload(); await page.waitForSelector('.cover'); assert.equal(await page.locator('[data-kind]').count(), 4); assert.equal(asked.filter((u) => u.includes('advancedsearch')).length, 0, 'the Archive isn’t asked');
    await page.click('[data-act="filters"]'); await page.click('[data-pick="origin"]'); assert.doesNotMatch(await text('.dialog'), /United States/); await page.evaluate(() => Komiku.back()); await page.click('[data-act="filters"]');
    await american(); await page.waitForSelector('[data-chapter]'); assert.equal(await page.locator('#title button.tag').count(), 0, 'its subjects lead nowhere');
    await page.click('[data-act="read"]'); await until(() => document.querySelector('.sheet.ok'));
    assert.equal(await foot(), '1 / 36'); assert.equal(await page.locator('.pages').getAttribute('dir'), 'ltr');
    await page.evaluate(() => { Komiku.back(); Komiku.back(); }); await unsave(); await page.click('.tabbar >> text=Catalog');
  });
  await step('Comic Vine only tells about a comic: with a wrong key, a right one, and the app’s own', async () => {
    const seen = () => page.evaluate(() => document.querySelector('#title').innerText);
    const first = async () => { await american(); await page.waitForSelector('[data-chapter]'); };
    await page.reload(); await page.waitForSelector('.cover'); await first(); assert.equal(asked.filter((u) => u.includes('comicvine')).length, 0, 'no key, not asked');
    await page.evaluate(() => Komiku.back());
    const key = async (k) => { await page.click('.tabbar >> text=Settings'); await page.click('#page-settings [data-act="services"]'); await page.fill('#s-vine', k); await page.click('.dialog .lit'); };
    await key('wrong'); await until(() => /accept this key/.test((document.querySelector('.dialog') || {}).textContent)); await page.click('.dialog [data-act="close"]');
    await key('right'); await first();
    await until(() => /The lady finds a map/.test(document.querySelector('#title').innerText)); await shot('vine-title');
    assert.match(last('/api/volumes/'), /filter=name:Phantom Lady&/); assert.match(last('/api/issues/'), /filter=volume:1,issue_number:17/);
    assert.match(await text('#title .facts'), /Issues\s*11/i); assert.doesNotMatch(await seen(), /List of covers|Someone/); await page.waitForSelector('#title .splash img[src*="m4/issue"]'); assert.ok(await page.locator('[data-chapter]').count(), 'still read from the Archive');
    await page.evaluate(() => { Komiku.back(); Store.setPref('vineKey', ''); });
    // with the app's own key: nothing to type, and the page never holds or sends it
    await page.reload(); await page.waitForSelector('.cover');
    await page.evaluate(() => { window.KomikuAndroid = { vine: () => true, ask(id, url) { if (url.includes('comicvine')) window.own = url; fetch(url).then((r) => r.text().then((x) => Komiku.arrived(id, r.status, x))); } }; });
    await first(); await until(() => /volumes/.test(window.own || '')); assert.doesNotMatch(await page.evaluate(() => window.own), /api_key/);
    await page.evaluate(() => Komiku.back()); await page.click('.tabbar >> text=Settings'); assert.equal(await page.locator('#page-settings [data-act="services"]').count(), 0);
    await page.evaluate(() => { delete window.KomikuAndroid; }); await unsave(); await page.click('.tabbar >> text=Catalog');
  }, '4');
  await step('the last one read waits on the catalog; a finished chapter leads to the next', async () => {
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Catalog');
    await page.click('[data-kind=""]'); await page.waitForSelector('.cover [src*="m0/"]');
    await page.click('.cover >> nth=0'); await page.waitForSelector('[data-chapter]'); await page.click('[data-chapter="1"]'); await until(() => document.querySelector('.sheet.ok'));
    await page.evaluate(() => { const p = document.querySelector('.pages'); p.scrollLeft = 1e6 * (p.dir === 'rtl' ? -1 : 1); }); await page.waitForTimeout(700);
    await page.evaluate(() => { Komiku.back(); });
    assert.match(await text('#title [data-act="read"]'), /Continue Chapter 3/i);
    await page.evaluate(() => { Komiku.back(); });
    assert.match(await text('#going'), /Chapter 2 · finished/i);
    await page.click('#going .shelf:not([aria-hidden])'); await until(() => document.querySelector('.sheet.ok')); assert.match(await told(), /Chapter 3/);
  });
  await step('top to bottom, it opens at the very spot you left, even after a restart', async () => {
    await turn(2); await page.waitForTimeout(500);
    const at = () => page.evaluate(() => { const p = document.querySelector('.pages'), s = [...p.querySelectorAll('.sheet[data-n]')].find((x) => x.offsetTop + x.offsetHeight > p.scrollTop + p.clientHeight / 2); return [+s.dataset.n, (p.scrollTop - s.offsetTop) / s.offsetHeight]; });
    await page.evaluate(() => { const p = document.querySelector('.pages'), s = p.querySelectorAll('.sheet')[2]; p.scrollTop = s.offsetTop + 200; }); await page.waitForTimeout(900);
    const was = await at();
    await page.reload(); await page.waitForSelector('#going .shelf:not([aria-hidden])'); await shot('continue'); await page.click('#going .shelf:not([aria-hidden])');
    await until(() => document.querySelectorAll('.sheet.ok').length > 3); await page.waitForTimeout(500);
    const is = await at();
    assert.equal(is[0], was[0]); assert.ok(Math.abs(is[1] - was[1]) < 0.02, `${was} -> ${is}`);
    await page.setViewportSize({ width: 860, height: 400 }); await page.waitForTimeout(600); const turned = await at();
    assert.ok(Math.abs(turned[0] - was[0]) <= 1, `turned ${turned}`); await page.setViewportSize({ width: 400, height: 860 }); await page.waitForTimeout(400);
    await page.evaluate(() => { while (Komiku.back()); });
  });
  await step('chapters kept on the phone are read with no connection', async () => {
    await page.addInitScript(() => { // the phone's part, played
      window.dropped = []; window.kept = [];
      window.KomikuAndroid = { files: () => '[]', keepOnly() {}, reading() {}, feel() {}, drop: (id) => window.dropped.push(id), saveBackup: (t) => { window.backup = t; Komiku.backupSaved(true); }, openBackup: () => Komiku.backupOpened(window.backup),
        keep(id, urls) { const n = JSON.parse(urls).length; window.kept.push(id); let k = 0; const t = setInterval(() => { k++; Komiku.keeping(id, k); if (k === n) { clearInterval(t); Komiku.kept(id, 9e6); } }, 60); } };
    });
    await page.reload(); await page.waitForSelector('.cover'); await page.click('.cover >> nth=0'); await page.waitForSelector('[data-chapter]');
    await page.click('[data-act="offline"]'); await shot('keep'); await page.click('.dialog >> text=/All \\d/');
    await until(() => /Keeping \d chapters?\. Leave KOMA open\.\s+page \d of \d/.test((document.querySelector('#title [data-keeping] .progress') || {}).innerText)); await until(() => +document.querySelector('#title .progress').getAttribute('aria-valuenow') > 0); await shot('keeping');
    await until(() => /3 chapters on this phone/i.test(document.querySelector('[data-act="offline"]').getAttribute('aria-label'))); assert.ok(await page.locator('.tools [data-act="offline"].on').count()); await shot('downloaded');
    offline = true;
    await page.reload(); await shelf('On this phone'); assert.match(await text('#page-favourites'), /3 chapters · 27 MB/); await until(() => [...document.querySelectorAll('#page-favourites .mono img')].every((i) => i.naturalWidth)); await shot('view-kept');
    await page.click('#page-favourites [data-open]'); await until(() => /Only what is on this phone/.test(document.querySelector('#title').innerText)); await shot('title-offline');
    assert.equal(await page.locator('[data-chapter]').count(), 3);
    await page.click('[data-act="read"]'); await until(() => document.querySelector('.sheet.ok')); assert.match(await told(), /on this phone/);
    await page.evaluate(() => Komiku.back());
    await page.click('[data-act="offline"]'); await page.click('.dialog >> text=/Remove all/'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.dropped.length), 3); assert.equal(await page.locator('[data-chapter]').count(), 0);
    offline = false; await page.evaluate(() => { while (Komiku.back()); });
  });
  await step('what is still coming keeps its room, what was there stays, what fails says so in its place', async () => {
    await page.evaluate(() => { while (Komiku.back()); }); slow = 1600; await page.reload({ waitUntil: 'domcontentloaded' }); assert.equal(await page.locator('#covers .held').count(), 9); const tall = await page.evaluate(() => document.querySelector('.held .pic').offsetHeight);
    assert.ok(await page.evaluate(() => +getComputedStyle(document.querySelector('.held .pic')).opacity) < 0.1, 'nothing shows at first'); await page.waitForTimeout(700); await shot('loading-catalog'); assert.equal(await page.getAttribute('#covers', 'aria-busy'), 'true');
    await page.waitForSelector('#covers .cover'); assert.equal(await page.locator('.held').count(), 0); assert.equal(await page.evaluate(() => document.querySelector('.cover .pic').offsetHeight), tall); assert.equal(await page.getAttribute('#covers', 'aria-busy'), null);
    slow = 0; await until(() => document.querySelectorAll('#covers .cover').length === 23); slow = 2600; await page.click('[data-kind="ja"]'); await page.waitForTimeout(1350); assert.equal(await page.locator('#covers .cover.dims').count(), 23, 'the old ones stay'); await shot('loading-again'); slow = 0; await until(() => !document.querySelector('.dims') && document.querySelector('#covers .cover'));
    offline = true; await page.click('[data-kind=""]'); await page.waitForSelector('#tail .failed'); assert.equal(await page.locator('#covers > *').count(), 0); await shot('loading-failed'); offline = false; await page.click('#tail .failed .btn'); await until(() => document.querySelectorAll('#covers .cover').length === 23 && !document.querySelector('.failed'));
    // tags: the window is as tall before they come as after
    const high = () => page.evaluate(() => document.querySelector('.dialog').offsetHeight); slow = 1500; await page.reload({ waitUntil: 'domcontentloaded' }); await page.click('[data-act="filters"]'); await page.click('[data-pick="tags"]');
    if (await page.locator('#tag-list .blank').count()) { const was = await high(); await page.waitForTimeout(1000); await shot('loading-tags'); await page.waitForSelector('.sign'); assert.ok(Math.abs(await high() - was) < 3, `${was} ${await high()}`); } else assert.fail('no blocks for the tags');
    assert.equal(await page.locator('#tag-list.more').count(), 1, 'its foot fades'); await page.evaluate(() => { const l = document.querySelector('#tag-list'); l.scrollTop = 1e5; }); await until(() => !document.querySelector('#tag-list.more')); await page.evaluate(() => Komiku.back()); await page.click('[data-act="filters"]');
    // a title's chapters, and a chapter's pages
    slow = 0; await until(() => document.querySelectorAll('#covers .cover').length === 23); slow = 1500; await page.click('#covers .cover >> nth=5'); await page.waitForTimeout(700); assert.equal(await page.locator('#title .card[aria-busy] .row').count(), 4); await shot('loading-title'); slow = 0; await page.waitForSelector('[data-chapter]'); assert.equal(await page.locator('#title .blank').count(), 0);
    await page.waitForSelector('[data-like]'); await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('[data-like]').scrollIntoView()); await page.waitForTimeout(200); const down = () => page.evaluate(() => Math.round(document.querySelector('#title').scrollTop)), was = await down(), name = await text('#title h1');
    await page.click('[data-like]'); await page.waitForSelector('[data-chapter]'); assert.ok(await down() < 5); await page.evaluate(() => Komiku.back()); assert.equal(await text('#title h1'), name); assert.ok(was > 100 && Math.abs(await down() - was) < 3, 'back where it was');
    slow = 1500; await page.evaluate(() => document.querySelector('#title [data-chapter]').click()); await page.waitForTimeout(700); assert.equal(await page.locator('.sheet > .blank').count(), 1); await shot('loading-pages'); slow = 0; await page.waitForSelector('.sheet.ok'); await page.evaluate(() => { while (Komiku.back()); });
    // each tab keeps its place; tapped again, it goes to its top
    const y = () => page.evaluate(() => Math.round(scrollY)); await page.evaluate(() => scrollTo(0, 500)); await page.waitForTimeout(200); await page.click('.tabbar >> text=Settings'); assert.equal(await y(), 0); await page.click('.tabbar >> text=Catalog'); assert.equal(await y(), 500); await page.click('.tabbar >> text=Catalog'); assert.equal(await y(), 0);
  }, '3');
  await step('a favourite says when chapters come out; opening it makes them seen', async () => {
    late = [ch('7', 'es-la', 'Faro'), ch('7', 'en', 'Keepers'), ch('8', 'es-la', 'Faro')];
    await page.evaluate(() => { const s = JSON.parse(localStorage.komiku); s.checked = 0; localStorage.komiku = JSON.stringify(s); });
    await page.reload(); await page.waitForSelector('.tabbar .new'); await mine('Saved');
    assert.match(await text('#page-favourites .cover'), /2 new/i); await shot('new');
    await page.click('#page-favourites .cover'); await page.waitForSelector('[data-chapter]'); await page.evaluate(() => Komiku.back());
    assert.doesNotMatch(await text('#page-favourites .cover'), /new/); assert.equal(await page.locator('.tabbar .new').count(), 0);
  });
  await step('a backup brings favourites and places back, never keys', async () => {
    await page.click('.tabbar >> text=Settings'); await page.evaluate(() => Store.setPref('vineKey', 'secret-key'));
    await page.click('[data-act="backup"]'); await page.click('.dialog .lit');
    assert.ok(!(await page.evaluate(() => window.backup)).includes('secret-key'));
    const file = await page.evaluate(() => window.backup); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('.cover');
    await page.click('.tabbar >> text=Settings'); await page.evaluate((f) => { window.backup = f; }, file); await page.click('[data-act="restore"]');
    assert.match(await text('.dialog'), /1 saved title/); await page.click('.dialog .lit'); await mine('Reading'); assert.ok(await page.locator('#page-favourites [data-resume]').count() >= 2);
    await page.evaluate(() => Komiku.backupOpened('nonsense')); assert.match(await text('.dialog'), /isn’t a KOMA backup/); await page.click('.dialog .lit');
  });
  await step('the +18 catalog: off at first, apart from the rest, and its titles hide with it', async () => {
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Catalog'); await page.click('[data-kind=""]');
    assert.equal(await page.locator('#shelf .seg').count(), 0); assert.ok(!asked.some((u) => u.includes('/manga?') && /erotica|pornographic/.test(u)));
    await page.click('.tabbar >> text=Settings'); await page.click('[data-act="adult"]'); await page.click('[data-act="grown"]');
    await page.click('.tabbar >> text=Catalog'); await page.waitForTimeout(900);
    const asks = () => { const p = new URL(last('/manga?limit=24')).searchParams; return [p.getAll('contentRating[]').length, p.getAll('excludedTags[]').length]; }, ids = () => page.$$eval('#covers .cover', (l) => l.map((x) => x.dataset.open));
    assert.deepEqual(asks(), [4, 2]); assert.deepEqual(await ids(), ['md:m0', 'md:m3']); await shot('adult'); assert.deepEqual(await page.evaluate(() => ['.find', '#shelf .seg', '.find .btn'].map((x) => document.querySelector(`#page-catalog ${x}`).offsetHeight)), [44, 44, 44]); await page.click('#covers .cover:nth-child(2)'); await page.waitForSelector('[data-chapter]'); assert.match(await page.locator('#title .splash').getAttribute('style'), /wine/); assert.equal(await text('.lead-in .eighteen'), '+18'); await shot('adult-title'); await page.evaluate(() => Komiku.back());
    tagsDown = true; await page.click('#shelf button >> nth=2'); await page.waitForTimeout(900);
    assert.deepEqual(asks(), [2, 2]); assert.deepEqual(await ids(), ['md:m2', 'md:m3'], 'unconfirmed school titles stay out');
    await page.evaluate(() => { const t = Store.favourites()[0].title; Store.refresh({ ...t, adult: true }); });
    await mine('Saved'); assert.equal(await page.locator('#page-favourites .cover').count(), 1);
    await page.click('.tabbar >> text=Settings'); await page.click('[data-act="adult"]'); await page.waitForTimeout(700);
    assert.deepEqual(new URL(last('/manga?')).searchParams.getAll('contentRating[]'), ['safe', 'suggestive']);
    await mine('Saved'); assert.equal(await page.locator('#page-favourites .cover').count(), 0);
  });
  await step('a title typed by another name still comes up, and says what it is called', async () => {
    tagsDown = false; await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Catalog'); await page.fill('#find', 'beautiful new world');
    await until(() => /No exact match/i.test(document.querySelector('#tail').innerText)); await shot('close');
    assert.match(await text('#tail .cover'), /Brave New World/); assert.match(await text('#tail'), /\+18 titles weren’t searched/);
    await page.click('#tail .cover'); await page.waitForSelector('[data-chapter]'); assert.match(await text('.names'), /Also known as\s+멋진 신세계, and 2 more/i); await page.click('.names'); assert.match(await text('.names'), /멋진 신세계\s+A Wonderful New World/); await shot('story'); await page.evaluate(() => Komiku.back());
    // MangaBaka, when it answers: its score, and the names MangaDex lacks, each once
    baka = true; await page.click('#tail .cover'); await page.waitForSelector('#title .score[aria-label="8.6 of 10"]'); await page.click('.names'); const all = await text('.names'); assert.match(all, /Un mundo feliz/); assert.doesNotMatch(all, /Meilleur/); assert.equal(all.split('멋진 신세계').length, 2); await shot('baka'); await page.evaluate(() => Komiku.back()); baka = false;
  });
  await step('what has no chapters to read here is not listed, only named; nothing leads out of the app', async () => {
    await page.fill('#find', 'el faro y sus seguidoras'); await until(() => /no chapters to read here: The lighthouse choir/i.test(document.querySelector('#tail').innerText)); await shot('elsewhere');
    assert.equal(await page.locator('#page-catalog .covers .cover').count(), 0); assert.equal(await page.locator('[data-kind="of"]').count(), 0);
    // one saved from before
    await page.evaluate(async () => { Store.toggleFavourite(await Sources.title('md:m90')); }); await mine('Saved'); await page.click('[data-open="md:m90"]');
    await until(() => /None to read here in Spanish or English/.test(document.querySelector('#title').innerText)); assert.doesNotMatch(await text('#title'), /MANGA Plus|Read on|Read officially/i); await shot('nothing-here');
    await page.evaluate(async () => { Store.toggleFavourite(await Sources.title('md:m90')); Komiku.back(); }); await page.click('.tabbar >> text=Catalog');
  });
  await step('Pepper&Carrot reads here, in Spanish, its moving page too, with its credit', async () => {
    await page.fill('#find', 'pepper'); await until(() => /Pepper&Carrot/.test((document.querySelector('#covers .cover') || {}).innerText)); await page.click('#covers .cover'); await page.waitForSelector('[data-chapter]'); assert.equal(await page.locator('[data-chapter]').count(), 2); await shot('pepper');
    await page.click('[data-chapter="1"]'); await until(() => document.querySelectorAll('.sheet').length === 7);
    assert.match(await page.locator('.sheet.end').innerText(), /By David Revoy, Spanish. CC BY 4.0, peppercarrot.com/);
    await page.evaluate(() => { const i = document.querySelector('.r-line input'); i.value = 5; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(600); assert.ok(asked.some((x) => x.endsWith('/low-res/es_Pepper-and-Carrot_by-David-Revoy_E04P05.gif'))); assert.ok(asked.some((x) => x.endsWith('E04P00.jpg')));
    await page.evaluate(() => { while (Komiku.back()); });
  });
  await step('data saver, volume keys, dimming, auto scroll and private reading', async () => {
    await page.evaluate(() => { window.KomikuAndroid.volumeKeys = (on) => { window.keysOn = on; }; });
    await page.click('.tabbar >> text=Settings'); for (const x of ['volume', 'saver', 'unseen']) { await page.click(`[data-act="${x}"]`); assert.equal(await page.getAttribute(`[data-act="${x}"]`, 'aria-checked'), 'true'); } await shot('settings');
    await page.click('.tabbar >> text=Catalog'); await page.click('[data-kind=""]'); await page.waitForSelector('#covers .cover:nth-child(9)'); await page.click('#covers .cover:nth-child(8)'); await page.waitForSelector('[data-chapter]');
    const before = await page.evaluate(() => JSON.stringify(Store.reading()));
    await page.click('[data-chapter="0"]'); await page.waitForSelector('.sheet.ok');
    assert.ok(asked.some((x) => x.includes('/data-saver/'))); assert.equal(await page.evaluate(() => window.keysOn), true);
    await turn(0); await page.evaluate(() => Reader.key(1)); await until(() => document.querySelector('.r-line .fig').textContent === '2 / 6');
    await page.evaluate(() => Reader.key(-1)); await until(() => document.querySelector('.r-line .fig').textContent === '1 / 6'); assert.equal(await page.locator('[data-r="auto"]').isVisible(), false);
    await page.evaluate(() => { const i = document.querySelector('.r-dimmer input'); i.value = 40; i.dispatchEvent(new Event('input')); }); assert.equal(await page.evaluate(() => document.querySelector('.r-dim').style.opacity), '0.4');
    await turn(2); await page.waitForSelector('.down .sheet.ok'); await shot('reader-more');
    const top = () => page.evaluate(() => document.querySelector('.pages').scrollTop); await more(); await page.click('[data-r="pace"]'); assert.match(await text('[data-r="pace"]'), /Fast/i);
    const a = await top(); await page.click('[data-r="auto"]'); await page.waitForTimeout(700); const b = await top(); assert.ok(b > a + 20, `${a} ${b}`);
    await page.mouse.click(200, 400); const c = await top(); await page.waitForTimeout(400); assert.ok(Math.abs(await top() - c) < 3); assert.equal(await page.evaluate(() => document.querySelector('#reader').classList.contains('quiet')), false);
    await page.evaluate(() => Komiku.back()); assert.equal(await page.evaluate(() => window.keysOn), false); assert.equal(await page.evaluate(() => JSON.stringify(Store.reading())), before);
    await page.evaluate(() => { while (Komiku.back()); for (const k of ['volume', 'saver', 'unseen']) Store.setPref(k, false); });
  });
  second = true; // from here on nothing needs what came before but a saved title
  if (process.env.HALF === '2') { await page.waitForSelector('.cover'); await page.evaluate(async () => { Store.toggleFavourite((await Sources.search({ genres: [] }, 0)).items[4]); }); }
  await step('similar titles, within the limits, lead to a search; missing chapters are told', async () => {
    await page.evaluate(() => { const real = Sources.search; Sources.search = async (...a) => { const r = await real(...a); r.items.forEach((t) => { t.ids.al = '7'; }); return r; }; });
    await page.fill('#find', 'x'); await page.waitForTimeout(900); await page.click('#covers .cover:nth-child(3)'); await page.waitForSelector('[data-similar]');
    assert.equal(await page.locator('[data-similar]').count(), (await page.evaluate(() => Store.prefs().adult)) ? 2 : 1); assert.match(await text('[data-similar]'), /Harbour Bells/); assert.doesNotMatch(await text('#title'), /Missing/); await page.locator('[data-similar]').first().scrollIntoViewIfNeeded(); await shot('similar');
    const was = await text('#title h1'), like = page.locator('[data-like]').first(); assert.ok(await page.locator('[data-like]').count() > 1); assert.match(await like.innerText(), /Drama|Mystery|Same author/);
    const next = (await like.locator('.name').innerText()); assert.notEqual(next, was); await like.click(); assert.equal(await text('#title h1'), next); await page.evaluate(() => Komiku.back()); assert.equal(await text('#title h1'), was);
    assert.equal(await page.locator('.lead-in .kicker .flag').count(), 1); assert.ok(await page.locator('#covers .pic > .flag').count() > 5); await page.waitForSelector('[data-similar]');
    await page.click('[data-similar]'); assert.equal(await page.inputValue('#find'), 'Harbour Bells'); assert.equal(await page.locator('#title').isVisible(), false);
  });
  await step('a title\u2019s tag leads to the rest that have it', async () => {
    await page.fill('#find', ''); await page.click('[data-kind=""]'); await page.waitForSelector('#covers .cover:nth-child(9)'); await page.click('#covers .cover:nth-child(8)'); await page.click('#title [data-tag="Mystery"]');
    await until(() => document.querySelector('#picked .in')); assert.equal(await page.locator('#title').isVisible(), false); for (let k = 0; k < 40 && !asked.some((x) => x.includes('/manga?') && decodeURIComponent(x).includes('includedTags[]=t2')); k++) await page.waitForTimeout(100); assert.ok(asked.some((x) => x.includes('/manga?') && decodeURIComponent(x).includes('includedTags[]=t2'))); await shot('by-tag');
    await page.click('#picked .in'); assert.equal(await page.locator('#picked .tag').count(), 0);
  });
  const watched = async () => { await page.waitForTimeout(500); return JSON.parse(await page.evaluate(() => window.watched)); };
  await step('a page is bookmarked and opened again at that page', async () => {
    await page.evaluate(() => { window.KomikuAndroid = window.KomikuAndroid || { files: () => '[]' }; window.KomikuAndroid.watch = (x) => { window.watched = x; }; window.KomikuAndroid.lockOn = () => !!window.locked; window.KomikuAndroid.lock = (on) => { window.locked = on; Komiku.lockChanged(on, ''); }; window.KomikuAndroid.askNews = () => Komiku.newsAllowed(window.may); });
    await page.fill('#find', ''); await page.click('[data-kind=""]'); await page.waitForSelector('#covers .cover:nth-child(9)'); await page.click('#covers .cover:nth-child(8)'); await page.waitForSelector('[data-chapter]');
    await page.click('[data-chapter="1"]'); await page.waitForSelector('.sheet.ok'); await turn(1);
    await page.evaluate(() => { Reader.key(1); }); await until(() => document.querySelector('.r-line .fig').textContent === '2 / 6'); await page.waitForTimeout(500);
    await page.click('[data-r="mark"]'); assert.equal(await page.getAttribute('[data-r="mark"]', 'aria-pressed'), 'true'); await shot('mark');
    const flag = page.locator('.r-flags button'); assert.equal(await flag.count(), 1); await page.evaluate(() => { Reader.key(1); }); await until(() => document.querySelector('.r-line .fig').textContent === '3 / 6'); await page.waitForTimeout(500); await page.evaluate(() => { Reader.key(1); }); await until(() => document.querySelector('.r-line .fig').textContent === '4 / 6'); await page.waitForTimeout(500);
    if (await page.locator('#reader.more').count()) { await page.click('.r-words'); } await shot('flags'); await flag.click(); await until(() => document.querySelector('.r-line .fig').textContent === '2 / 6');
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Catalog'); await page.click('#covers .cover:nth-child(8)'); await page.waitForSelector('#title [data-mark]'); assert.match(await text('#title [data-mark]'), /page 2/i); await shot('bookmarks');
    await page.click('#title [data-mark]'); await until(() => document.querySelector('.sheet.ok') && document.querySelector('.r-line .fig').textContent === '2 / 6'); assert.match(await told(), /Chapter 2/);
    assert.equal(await page.getAttribute('[data-r="mark"]', 'aria-pressed'), 'true'); await page.evaluate(() => Komiku.back()); assert.equal(await page.locator('#title [data-mark]').count(), 1);
  });
  await step('the continue cards take turns, by themselves and by hand', async () => {
    const id = await page.evaluate(() => Store.reading().length);
    await page.evaluate(async () => { for (const t of (await Sources.search({ genres: [] }, 0)).items.slice(2, 4)) Store.setPlace(t, { key: 'x', num: '1', name: '', copies: [] }, 1, 6, 0, false); });
    const n = id + 2, on = () => page.evaluate(() => [...document.querySelectorAll('.reel-at i')].findIndex((i) => i.className === 'on')), left = () => page.evaluate(() => { const r = document.querySelector('.reel'); return Math.round(r.scrollLeft / (r.firstElementChild.offsetWidth + 12) * 50) / 50 - 2; });
    await page.evaluate(() => { while (Komiku.back()); }); await page.locator('#covers .cover:nth-child(8)').click(); await page.waitForSelector('[data-chapter]'); await page.evaluate(() => { while (Komiku.back()); }); await page.waitForSelector('.reel'); assert.equal(await page.locator('.reel .shelf:not([aria-hidden])').count(), n); assert.equal(await on(), 0);
    await until(() => { const [a, b, c] = [1, 2, 3].map((k) => document.querySelectorAll('.reel .shelf')[k].getBoundingClientRect()); return a.right > 12 && Math.abs(a.right - (innerWidth - c.left)) < 1 && b.height <= 200; }); // its neighbours cut the same on both sides
    await until(() => document.querySelectorAll('.reel-at i')[1].className === 'on'); await page.waitForTimeout(900); assert.equal(await left(), 1); await page.evaluate(() => scrollTo(0, 0)); await shot('reel');
    await page.evaluate((k) => { const r = document.querySelector('.reel'); r.scrollTo({ left: (k + 2) * (r.firstElementChild.offsetWidth + 12), behavior: 'instant' }); }, n); await page.waitForTimeout(300); assert.equal(await left(), 0, 'round to the first'); assert.equal(await on(), 0);
    await page.locator('#covers .cover:nth-child(8)').click(); await page.waitForSelector('[data-chapter]');
  });
  await step('a switch slides from one choice to the next, also where the page is drawn afresh', async () => {
    const press = (k) => page.evaluate((n) => document.querySelectorAll('#page-favourites .seg button')[n].click(), k);
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=My list'); await page.waitForSelector('#page-favourites .thumb');
    const off = (k) => page.evaluate((n) => { const s = document.querySelector('#page-favourites .seg'), t = s.querySelector('.thumb').getBoundingClientRect(), b = s.querySelectorAll('button')[n].getBoundingClientRect(); return Math.abs(b.left - t.left); }, k);
    await press(0); await page.waitForTimeout(500); assert.ok(await off(0) < 2);
    const seen = await page.evaluate(() => new Promise((ok) => { document.querySelectorAll('#page-favourites .seg button')[2].click(); const got = [], from = performance.now(), look = () => { got.push(new DOMMatrix(getComputedStyle(document.querySelector('#page-favourites .thumb')).transform).m41); if (performance.now() - from < 450) requestAnimationFrame(look); else ok(got); }; look(); }));
    const end = seen[seen.length - 1]; assert.ok(end > 50 && seen[0] < end * 0.3 && seen.some((v) => v > end * 0.3 && v < end * 0.95), 'it moved across'); assert.ok(await off(2) < 2);
    await press(0); await page.click('.tabbar >> text=Catalog'); await page.click('#covers .cover:nth-child(8)'); await page.waitForSelector('[data-chapter]');
  });
  await step('any title goes on a shelf, and is saved with it; shelves open', async () => {
    const id = await page.evaluate(() => Store.favourites().map((f) => f.title.id)); assert.equal(await page.getAttribute('[data-act="star"]', 'aria-pressed'), 'false');
    await page.click('[data-act="list"]'); await shot('lists'); await page.fill('#list-name', '<b>Rainy</b> days'); await page.click('.dialog .lit'); assert.match(await text('[data-act="list"]'), /Shelf: <b>Rainy<\/b> days/i);
    assert.equal(await page.getAttribute('[data-act="star"]', 'aria-pressed'), 'true'); await page.evaluate(() => Komiku.back()); await mine('Saved'); assert.equal(await page.locator('#page-favourites .cover').count(), id.length + 1);
    assert.deepEqual(await page.locator('#page-favourites .seg.lead button').allInnerTexts(), ['Saved', 'Reading', 'Shelves']);
    assert.match(await text('[data-act="favsort"]'), /Last added/i); await page.click('[data-act="favsort"]'); assert.match(await text('[data-act="favsort"]'), /By name/i);
    await mine('Shelves'); const pile = (n) => page.locator('.album').filter({ hasText: n }); await shot('shelves'); assert.equal(await page.locator('.album').count(), 5); assert.equal(await pile('Rainy').locator('.detail').innerText(), '1 title');
    await pile('Rainy').click(); assert.equal(await page.locator('#page-favourites .cover').count(), 1); assert.equal(await page.locator('#page-favourites .seg').count(), 0);
    // a place kept before chapters were counted is counted as its shelf opens
    assert.match(await text('#page-favourites .lines'), /Chapter 2 of 5/); await page.click('[data-act="lists"]'); await page.evaluate(() => Store.reading().forEach((r) => { delete r.tally; })); await pile('Rainy').click(); await until(() => /Chapter 2 of 5/.test(document.querySelector('#page-favourites .lines').innerText) && document.querySelector('#page-favourites .pieces'));
    // more goes on it from here, is told what shelf it left, and goes back there untapped
    await page.click('.put'); const free = page.locator('#put-list .row[aria-pressed="false"]').first(), name = await free.locator('.name').innerText(); await free.click(); assert.equal(await page.locator('#page-favourites .cover').count(), 2); await shot('shelf-add'); await page.click('.dialog .lit'); assert.ok((await text('#page-favourites .lines')).includes(name)); await page.waitForTimeout(900); await shot('one-shelf');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#page-favourites .name')].map((e) => e.scrollHeight <= e.clientHeight + 1 || getComputedStyle(e).webkitLineClamp === '2')), [true, true]);
    await page.click('.put'); await page.locator('#put-list .row').filter({ hasText: name }).click(); await page.click('.dialog .lit'); assert.equal(await page.locator('#page-favourites .cover').count(), 1); await page.evaluate(() => Komiku.back()); assert.equal(await page.locator('.album').count(), 5);
    await pile('To read').click(); assert.match(await text('#page-favourites'), /Nothing on this shelf/); await page.click('[data-act="lists"]');
    await page.click('[data-act="newlist"]'); await page.fill('#list-name', 'Later'); await page.click('.dialog .lit'); assert.equal(await pile('Later').count(), 1); assert.equal(await page.locator('.album').count(), 6);
    await pile('Rainy').click(); await page.click('[data-act="shelfmore"]'); await shot('shelf-more'); await page.click('[data-act="droplist"]'); await page.click('.dialog .lit'); assert.equal(await page.locator('.album').count(), 5);
    await mine('Saved'); assert.equal(await page.locator('#page-favourites .cover').count(), id.length + 1);
  });
  await step('a blocked group’s chapters go, everywhere, until you unblock it', async () => {
    await page.click('.tabbar >> text=Catalog'); await page.click('#covers .cover:nth-child(8)'); await page.waitForSelector('[data-act="groups"]'); const n = await page.locator('[data-chapter]').count();
    await page.click('[data-act="groups"]'); assert.match(await text('#group-list'), /Faro/); await page.click('#group-list .row:has-text("Faro")'); await shot('groups'); await page.click('.dialog .lit');
    await until((k) => document.querySelectorAll('[data-chapter]').length < k && document.querySelector('[data-chapter]'), n); assert.match(await text('[data-act="groups"]'), /1 blocked/i); await shot('blocked');
    assert.equal((await watched()).blocked.length, 1); await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Settings');
    await page.click('[data-act="blocked"]'); await page.click('#group-list .row'); await page.evaluate(() => Komiku.back()); assert.equal(await page.locator('[data-act="blocked"]').count(), 0); assert.deepEqual((await watched()).blocked, []);
  });
  await step('app lock and notifications: asked of the phone, and shown as it answers', async () => {
    await page.click('[data-act="lock"]'); assert.equal(await page.getAttribute('[data-act="lock"]', 'aria-checked'), 'true'); await page.click('[data-act="lock"]'); assert.equal(await page.getAttribute('[data-act="lock"]', 'aria-checked'), 'false');
    await page.click('[data-act="news"]'); assert.match(await text('.dialog'), /isn’t letting/); await page.click('.dialog .lit'); assert.equal(await page.getAttribute('[data-act="news"]', 'aria-checked'), 'false');
    await page.evaluate(() => { window.may = true; }); await page.click('[data-act="news"]'); assert.equal(await page.getAttribute('[data-act="news"]', 'aria-checked'), 'true'); const w = await watched(); assert.equal(w.on, true); assert.ok(w.titles.length && w.titles.every((x) => /^m\d+$/.test(x.id) && x.at > 0)); await shot('settings-new');
    await page.evaluate(() => { window.KomikuAndroid.goingTo = () => 'favourites'; Komiku.arrivedAt(); }); assert.equal(await page.locator('#page-favourites').isVisible(), true);
    await page.evaluate(() => { Store.setPref('adult', true); const t = Store.favourites()[0].title; Store.refresh({ ...t, adult: true }); }); await page.click('.tabbar >> text=Settings'); await page.click('[data-act="news"]'); assert.equal((await watched()).on, false); assert.ok((await watched()).titles.some((x) => x.name === ''));
  });
  await step('each part of My list arrives as a page does, and cards are round', async () => {
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=My list'); await page.waitForTimeout(1200);
    for (const name of ['Reading', 'Shelves', 'Saved']) {
      await page.click(`#page-favourites .seg >> text=${name}`);
      const moved = await page.evaluate(() => { const [seg, ...rest] = document.querySelector('#page-favourites').children; return [rest.length > 0 && rest.every((x) => x.getAnimations().length > 0), seg.getAnimations().length]; });
      assert.deepEqual(moved, [true, 0], name); await page.waitForTimeout(1100);
      if (name === 'Reading') { assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#page-favourites .lines .pic')).borderRadius), '12px'); await shot('round-reading'); }
    }
    await page.click('.tabbar >> text=Settings'); await page.waitForTimeout(1200); await shot('round-settings'); await page.click('.tabbar >> text=Catalog'); await page.waitForTimeout(900); await page.evaluate(() => scrollTo(0, 0)); await shot('round-continue');
  });
  await step('Google Drive: connecting adds what is there before backing up, and it can be set and let go', async () => {
    await page.evaluate(() => {
      const st = window.driveState = { connected: false, account: null, frequency: 'daily', wifiOnly: false, last: 0, lastError: null, busy: false, hold: false, setupNeeded: false, package: 'app.komiroll', sha1: 'AA:BB' }, A = window.KomikuAndroid, now = () => Komiku.driveChanged();
      const old = JSON.parse(Store.backup()), f = Object.values(old.favourites)[0], id = 'md:from-drive'; window.inDrive = JSON.stringify({ ...old, favourites: { [id]: { ...f, title: { ...f.title, id, name: 'Only in Drive' } } } }); window.did = [];
      Object.assign(A, { backupState: () => JSON.stringify(st), keepBackup: (x) => { window.keptText = x; }, backupConnect() { did.push('connect'); Object.assign(st, { connected: true, account: 'someone@example.com', hold: true }); now(); setTimeout(() => Komiku.driveFound(window.inDrive), 50); },
        backupNow(added) { did.push(`now ${added} ${window.keptText.includes('Only in Drive')}`); if (added) st.hold = false; st.last = Date.now(); now(); }, backupRestore() { did.push('restore'); Komiku.driveFound(''); }, backupSet(q, w) { st.frequency = q; st.wifiOnly = w; now(); }, backupDisconnect() { st.connected = false; st.last = 0; now(); } });
      while (Komiku.back()); });
    await page.click('.tabbar >> text=Settings'); await shot('drive-off'); await page.click('[data-act="driveon"]'); await page.waitForSelector('.dialog >> text=/Added. It had 1 saved title/');
    assert.deepEqual(await page.evaluate(() => did), ['connect', 'now true true']); assert.ok(await page.evaluate(() => Store.isFavourite('md:from-drive'))); await page.click('.dialog .lit');
    assert.match(await text('.bk-head'), /Today,/); await page.evaluate(() => scrollTo(0, 0)); await shot('drive-on'); assert.equal(await page.evaluate(() => [/rgb\(168, 71, 47\)/.test(getComputedStyle(document.querySelector('#page-catalog'), '::before').backgroundImage), /rgb\(168, 71, 47\)/.test(getComputedStyle(document.querySelector('.low .splash')).backgroundImage)].join()), 'true,true', 'the Catalog and Settings stand on the same ember'); { const top = () => page.evaluate(() => ['.lift', '.bk-head'].map((q) => Math.round(document.querySelector(`#page-settings ${q}`).getBoundingClientRect().top))), a = await top(); assert.ok(a[0] < 200, `the stage is low: ${a[0]}`); await page.evaluate(() => scrollTo(0, 60)); await page.waitForTimeout(150); const b = await top(); assert.deepEqual([b[0] - a[0], b[1] - a[1]], [-60, 0]); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(100); } assert.match(await text('.drive-who'), /someone@example\.com/);
    await page.click('[data-act="driveauto"]'); await page.click('#bk-often >> text=Weekly'); await page.click('#bk-net >> text=Wi-Fi only'); await shot('drive-auto'); assert.deepEqual(await page.$$eval('.dialog .seg button', (l) => [...new Set(l.map((b) => b.getAttribute('aria-pressed') + getComputedStyle(b).fontWeight))].sort()), ['false400', 'true600']); await page.click('.dialog .lit'); assert.match(await text('[data-act="driveauto"]'), /Weekly, Wi-Fi only/); assert.deepEqual(await page.evaluate(() => [driveState.frequency, driveState.wifiOnly]), ['weekly', true]);
    await page.click('[data-act="driveget"]'); await page.click('.dialog [data-row="drive"]'); assert.match(await text('.dialog'), /no KOMA backup/); await page.click('.dialog .lit');
    await page.evaluate(() => { Komiku.driveFound('broken'); }); assert.match(await text('.dialog'), /can’t be read/); await page.click('.dialog .lit'); assert.equal((await page.evaluate(() => did)).filter((x) => /^now/.test(x)).length, 1, 'a backup that cannot be read is not written over');
    await page.evaluate(() => { driveState.lastError = 'Google doesn’t know this app yet.'; driveState.setupNeeded = true; Komiku.driveChanged(); }); assert.match(await text('#page-settings'), /app\.komiroll[^]*AA:BB/); await shot('drive-wrong');
    await page.evaluate(() => { window.keptText = ''; Store.toggleFavourite(Store.favourites()[0].title); }); await until(() => window.keptText.includes('komiku')); // handed over by itself after a change
    await page.click('[data-act="driveoff"]'); await page.click('.dialog .lit'); await page.waitForSelector('[data-act="driveon"]');
  });
  await step('the chapter ends on a splash page in its cover\u2019s colour, the title page counts how far you are', async () => {
    await page.evaluate(() => { while (Komiku.back()); localStorage.clear(); }); await page.reload(); await page.waitForSelector('.cover');
    await page.click('#covers .cover:nth-child(1)'); await page.waitForSelector('[data-chapter]'); assert.equal(await page.locator('.so-far').count(), 0);
    await until(() => /high-navy/.test(document.querySelector('#title .splash').getAttribute('style')));
    await page.click('[data-chapter="0"]'); await until(() => document.querySelector('.sheet.ok')); await turn(0);
    for (const [w, h, name] of [[412, 892, 'end'], [320, 560, 'end-small'], [860, 400, 'end-wide']]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); await page.evaluate(() => { const p = document.querySelector('.pages'); p.style.scrollBehavior = 'auto'; p.scrollLeft = p.scrollWidth; }); await page.waitForTimeout(700); await shot(name);
      assert.equal(await page.evaluate(() => { const e = document.querySelector('.sheet.end'), b = e.getBoundingClientRect(), t = document.querySelector('.end-title').getBoundingClientRect(); return Math.abs(b.left) < 2 && e.scrollWidth <= e.clientWidth && t.top >= b.top && t.left >= 0 && t.right <= innerWidth ? '' : JSON.stringify([b.left, e.scrollWidth, e.clientWidth, t.top, b.top, t.left, t.right]); }), '', name);
    }
    await page.setViewportSize({ width: 412, height: 892 });
    assert.match(await page.locator('.sheet.end').innerText(), /the end[^]*6 pages, \d+ chapters? to go[^]*next[^]*Chapter 2/i);
    assert.ok(await page.evaluate(() => { const b = document.querySelector('.next-up').getBoundingClientRect(), i = document.querySelector('.next-up img').getBoundingClientRect(); return document.querySelector('#reader').classList.contains('quiet') && i.width < 70 && b.bottom < innerHeight; })); await page.click('.next-up'); await until(() => /Chapter 2/.test(document.querySelector('.r-foot .detail').textContent)); await until(() => document.querySelector('.sheet.ok'));
    await page.evaluate(() => { const p = document.querySelector('.pages'); p.scrollLeft = p.clientWidth * 2; }); await page.waitForTimeout(900); await page.evaluate(() => Komiku.back());
    assert.match(await text('.so-far'), /^2 of \d+ chapters/); assert.equal(await page.locator('.so-far i').count(), 10); assert.equal(await page.locator('.row .pdots').count(), 1); await shot('title-progress');
    assert.deepEqual(await page.evaluate(() => { const v = [...document.querySelectorAll('#title .facts b')], bg = (q) => getComputedStyle(document.querySelector(`#title ${q}`)); return [v.some((x) => x.offsetHeight > 24), bg('.tell').backgroundColor === bg('.facts > div').backgroundColor, bg('.tell').backgroundImage]; }), [false, true, 'none']);
    assert.deepEqual(await page.evaluate(() => ['.tell', '.facts > :first-child', '.facts > :last-child'].map((q) => getComputedStyle(document.querySelector(`#title ${q}`)).borderRadius)), ['12px 12px 6px 6px', '6px', '6px']);
    assert.ok(await page.evaluate(() => { const i = document.querySelector('#title .splash img.in'); document.querySelector('[data-act="order"]').click(); return i && i === document.querySelector('#title .splash img'); }), 'the cover stays when the page is drawn again'); await page.click('[data-act="order"]');
    // from the button down to the other names, 16 between; the tags as the facts are: 4 between, one ground, not bold
    assert.deepEqual(await page.evaluate(() => { const r = (q) => document.querySelector(`#title ${q}`).getBoundingClientRect(), c = (q) => getComputedStyle(document.querySelector(`#title ${q}`)), x = (n) => Math.round(n), [a, b] = [...document.querySelectorAll('#title .tags .tag')].map((e) => e.getBoundingClientRect()); return [x(r('.story').top - r('[data-act="list"]').bottom), x(r('.tags').top - r('.story').bottom), x(b.left - a.right), c('.tags .tag').backgroundColor === c('.facts > div').backgroundColor, c('.tags .tag').fontWeight]; }), [16, 16, 4, true, '400']);
    // scrolled, the cover and its words stay where they are and the sheet goes over them, each gone before it is reached; with less motion all of it goes
    const moved = (y) => page.evaluate(async (n) => { const el = document.querySelector('#title'), at = () => ['.splash', 'h1', '.lift'].map((q) => Math.round(el.querySelector(q).getBoundingClientRect().top)); el.scrollTop = 0; await new Promise((ok) => setTimeout(ok, 120)); const a = at(), all = [...el.querySelectorAll('.lead-in > *')].every((e) => getComputedStyle(e).opacity === '1'); el.scrollTop = n; await new Promise((ok) => setTimeout(ok, 120)); const b = at(), edge = el.querySelector('.main-act').getBoundingClientRect().top; return { by: b.map((v, k) => v - a[k]), all, under: [...el.querySelectorAll('.bar-top, .lead-in > *')].filter((e) => e.getBoundingClientRect().bottom > edge && getComputedStyle(e).opacity !== '0').length, h1: getComputedStyle(el.querySelector('h1')).opacity }; }, y);
    assert.deepEqual(await moved(60), { by: [0, 0, -60], all: true, under: 0, h1: '1' }); await shot('still-60'); assert.deepEqual(await moved(180), { by: [0, 0, -180], all: true, under: 0, h1: '0' }); await shot('still-180');
    assert.equal(await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return Math.round(r('#title .splash .pic').top - r('#title .splash').top) + (r('#title .splash .pic').bottom > r('#title .lift').top ? '' : ' too short'); }), '-36', 'the picture goes a fifth as far, and never ends above the sheet');
    await page.emulateMedia({ reducedMotion: 'reduce' }); assert.deepEqual((await moved(60)).by, [-60, -60, -60]); await page.emulateMedia({ reducedMotion: null }); await moved(0); assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.names .lbl') || document.querySelector('.facts .lbl')).textTransform), 'none');
    // the name over the cover, the two measures side by side, all of it above the sheet, which the button straddles
    const stage = () => page.evaluate(() => { document.querySelector('#title').scrollTop = 0; const r = (q) => document.querySelector(`#title ${q}`).getBoundingClientRect(), a = r('.score .pieces'), b = r('.so-far .pieces'), l = r('.lift'), m = r('.main-act'), s = r('.splash'); return { same: Math.abs(a.top - b.top) + Math.abs(a.width - b.width) < 1, over: b.bottom <= m.top - 12, half: Math.abs((m.top + m.bottom) / 2 - l.top) < 1, full: s.left === 0 && s.right === innerWidth && s.top === 0 && s.bottom >= l.top + 12 && l.left === 0 && l.right === innerWidth, short: l.top < innerHeight / 2, cut: !!document.querySelector('#title h1.cut') }; });
    assert.ok(await page.evaluate(() => { document.querySelector('#title').scrollTop = 0; const h = document.querySelector('#title h1'), was = h.textContent; h.textContent = 'Short'; const at = document.querySelector('#title .lift').getBoundingClientRect().top; h.textContent = was; return at > 250 && at <= 340; }), 'the cover leaves room for the rest');
    const good = { same: true, over: true, half: true, full: true, short: true }; assert.deepEqual(await stage(), { ...good, cut: false });
    for (const [name, cut] of [['A Name That Takes Two Lines Here', false], ['The Exiled Heavy Knight Knows How to Game the System and Then Some More Words Until No Cover Could Ever Hold Them All, Volume Edition', true]]) {
      await page.evaluate((x) => { document.querySelector('#title h1').textContent = x; dispatchEvent(new Event('resize')); }, name); assert.deepEqual(await stage(), { ...good, cut }, name); await shot(cut ? 'name-cut' : 'name-two'); }
  });
  await step('the row of kinds keeps one height while they grow and shrink', async () => {
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Catalog');
    const seen = await page.evaluate(async () => { const row = document.querySelector('.kinds'), all = new Set(), low = []; for (const k of ['ja', 'ko', 'zh', '']) { document.querySelector(`[data-kind="${k}"]`).click(); for (let n = 0; n < 25; n++) { await new Promise(requestAnimationFrame); all.add(Math.round(row.offsetHeight * 2) / 2); low.push(row.offsetHeight - Math.max(...[...row.children].map((c) => c.offsetTop + c.offsetHeight - row.offsetTop))); } } return [[...all], Math.min(...low)]; });
    assert.equal(seen[0].length, 1, JSON.stringify(seen)); assert.ok(seen[1] >= -1, JSON.stringify(seen));
  });
  await step('a title\u2019s history is cleared, once you say so', async () => {
    await page.evaluate(() => { while (Komiku.back()); }); await page.click('.tabbar >> text=Catalog'); await page.fill('#find', ''); await page.evaluate(() => { Store.setPref('unseen', false); }); await page.waitForTimeout(900);
    await page.click('#covers .cover:nth-child(2)'); await page.waitForSelector('[data-chapter]'); if (await page.locator('[data-act="unread"]').count()) { await page.click('[data-act="unread"]'); await page.click('[data-act="forgotten"]'); }
    assert.equal(await page.locator('[data-act="unread"]').count(), 0); await page.click('[data-chapter="1"]'); await page.waitForSelector('.sheet.ok'); await page.waitForTimeout(400); await page.evaluate(() => Komiku.back());
    await page.evaluate(() => { const t = Store.reading()[0]; Store.toggleMark(t.title, t.chapter, 0); }); const id = await page.evaluate(() => Store.reading()[0].title.id); await page.waitForSelector('.so-far'); await page.waitForTimeout(400); await shot('history');
    await page.click('[data-act="unread"]'); await page.waitForTimeout(500); await shot('history-ask'); await page.click('.dialog >> text=Keep it'); assert.equal(await page.locator('.so-far').count(), 1);
    await page.click('[data-act="unread"]'); await page.click('.dialog [data-act="forgotten"]'); assert.equal(await page.locator('.so-far').count(), 0); assert.match(await text('.main-act'), /Start reading/i); assert.equal(await page.locator('#title .row.done').count(), 0);
    assert.deepEqual(await page.evaluate((id) => [Store.place(id), Store.hasHistory(id), Store.marksOf(id).length, Store.reading().some((r) => r.title.id === id)], id), [null, false, 1, false]); await page.evaluate(() => { while (Komiku.back()); });
  });
  await step('in Spanish, the app and what the services wrote', async () => {
    const all = []; // everything seen, to look for English left behind
    const see = async (name) => { all.push(...(await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.offsetParent !== null).flatMap((e) => [e.getAttribute('aria-label'), e.placeholder, ...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim())]).filter(Boolean)))); if (name) { await page.waitForTimeout(500); await shot(`es-${name}`); } };
    await page.addInitScript(() => { window.felt = []; window.KomikuAndroid = { feel: (kind) => window.felt.push(kind), tabs: (tall) => { window.tall = tall; }, bars: () => '31,24', files: () => '[]', locale: () => 'es-CO' }; });
    await page.reload(); assert.equal(await page.getAttribute('html', 'lang'), 'es'); assert.equal(await page.evaluate(() => window.tall === document.querySelector('.tabbar').offsetHeight && window.tall > 70), true, 'the phone is told where its scroll bar ends'); assert.equal(await page.evaluate(() => document.querySelector('.tabbar').offsetHeight + getComputedStyle(document.documentElement).getPropertyValue('--inset-top')), '9631px', 'clear of the bars'); await page.click('.tabbar >> text=Ajustes'); assert.equal(await page.locator('[data-act="speak"]').count(), 0);
    const felt = async (press) => { await page.evaluate(() => { window.felt = []; }); await press(); return page.evaluate(() => window.felt.join()); }; // one light tick each, never two
    assert.equal(await felt(() => page.click('.tabbar >> text=Mi lista')), 'tap'); assert.equal(await felt(() => page.click('#page-favourites .seg button >> nth=1')), 'switch'); assert.equal(await felt(() => page.click('.tabbar >> text=Catálogo')), 'tap');
    assert.equal(await felt(() => page.click('[data-act="filters"]')), 'tap'); assert.equal(await felt(() => page.click('[data-act="filters"]')), 'tap'); assert.equal(await felt(() => page.click('[data-kind="ja"]')), 'tap'); await page.click('[data-kind=""]'); await page.click('.tabbar >> text=Ajustes');
    await until(() => document.querySelector('.tabbar').innerText.includes('AJUSTES')); await see('settings'); await page.click('.tabbar >> text=Mi lista'); for (const k of [2, 1, 0]) { await page.click(`#page-favourites .seg button >> nth=${k}`); await see(k === 2 && 'shelves'); }
    await page.click('.tabbar >> text=Catálogo'); await page.waitForSelector('#covers .cover:nth-child(9)'); await see('catalog'); if (!(await page.locator('.tiles-by').count())) await page.click('[data-act="filters"]'); await see('filters');
    for (const k of ['origin', 'lang', 'status', 'demo', 'year', 'author']) { await page.click(`[data-pick="${k}"]`); await see(); await page.evaluate(() => Komiku.back()); }
    await page.click('[data-act="sort"]'); await see(); await page.evaluate(() => Komiku.back());
    await page.click('[data-pick="tags"]'); await page.waitForSelector('.tag-row .sign'); await page.click('.sign[aria-label="Incluir Isekai"]'); await page.fill('#tag-find', 'fantasia'); await page.click('.sign[aria-label="Incluir Fantasía"]'); await page.fill('#tag-find', 'miste'); await page.click('.sign[aria-label="Dejar fuera Misterio"]'); await page.fill('#tag-find', '');
    assert.equal(await text('#tag-sum'), 'Con Isekai y Fantasía, sin Misterio'); await see('tags'); await page.click('[data-row="done"]'); assert.deepEqual(await page.locator('#picked .tag').allInnerTexts(), ['ISEKAI', 'FANTASÍA', 'SIN MISTERIO']); await see(); await page.click('[data-act="clear"]'); await page.click('[data-act="filters"]');
    await page.waitForSelector('#covers .cover:nth-child(9)'); await page.click('#covers .cover:nth-child(1)'); await page.waitForSelector('[data-chapter]'); assert.match(await text('#title .tell'), /^A keeper finds/); assert.match(await text('#title .tags'), /Misterio/i);
    await page.waitForSelector('[data-like]'); await see('title'); await page.evaluate(() => document.querySelector('[data-like]').scrollIntoView()); await see('title-end');
    await page.evaluate(() => { document.querySelector('#title [data-act="list"]').click(); }); await see('shelf'); await page.evaluate(() => Komiku.back()); if (await page.locator('[data-act="offline"]').count()) { await page.evaluate(() => document.querySelector('[data-act="offline"]').click()); await see(); await page.evaluate(() => Komiku.back()); }
    await page.evaluate(() => document.querySelector('#title [data-chapter]').click()); await page.waitForSelector('.sheet.ok'); await turn(2); await page.evaluate(() => { if (!document.querySelector('#reader.more')) document.querySelector('.r-words').click(); }); await see('reader'); await page.evaluate(() => { document.querySelector('.pages').scrollTop = 1e6; }); await page.waitForTimeout(400); await see('end'); await page.evaluate(() => { while (Komiku.back()); });
    if (process.env.WORDS) console.log([...new Set(all)].join('\n'));
    const left = [...new Set(all)].filter((x) => /\b(the|and|of|with|your|from|chapters?|titles?|pages?|by|to|is|are|search|remove|any|none)\b/i.test(x) && !names.some((n) => x.includes(n)) && !/Harbour|Keepers|A keeper|The lamp|lamp|Google|MangaDex/.test(x)); assert.deepEqual(left, []);
  });
  assert.deepEqual(errors, []);
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
