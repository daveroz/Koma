# Komiroll

An Android reader for manga, manhwa, manhua and American comics, in Spanish and English, drawn with
[Nova](https://github.com/daveroz/Nova_Visuals). For personal use: no ads, no accounts, nothing sold.

- **Catalog**: search by title, tags, readership, author, country of origin, language, year and status (in progress, finished, on
  hiatus, cancelled).
- **Any of its names**: a title is found by its name in any language, as MangaDex has them. When little matches, Komiroll
  looks for close ones: other words for the same thing in English and Spanish, a slip of the finger, a word too many, or a name only
  MangaUpdates knows. Titles with no chapters to read here are left out;
  a search only names them. Nothing opens outside the app.
- **+18 catalog**: off until you turn it on in Settings; then on its own, or together with the rest (Everything).
  Never listed: titles tagged Loli or Shota, and adult ones set in a school unless AniList says it is a college. Turned off, its titles are hidden from My list too. Wherever an adult title shows, it stands in crimson with a +18 tag.
- **My list**: the titles you star, and how many chapters came out since you last opened each. Komiroll looks when it
  opens, at most every two hours, on MangaDex.
  Beside them: what you're reading, and your shelves. One of those fills itself: On this phone, with the chapters kept
  offline and your own CBZ, ZIP and PDF files.
- **English and Spanish**: the app's words, the tags, countries and statuses follow the phone's language, or the one
  Android 13 and later lets you set for Komiroll alone (`js/i18n.js`; Android's own in `res/values-es`). A description is MangaDex's in that language when it has one; else the phone translates
  it with ML Kit, once its Spanish is there (about 30 MB, fetched over Wi-Fi the first time). Nothing is sent anywhere for it.
- **Settings**: how pages turn, notifications, the lock, the +18 catalog and backups.
- **Where you left off**: the chapter, the page and the spot on it, for the last 400 titles; a finished chapter leads to
  the next. The last one read waits at the top of the catalog. A button on a title's page clears its history.
- **Tags**: as on MangaDex, by genre, theme, format and content. Each has a plus (it must have it) and a minus (leave it out);
  those you pick most wait on top. A title's own tags lead to the rest that have them.
- **Similar titles**: measured by the tags they share, their descriptions, country, readership and author, and by what
  AniList's readers liked next.
- **Offline**: keep the next chapters of a title on the phone, from its page. Komiroll has to stay open while it fetches
  them; what is left goes on the next time.
- **Continue**: the last six titles you read take turns at the top of the catalog; tap one to go on where you left it.
- **The reader**: page by page, left to right or right to left, or top to bottom. Tap a side to turn, the middle for the
  controls, twice (or pinch) to zoom. The card at the bottom opens with a swipe up: how pages turn, dimming, and scrolling on
  its own. Swipe it down and it slides away, leaving a faint edge to pull it back by. The volume keys can turn pages too.
- **Bookmarks and shelves**: mark a page while reading, and find it on its title's page, or as a flag over the page bar while you read; put any title on a shelf of your own, which
  saves it too.
- **Backups to Google Drive**: connect an account once (Settings) and a copy of your list, places and bookmarks goes to a **Komiroll** folder in
  that Drive, every day, week or month, with the app closed too. On a new phone, connecting adds that copy first. Komiroll sees only the files
  it made (`drive.file`). Google knows the app by its package, `app.komiroll`, and its key's SHA-1, both set once in Google Cloud.
- **App lock**: the phone's own fingerprint, PIN or pattern, asked again after a minute away.
- **Notifications**: new chapters of the titles in My list, looked for every six hours or so. No names while the lock is on.
- **Blocked groups**: hide a translation group's chapters, from a title's page.
- **Also**: a data saver, private reading, and the chapters a title is missing.

## Where it all comes from

American comics are switched off by the `american` preference (`js/app.js`); titles saved from them still open.

| Service | For | Needs |
|---|---|---|
| MangaDex | Reading manga, manhwa and manhua | nothing |
| Internet Archive | Reading American comics (put away for now) | nothing |
| [Pepper&Carrot](https://www.peppercarrot.com), by David Revoy (CC BY 4.0) | Reading it, in Spanish and English | nothing |
| Your own files | Reading anything | nothing |
| AniList, then Jikan (MyAnimeList), then Kitsu | Score, chapters in all | nothing |
| MangaUpdates | Names in other languages, for search | nothing |
| Comic Vine, then Metron | Listing American series (put away for now) | your own free key or account, typed in Settings |

**Which copy is read.** The language with the most chapters to read here comes first (Spanish on a tie), and the chapters
it lacks come from the other. Inside a language, the group with the most chapters comes first. The rest stand by: when a
page won't load, Komiroll asks for it again, then goes on with the next copy at the same page.

**Limits worth knowing**

- MangaDex knows a title's original language, not its country, so a country stands for its language.
- Many popular titles there only link to their official site. Those chapters aren't shown, nor titles that have no others.
- The Archive's public-domain marks are set by uploaders and often wrong. Komiroll also asks for a date of 1963 or earlier
  and leaves out publishers and characters known to have renewed their copyright. That is a careful guess, not a legal finding.
- CBR files aren't read: convert them to CBZ.
- MangaDex asks its apps to credit it and its groups (Komiroll does, in each chapter and at its end) and to carry no ads or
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

Each push builds `Komiroll.apk` and, once signed with Komiroll's key, publishes it on the [latest release](https://github.com/daveroz/Komiroll/releases/tag/latest).
The app's typeface is Futura 100, a licensed font: `.github/futura100.tar.enc` holds it locked, and the `FUTURA100_KEY` secret (the same as
Budgetwise's) unlocks it into the APK. Without it the app shows Jost. For a build to install over the last one, both need the
same key: add the `SIGNING_KEYSTORE_BASE64` secret, Komiroll's own (the keystore's password, a colon, the keystore in base64). Without it, a build is signed with a
throwaway key, and installing it means removing the old app, with its favourites: save a backup in Settings first, and open it after.
