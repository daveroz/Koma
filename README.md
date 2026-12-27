# Komiku

An Android reader for manga, manhwa, manhua and American comics, in Spanish and English, drawn with
[Nova](https://github.com/daveroz/Nova_Visuals). For personal use: no ads, no accounts, nothing sold.

- **Catalog**: search by title, genre, author, country of origin, language, year and status (in progress, finished, on
  hiatus, cancelled).
- **Any of its names**: a title is found by its name in any language, as MangaDex has them. When little matches, Komiku
  looks for close ones: other words for the same thing in English and Spanish, a slip of the finger, a word too many, or a name only
  MangaUpdates knows. Those with nothing in Spanish or English say so, and open on their official site.
- **Official**: titles whose publisher has them in Spanish (MANGA Plus, NamiComi and others), the newest chapters first, as
  MangaDex links them. Their chapters open on the publisher's site.
- **+18 catalog**: off until you turn it on in View; then on its own, or together with the rest (Everything).
  Never listed: titles tagged Loli or Shota, and adult ones set in a school unless AniList says it is a college. Turned off, its titles are hidden from Favourites and View too.
- **Favourites**: the titles you star, and how many chapters came out since you last opened each. Komiku looks when it
  opens, at most every two hours, on MangaDex.
- **View**: where you left off, chapters kept offline, your own files (CBZ, ZIP, PDF), how pages turn, and backups.
- **Where you left off**: the chapter, the page and the spot on it, for the last 400 titles; a finished chapter leads to
  the next. The last one read waits at the top of the catalog.
- **Offline**: keep the next chapters of a title on the phone, from its page. Komiku has to stay open while it fetches
  them; what is left goes on the next time.
- **The reader**: page by page, left to right or right to left, or top to bottom. Tap a side to turn, the middle for the
  controls, twice (or pinch) to zoom. It can dim the page, scroll on its own and turn with the volume keys.
- **Bookmarks and lists**: mark a page while reading; sort favourites into lists of your own.
- **App lock**: the phone's own fingerprint, PIN or pattern, asked again after a minute away.
- **Notifications**: new chapters of your favourites, looked for every six hours or so. No names while the lock is on.
- **Blocked groups**: hide a translation group's chapters, from a title's page.
- **Also**: a data saver, private reading, the chapters a title is missing, and titles its readers liked next.

## Where it all comes from

| Service | For | Needs |
|---|---|---|
| MangaDex | Reading manga, manhwa and manhua | nothing |
| Internet Archive | Reading American comics | nothing |
| [Pepper&Carrot](https://www.peppercarrot.com), by David Revoy (CC BY 4.0) | Reading it, in Spanish and English | nothing |
| Your own files | Reading anything | nothing |
| AniList, then Jikan (MyAnimeList), then Kitsu | Score, chapters in all, official links | nothing |
| MangaUpdates | Names in other languages, for search | nothing |
| Comic Vine, then Metron | Listing American series | your own free key or account, typed in View |

**Which copy is read.** The language with the most chapters to read here comes first (Spanish on a tie), and the chapters
it lacks come from the other. Inside a language, the group with the most chapters comes first. The rest stand by: when a
page won't load, Komiku asks for it again, then goes on with the next copy at the same page.

**Limits worth knowing**

- MangaDex knows a title's original language, not its country, so a country stands for its language.
- Many popular titles there only link to their official site; those chapters open in the browser.
- The Archive's public-domain marks are set by uploaders and often wrong. Komiku also asks for a date of 1963 or earlier
  and leaves out publishers and characters known to have renewed their copyright. That is a careful guess, not a legal finding.
- CBR files aren't read: convert them to CBZ.
- MangaDex asks its apps to credit it and its groups (Komiku does, in each chapter and at its end) and to carry no ads or
  paid services. Keep it that way.

## Thanks

Ideas came from [Mihon](https://github.com/mihonapp/mihon), [Neko](https://github.com/nekomangaorg/Neko) and
[Kotatsu](https://github.com/KotatsuApp/Kotatsu). None of their code is used here.

## Inside

`index.html`, `css/`, `js/` are the app: `sources.js` asks the services, `store.js` keeps what is yours, `keep.js` lines up chapters to keep offline, `reader.js` and
`app.js` are the screens. `vendor/nova/` is Nova's web kit, copied. `android/` is the shell: `MainActivity`, `Net` (what
goes online), `Files` (your own comics) and `Kept` (chapters kept offline) and `News` (notifications).

```sh
node --test tests/*.test.js                 # ranking, filters
node tests/app.js                           # the whole app in a browser, its services played (needs Playwright)
cd android && ./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

Each push builds `Komiku.apk` as an artifact of the Actions run. For a build to install over the last one, both need the
same key: add the `SIGNING_KEYSTORE_BASE64` secret, the same one Budgetwise uses. Without it, a build is signed with a
throwaway key, and installing it means removing the old app, with its favourites: save a backup in View first, and open it after.
