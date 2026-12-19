![Beanbook: track the coffees you buy, how you brew them, and rate every cup](docs/images/header.png)

# Beanbook

Beanbook is a coffee journal for your phone. Log every bag of coffee you buy, every way you
prepare it, and how each cup tasted. Over time it shows which coffees and which brew methods
you like best.

It is a web app you can install on your home screen. It works offline, needs no account, and
keeps your data on your own device.

## What you can do

- **Keep a coffee shelf.** Add each bag with its roaster, origin, process, roast level (a slider
  from light to dark), roast date, bag size, price and a photo. Optional details such as region,
  producer, variety, altitude and the roaster's tasting notes sit behind "Show more details". Mark
  a bag finished when it is empty.
- **Log each preparation.** Pick a brew method (espresso, pour-over, AeroPress, French press, moka
  pot, Chemex, Hario Switch and more, or add your own). Enter dose, water, temperature,
  brew time and grind. The brew ratio is worked out for you, and "Brew again" copies a recipe.
- **Use advanced options when you want them.** Pouring stages (start, duration, grams) for pour-over methods and settings per
  method (pre-infusion and pressure for espresso, inverted AeroPress, cold brew steep time). They are
  hidden until you tick "Show advanced options".
- **Rate and describe every cup.** Rate from 0 to 5 in quarter steps, pick tasting notes (berry,
  chocolate, floral…) and write your own notes, with Markdown for headings, bold, lists,
  checklists and links. Add a photo; you can crop and rotate it.
- **See what works.** Each coffee page compares the average rating per brew method. The journal lists
  every cup, newest first, and the Data page shows your favourite method and best coffee.
- **Earn badges.** 23 badges, many with several levels, for exploring origins and methods, brewing
  streaks, early and late cups, fresh roasts, finished bags and more.
- **Share a coffee or a recipe.** Send a coffee, a preparation, or both, with a link. The shared details are
  inside the link itself, so nothing is uploaded. The other person sees what is in it first, and shared
  preparations are kept as recipes to try, apart from their own journal, ratings and badges.
- **Own your data.** Export everything (coffees, preparations, photos, badges) to one timestamped
  file, and import it on another device. Exports from older versions always keep working.

## Privacy

Nothing is uploaded. Data is stored in the browser on your device (IndexedDB). There is no
account and no tracking. Nothing is shared with other users, unless you send someone a share link: it holds only
what you picked (never price, purchase date or photos), and anyone who has the link can read it. Use Export now and then as a backup.

## Install on your phone

Open the published site (shown under **Settings → Pages** in this repository) and choose
**Add to Home screen**. After the first visit the app also works offline.

## Development

Requires Node 20 or newer. The app has no runtime dependencies.

```sh
npm run dev           # http://localhost:5173, serves the source as ES modules, no build step
npm run build         # writes dist/: one self-contained index.html plus the files in public/
npm run preview       # build, then serve dist/
npm install && npx playwright install chromium   # once, for the two commands below
npm test              # build, then run the browser tests (smoke test and backwards compatibility)
npm run readme-image  # re-render docs/images/header.png
```

```
src/                  application source (see docs/ARCHITECTURE.md)
  app/                entry point, router, rendering, action table, event listeners
  core/               small pure helpers: dates, formatting, validation, DOM
  domain/             data schema, record normalisers, brew methods, pick-lists
  data/               state, storage, loading, example data
  features/           coffees, brews, journal, badges, backup, photos, sharing
  ui/                 icons, sheets, toasts, shared snippets
  styles/             CSS, in the order listed in styles/main.css
public/               copied into the build as is: service worker, web app manifest, icons
scripts/              build, dev server, README image renderer
tests/                browser tests; tests/compat/ holds a data snapshot of every release
tools/catalog-scraper/  coffee catalog scraper (switched off, see below)
docs/                 architecture notes and the README image
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before adding features. It explains the layers,
how a click is handled, and the rules for changing the data format.

## Releasing

Every push to `main` is a release: [`.github/workflows/publish.yml`](.github/workflows/publish.yml)
builds `dist/`, runs the tests, and only when they pass publishes it with GitHub Pages and re-renders the
header image at the top of this README.

**Data entered with any earlier release must always load in a newer one.** `tests/compat.test.mjs` opens the
stored data and the export file of every earlier release (`tests/compat/release-*.json`) and fails when a
coffee, preparation, photo, custom method or any field of them is lost or changed. Before every release:

1. Add an entry at the top of `src/features/whats-new/changelog.js` (this sets the version number).
2. If the release adds fields or methods, add them to `tests/compat/seed.json`.
3. If it changes existing data on purpose, raise `SCHEMA` with a migration (see
   [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) and list the change in `tests/compat/known-changes.mjs`.
4. If it changes share links, add a link made by this release to `tests/compat/share-links.json`. Links people
   sent must keep opening, so never edit the ones already there.
5. `npm test`, then `node scripts/compat-snapshot.mjs` to save this release's snapshot, and commit it.
   Never edit an existing `release-*.json`.

One-time setup for a new copy of the repository: **Settings → Pages → Source: GitHub Actions**.

## Coffee catalog (switched off)

An earlier version suggested coffees while typing, from a catalog built by a scraper of roaster web
shops. It was switched off because too many items that are not a single bag of coffee got through.
The scraper and its last catalog are kept in `tools/catalog-scraper/`. To try it again, run the
workflow by hand with **Update the coffee catalog** ticked, or locally:

```sh
python3 tools/catalog-scraper/beanbook_scraper.py --dry-run
```
