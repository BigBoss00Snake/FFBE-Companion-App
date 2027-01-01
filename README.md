# FFBE Companion

A fan-made companion for **Final Fantasy Brave Exvius**, as a website, an installable app (Android,
desktop) or a Docker image.

Link: https://bigboss00snake.github.io/FFBE-Companion-App/

Please note that this project is vibed coded. If that is an issue for you, then you are more than welcome to not engage. All updates by me would be vibe coded or otherwise. **NOTE/MOTO**: Ai is but a tool. How you use it and how it's implemented is what makes the difference.

> **Fan project.** This project does not own the rights to any characters, names, logos or artwork.
> FINAL FANTASY BRAVE EXVIUS and all related content are © SQUARE ENIX CO., LTD. All rights reserved to
> SQUARE ENIX. Not affiliated with Square Enix or gumi. See [NOTICE.md](NOTICE.md).
>
> **Based on BF Companion.** A fan adaptation of [BF Companion](https://github.com/Nervequakes/BF-Companion)
> for FFBE. All credit for its layout, design and intuitive approach goes to the BF Companion project and team.
>
> **Exvius Offline.** Exvius Offline data and files are used from the FFBE Offline repo
> ([Exvius Offline by Elvlin](https://github.com/Elvlin/exvius-offline)).

It answers two questions for each entry:

- **Units:** where to pull them, which banner, the rate per pull, and the odds over N pulls.
- **Items:** every recorded way to get them, how many each source gave, and what they're for.

And it keeps track of your own account:

- **Two sides:** a header toggle switches between the **Official** archive of the original game and
  **Exvius Offline**, the fan project that keeps FFBE playable. Each side keeps its own My Box and teams.
- **Campaign** (`#/campaign`, Exvius Offline side): import a save from [Exvius Offline](https://github.com/Elvlin/exvius-offline) to see
  your story progress (every world, area, dungeon and mission, with challenges won), the events you played and
  your lifetime records. The same import fills **My Box** with your units and vision cards and the **Team Builder**
  with your parties.
- **Story tracker and map** (`#/account?tab=story`, `#/map`, Exvius Offline side): side quests, chests, vault strongboxes and keys, missions,
  recipes, espers and Colosseum rounds per place, read from the save or ticked by hand. Places not reached yet show as ???;
  showing them asks first (spoilers). `site/app/story.js`; data `tools/ffbe-story.mjs`, map pictures `tools/ffbe-maps.py`.
  Ticking by hand is off until its box is ticked. Town texts, shops, marked maps and mission details: `tools/ffbe-story-info.mjs`.
- **My Box** and the **Team Builder** also work by hand, with no save at all.

Dataset: **11,684 items, equipment and materia** (Global + Japan-only) with exchange shops, quest rewards, crafting and published rates. Plus 1,895 units (summonable, story and event units), 780 summon banners, 360 vision cards (and 3 only Exvius Offline has), 21 espers and 102 expeditions (see below).

> FFBE's servers are closed (Global on 30 Oct 2024, Japan on 31 Oct 2025), so the site works
> as an archive. The engine itself doesn't care: set `status.state` to anything other than
> `"archived"` in a live game's `game.json` and the archive notices disappear.

## Use it

The whole app is static files in `site/`. Any web server works; there is no backend, no account and no tracking.

### As a website (GitHub Pages)
1. Push this repository to GitHub.
2. In the repository's **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Every push to `main` that changes `site/` publishes it (`.github/workflows/pages.yml`) at
   `https://<user>.github.io/<repo>/`. The app uses relative paths, so the sub-folder address works.

### On Android (or as a desktop app)
Open the GitHub Pages address (or any HTTPS copy) in Chrome and choose **Install app** (or
**Add to Home screen**). It then opens full screen with its own icon. Pages you have opened keep working
without a connection (`site/sw.js`): code and data are fetched fresh when online, art is kept once loaded.
Installing needs HTTPS (or `localhost`), so a plain `http://<pc-ip>:8820` address on your network will open
but can't install.

### With Docker
```
docker compose up -d
```
Open http://127.0.0.1:8820. The `site/` folder is bind-mounted read-only, so editing data or
code needs only a browser refresh. Stop it with `docker compose down`. To reach it from another device on
your network, change the port line in `docker-compose.yml` to `"8820:80"`.

Or build a self-contained image (no bind mount):
```
docker build -t ffbe-companion .
docker run -d --name ffbe-companion -p 8820:80 --restart unless-stopped ffbe-companion
```
Pushing a version tag (`git tag v1.0.0 && git push --tags`) also builds the image for amd64 and arm64 and
publishes it to `ghcr.io/<owner>/<repo>` (`.github/workflows/docker.yml`).

### Download a release
The [Releases page](../../releases) has, for every version:
- **Android app** (`ffbe-companion-v<version>.apk`): the whole site inside, works with no connection. Open it on the
  phone and allow installing from your browser or Files app. New versions install over the old one and keep your box.
  When opened (at most once an hour), and from *Account → Save & updates → Check for updates*, the app asks GitHub for a
  newer release and offers **Install** / Later / Skip: it downloads the APK, checks its SHA-256 against the release's
  `SHA256SUMS.txt`, and opens Android's installer (allow "Install unknown apps" for FFBE Companion once).
- **Web build** (`ffbe-companion-web-…zip`): the `site/` folder for any static host.
- **Docker image**: `docker run -d -p 8820:80 ghcr.io/<owner>/<repo>:<version>`, or download
  `ffbe-companion-docker-…tar.gz` and `docker load -i` it. Tags: `<version>`, `latest`.

### Anything else
`python -m http.server -d site 8820` (or any static server) works too. It must be served over http(s):
opening `index.html` from disk (file://) blocks the data fetches.

## Layout

```
site/
  index.html              shell page (loads app/main.js)
  manifest.webmanifest    install as an app (name, colours, icons/)
  sw.js                   service worker: offline reading, network-first code and data
  app/                    THE ENGINE: game-agnostic, reused for every game
    core.js               data loader, storage, DOM builder, odds maths, typo-tolerant search
    views.js              pages: home, units, unit, items, item, banners, banner, event, search, about
    main.js               boot, header/nav shell, hash router
    save.js               save import (zip/folder/json) and the Campaign page
    app.css               components; reads only theme tokens
  games/
    index.json            list of games + the default
    ffbe/                 ONE GAME = ONE FOLDER
      game.json           name, server status, currency, rarities, elements, acquisition methods,
                          summon rate model, multi-pull price, nav, sources
      theme.css           colour, font and shape tokens (+ @font-face)
      save.js             reads this game's save export for app/save.js
      assets/img|fonts    the game's own icons and sprites, fonts
      data/
        units.json        index: positional arrays (small, always loaded)
        units/<id>.json   one detail file per unit (loaded on open)
        items.json        index
        items/<id>.json   one detail file per item
        banners.json      banners: featured units, dates, evidence
        events.json       events and shops referenced by how-to-get rows
research/                 raw notes and asset URLs behind the data
tools/                    the data builds (Node in Docker); tools/cache/ is not committed
```

## Adding new content (events, units, summons, items, shops)

Every kind of page has **one template**: `site/app/template.js` lists what a unit, item, event, summon, shop, vision card and
esper consists of, and one view draws all pages of that kind. Nothing gets a page of its own.

When Exvius Offline releases a new version (`node tools/eo-update.mjs check` says so and prints the notes of **every**
release since the pinned one; the GitHub workflow that opened an issue, and so sent an email, runs by hand only since
2026-12-17):

1. `node tools/build.mjs new` fetches the release, builds everything in the right order until nothing changes any more,
   measures new pictures, and checks every record. If a step fails, the data is put back as it was.
   The pull trusts neither the tag nor the tagged commit's data pointer blindly: the v0.2.11 tag sat on the v0.2.10
   commit, so it takes the commit whose message names the release, and main's `data/latest.json` when that is newer and
   names only packs of this release or older.
2. Read the list of **NEW** records it prints: `✓` is complete, `!` says what is missing and which tool fills it in.
   Then the **link and coverage check** (`node tools/check-links.mjs`, also run by `check.mjs`; full lists in
   `tools/cache/link-report.md`). It fails when something the source has didn't reach the site, or a link leads nowhere:
   units dropped from summon pools, featured units or shop units with no page, one-way links (a summon or shop that has
   a unit missing from that unit's page), unit fragments that don't name their unit, names written as a number
   ("Item 882000170"). It also lists, for a person to look at: units with no way to get them, title-case names in the
   release notes that aren't in the search index, and fields or records that are new upstream and that no build step
   reads (information the site doesn't show yet).
   Last the **sections check** (`node tools/eo-moves.mjs`, also run by `check.mjs`; full list in `tools/cache/moves-report.md`):
   it compares the release before with the new one and lists every summon, event and shop that moved to another season or tab,
   was renamed, got another date, is new or is gone, and every unit featured in other seasons, given another way, or no longer
   had at all. A move is news: the build already shows it in its new place. It **fails** when the site has a summon or event in another
   section than the release does, lacks one, or has no name for a section (a new season: add it to `SEASON` in
   `site/app/offline.js`). `node tools/eo-moves.mjs <old> <new>` compares any two saved releases (folders in `tools/cache/offline`).
   The pull also fetches a banner picture again when a newer pack replaced it under the same name.
   **Pictures of a new Exvius Offline release** (2026-12-21): its own units, cards, fragments and some event banners sit inside
   `.cpk` packs, which the pull does not open. When a new record lacks a picture, look for the newest `unit*_common.cpk`,
   `item*_common.cpk`, `visioncard*_common.cpk` and `native/en/sd/area/*.cpk` of the release in `tools/cache/offline/packs-index.json`,
   fetch each with `remote-zip.py get` into `tools/cache/cdn/<release>/cpk/`, and in the `ffbe-ocr` image run:
   `cpk_extract_all.py <cpk folder> <out folder> "<names>"`, `eo-art.py <out folder>` (puts each picture in its place and lists the
   units to render), then `ffbe-anim.py tools/cache/cdn/anim-eo site/games/ffbe/assets/units/<idle|anim|battle> tools/cache/cdn/anim-ids-eo.txt <idle|standby> <webp|png>`
   (idle webp, anim standby webp, battle standby png) and `ffbe-attack.py`. `node tools/build.mjs from offline` measures the rest.
3. `node tools/check.mjs pages` opens every main page (lists, My Box empty and filled, Team Builder, Account) and the page of every new
   record, on a computer and a phone screen. Run it before every release too.
   `node tools/check.mjs tabs` presses the tabs, chips and menus of every kind of page and watches them frame by frame (about 15 minutes);
   run it after changing how a page draws itself.
4. `node tools/check.mjs accept` when all is well: from then on only later records count as new.

`node tools/build.mjs` does the same without fetching (after a change in a tool or a hand-written file), and
`node tools/build.mjs from team` starts at a step. A new record can't break a page: `load()` in `core.js` gives every record the
fields its page reads (`fill()`), so what is missing is an empty spot. `node tools/check.mjs broken` proves it: it takes every
field away, one at a time, and opens the page; run it after changing a page.

**A page needs a new field?** Add it to `site/app/template.js` first (`!` must be there, `?` wanted, `*` only some have it),
then to the tool that builds the record, then to the page.

## Adding another game (the template part)

1. Copy `site/games/ffbe` to `site/games/<newid>`.
2. Edit `game.json`: name, `status`, `currency`, `rarities` (with crystal or rarity labels),
   `elements`, `methods` (acquisition tags and their tone), and `summon.rateModel`
   (per-featured and total rate for each rarity) plus `summon.multi` (pulls and price).
3. Rewrite `theme.css` tokens from that game's own art (palette ramps, two fonts, element colours).
4. Fill `data/`, keeping the same shapes (see the FFBE files as the reference).
5. Add `{ "id": "<newid>", "name": "..." }` to `games/index.json`, then open `/?game=<newid>`,
   or make it the `default`.

No engine change is needed for a game whose banners work as "each featured unit gets X%".
A game with pity or sparks would need one more field in `rateModel` and a branch in `odds`
(`app/core.js`).

## Item database (all items, equipment, materia)

**Granted skills (since 2026-12-01):**
- An equipment or materia record only says "Grant 'X' passive". Each item file now has `grants: [{ name, type, mp, effects }]` from the skill tables, and the item page shows them under the effect lines. That covers 6,460 skills on 5,080 items.
- Cooldown abilities ("Unlock X on turn 1 [5 turns CD]") also get X's own effects (59 of them).
- Effect codes the datamine never worded would fall back to the wiki's wording from the cached unit pages. None needed it.
- The datamine's "Unknown skill (0)" empty-slot placeholder is dropped.
- The items build imports `wikiUnitPage` from `ffbe-units.mjs`. Run `ffbe-units.mjs pages` once first, and rebuild units → offline → extras → team after an items rebuild.

`tools/ffbe-items.mjs` builds it. It runs in Docker and caches everything it downloads under `tools/cache/`:

```
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-items.mjs fetch   # datamines (Global + Japan)
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-items.mjs wiki    # wiki "How to obtain" + event pages
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-items.mjs events  # Japan event pages + Update Schedule
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-items.mjs banners # event banner art into assets/banners/
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-items.mjs icons   # icons into assets/icons/
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node --max-old-space-size=4096 tools/ffbe-items.mjs build
```

What each page shows, and where it comes from:

| Section | Source | Exact? |
|---|---|---|
| Exchange (shop, price, amount) | datamine `currency_exchange.json` | yes |
| What it buys (for coins, medals, tickets) | the same, reversed | yes |
| Quest rewards (clear + mission rewards) | datamine `missions.json` + `dungeons.json` + `worlds.json` | yes |
| Crafting (recipe, materials, time) | datamine `recipes.json` | yes |
| Trust rewards, awakening uses | datamine `units.json` | yes |
| Published drop rates | % tables on wiki event pages | yes, where the game listed them |
| Other sources (chests, monster drops, exploration, towns) | wiki "How to obtain" / `{{#invoke:Data}}` | places only: FFBE never published these rates |
| Enemies and drops of Exvius Offline events | `tools/eo-battles.mjs`, from the offline app's battle tables (`source/server/content/battle/*.tsv`, `event_encounters.json`, `event_battles.json`) | the chance recorded per item |
| Bestiary, "Dropped by" on item pages | `tools/eo-bestiary.mjs`, `tools/ffbe-bestiary.mjs`: the same battle tables for every quest; names, descriptions and pictures from the game's monster dictionary and monster packs (`tools/ffbe-monsters.py`) | the chance recorded per item |
| Enemies and drops of Official events | `tools/eo-official.mjs`: the original fights in the same tables, checked against the wiki's bosses; fights Exvius Offline rebuilt show names only, ones it made up are left out | the chance recorded per item |

### Searching items by what they do (2026-12-18)
- `tools/ffbe-itemtags.mjs` (build step `itemtags`, after the texts are final) reads every effect line into `data/item-tags.json`: 215 tags in nine groups (element and status resistance, killers, stat bonuses, equipment boosts, weapon element, passive effects, abilities), each with its amount. `*` marks an amount that needs a condition, `!` one only some units get. `-v` lists the lines it couldn't read.
- **Vision cards** (2026-12-19): the same step writes `data/visioncard-tags.json` from every ability of a card, at its last level. `T.vision()` in `effect-tags.mjs` puts a card's wording into the items' wording first (`vcParts` in `fx.js`).
- **Doublehand and dual wield:** `True Doublehand: ATK` is any boost for holding one weapon, `True Dual Wield: ATK` for two, and `: any stat` is the best of the six. A boost that asks for one kind of weapon ("a single axe", "a one-handed weapon") counts as having a condition. `hand` says how many hands a weapon takes.
- **Adding up:** amounts under the same condition, or for the same units, are added; different ones are not (the best counts).
- `site/app/itemfx.js` (no page, tested by `tools/check-search.mjs`) turns "light shield fire resistance" into a type and a tag; the tag's other names ("fire res", "tdh", "dodge") are in the builder. `filterSheet` groups can take `multi: true`.
- **Who a bonus is for:** one piece in six grants a passive that only works for some units. `grants[].req` and `gear.json` name them the same way ("u:" units, "g:" gender, "r:" a rule in `party-rules.json` → `items`); `partyrules.js` `reqOk` / `reqSay` read it for the item page, the stats and the gear picker. Four rules are in no table we have: their bonus isn't counted, and the page says so.

### Skills (`#/skills`, `#/skill/<name>`)
`tools/ffbe-skills.mjs` (build step `skills`) gathers every ability, spell, passive, Limit Burst, latent ability and leader skill from the unit, item, esper and vision card files: `data/skills.json` (the list, with effect tags) and 128 files in `data/skills/` by a hash of the name (`skillkey.js`) that say who has each version. A version is one exact set of effects before enhancing, with what each enhancement step makes of it (`up`); a name with different effects has several. Pictures are the game's own for each skill (`ic`, carried from the datamine record by `iconOf` in `skill-text.mjs`), copied from the content-server dump when the site lacks one. A Brave Shift form counts as its unit. `tools/effect-tags.mjs` is the effect reader it shares with the Items page. `check-search.mjs` holds a sample of holders against their own files, both ways.

## Units and summon banners

`tools/ffbe-units.mjs` builds them, after the item steps have run:
```
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-units.mjs wiki    # Unit List, Summon page, Japan unit pages
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-units.mjs art     # unit icons, sprites, archived banner art
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node --max-old-space-size=4096 tools/ffbe-units.mjs build
```
- **Units** (`#/units`, `#/unit/<id>`): 1,895 units: every summonable unit plus the 253 story, event and reward units
  that have a unit-compendium number (Rain, Lasswell, Argath, Kimahri…), marked "Story / event".
  - Each page has its release banners with the rate in force that day and the odds calculator, any shop that sold the unit (summon coins, select tickets), stats per rarity, leader skill, LB and abilities (game data), Trust rewards and awakening materials (linked to item pages), and equipment types.
- **Summon banners** (`#/banners`, `#/banner/<key>`): 780 unit releases from the wiki's Update Schedule (394 Global, 386 Japan), 736 of them with summonable featured units.
  - The game never archived banner titles, so each banner is named by its featured units and marked Inferred.
  - End dates and art exist only for the dozen banners on the wiki's Summon page.
- **Rates by era** (`game.json` `summon.eras`): rainbow 1% before 24 Nov 2017, then 3% (1% per featured), then 5% (1.5% each) from 7 Nov 2019. NV came in at 1.25% on 20 Aug 2020, rose to 2% on 3 Dec 2020, and reached 3% (1% each) on 18 Mar 2021.
  - Per-unit shares that were never published show as "not published".
  - Japan banners use the Global model as a guide, and say so.
- Hand-written pages win: `data/curated-units/<id>.json` (Eithne) and `data/banners.json`.

### Gaps the units build fills (since 2026-12-01)
Run `node tools/ffbe-units.mjs pages` once before `build`. It caches the Global wiki unit pages (948 pages, 50 per request) in `tools/cache/wiki/unit-pages.json`; the `/JP` pages are already cached by `wiki`.
- **Which datamine:** the Global datamine stopped in Sept 2024, and its records of the last releases are stubs with no stats. The build now uses whichever record has stats, Global first. This filled stats, potentials, LB, gear and trust for 151 units.
- **Normal-attack hits:** `attack_count` is a number in the datamine. The old code read it as a list, so every unit got null. Fixed, and the stats panel now shows "Normal attack: N hits (frames …)".
- **Brave Shift forms** are never on a banner. They take their normal form's release dates (`shiftOf`). The normal form is found from the wiki page's Normal / Brave Shift tabs, or else a same-named unit with the same first 7 id digits. The unit page says "Brave Shift form of X".
- **Leader skills and some passives** (e.g. "Dual Blade Mastery -Fury-") use effect codes the datamine never translated. Their wording now comes from the unit's wiki page (618 leader skills, 92 skill texts), marked "Wiki text" or with a note.
- **Still empty, with no source anywhere:**
  - Release dates for 176 units: 90 Japan entries with no data, 55 early 3★–5★ units the Update Schedule never dated, and 31 forms with no dated sibling.
  - 9 Japan-only leader skills and 4 skills.
  - LB for 12 Japan entries.
  - Japan-only skills keep their Japanese names: they never had English ones, even on the wiki. Their effect text is English.
- Build order after a units rebuild: `ffbe-offline.mjs build` → `ffbe-extras.mjs build` → `ffbe-team.mjs build` (the team step rewrites the role tags) → `node tools/ffbe-kit.mjs` (unit kit tags).
- Before a release, run the read-only audit: `node tools/ffbe-audit.mjs`. It checks that every picture path in the data exists and every linked record exists, and counts what each units, items, banners, events, cards and espers lack (full lists in tools/cache/audit.json).

## Official / Exvius Offline toggle

The switch in the header changes the whole site between the **official** archive (Global/Japan as they ran) and
**Exvius Offline**, the fan project by Elvlin (https://github.com/Elvlin/exvius-offline) that runs FFBE offline on Android.

```
docker run --rm -v "%CD%:/work" -w /work node:22-alpine sh -c "apk add --no-cache libwebp-tools >/dev/null && node tools/ffbe-offline.mjs fetch"   # pinned commit, 840 pool files, banner art (saved as WebP; without cwebp it keeps the PNG)
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-offline.mjs build
# offline-only event banners (Vortex art for events the wiki lacks): list the data packs once, then fetch just those PNGs
docker run --rm -v "%CD%/tools:/t" python:3.12-alpine python -I /t/remote-zip.py list /t/cache/offline/<first 12 of the pinned commit>/data__latest.json /t/cache/offline/packs-index.json
docker run --rm -v "%CD%/tools:/t" python:3.12-alpine python -I /t/remote-zip.py getmany /t/cache/offline/packs-index.json /t/cache/offline/event-banners.txt /t/cache/offline/event-banners
# (event-banners.txt: native/en/sd/area/event_<area>.png for each key-less event; convert to WebP in site/games/ffbe/assets/offline/events/, then build again)
# offline summon banner pictures, the same way (the list is each banner's art.banner file that the repo does not ship); WebP in site/games/ffbe/assets/offline/summons/
docker run --rm -v "%CD%/tools:/t" python:3.12-alpine python -I /t/remote-zip.py getmany /t/cache/offline/packs-index.json /t/cache/offline/summon-banners.txt /t/cache/offline/summon-banners
```
- **Pinned version:** `tools/exvius-offline.json` (repo, commit, version, date, data revision, unit table, and which
  pack each text table came from). Every tool reads it; `EO_COMMIT` still overrides the commit for a one-off build.
- **Updating to a new Exvius Offline release** (one command, then the build chain):
  ```
  docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/eo-update.mjs check     # newer release? (exit code 10 = yes, prints the notes of every release since the pin)
  docker run --rm -v "%CD%:/work" -w /work node:22-alpine sh -c "apk add --no-cache python3 libwebp-tools >/dev/null && node tools/eo-update.mjs pull"
  ```
  `pull` moves the pin to the newest release and fetches everything the build reads: the repository files at the new
  commit (the same set the old cache held), the summon pools and repository banner art (`ffbe-offline.mjs fetch`), the
  data-pack index (`remote-zip.py list`), the newest copy of each text and unit table (later packs override earlier
  ones), and the summon and Vortex event banners the site lacks (only events with no page of ours), converted to WebP.
  Then run offline → extras → rules → team → jptext → kit → save → search and the audit. Back up `site/games/ffbe/data` and
  `assets/offline` first.
- **Summon banners:** the 840 banners the offline server lists (`summon/index.json`), grouped exactly like its Summon dropdown (Permanent, Season 1 to 4, Collab) and tabs.
  - Each pool comes from its own `summon/full/<id>.json` and is expanded with the offline server's `expand_pool()` rules.
  - Every row shows chance = rate / pool total, which is what its Drop Rates screen shows.
- **Units:** an "In Exvius Offline" section lists every offline banner containing the unit, best chance first, with an odds calculator, then every other way the offline app gives it out (free claims, shops, Clash of Wills, login rewards). Story and event units say so. The original game's dated banners are not shown on this side.
- **Items:**
  - Offline shop rows come from `permanent_shops.json`.
  - Lapis bundles come from `global_bundles.json`, priced like the app: round up ($ × 120 / 0.99), never below the Lapis inside, plus 2,000 Friend Points for 100 Lapis.
  - Mixed summon pools also count as item sources.
  - Since 2026-12-07 also: exploration collection points (`field_harvests.json`, with the chance per draw), treasure chests (`field_treasures.json`), Clash of Wills level rewards, Fortuna, the daily login calendar, the login-streak ladder and the Trust Coin shop. Units get the same (`unit-sources.json`), plus `free_event_units.json`.
  - An item page on this side shows only these plus the original quests, crafting and trust rewards, and the events (with their shops and published rates) that the offline Vortex serves.
- **Lists:** the Units and Items lists keep every entry, with an "In Exvius Offline" filter and an EO mark on entries the offline app gives out.
- **Separate from the Official side:** My Box, the Team Builder's teams and the imported save are stored per side (`<game>:box` vs `<game>:offline.box`, likewise `team.last` and `account`). The Campaign page and the save import exist on the Exvius Offline side only. Saves imported before the split are moved there once (`migrateSplit()` in `app/save.js`).
- **Status:** the Offline home page shows the fan project's own status instead of "servers closed", from `game.json → offline.status` (`state: "active"` or `"ended"`, `headline`, `detail`, `endedDetail`). If the project stops, set `state` to `"ended"`: the Offline side stays, and its home page and badge say it is no longer updated.
- **Events:** the 912 events of its Vortex archive, grouped like its Filter, all always available.
- **Use:** Exvius Offline data and files are used from the FFBE Offline repo (Exvius Offline by Elvlin), credited on every page that uses them.

## Events and shops

- **Events** (`#/events`, `#/event/<key>`): 1,128 wiki event pages (1,014 Global, 114 Japan-only) with their banner art, type, period and per-server dates (from the Update Schedule).
  - Each event lists its items, grouped as **Event shop** (with price), **Published rates**, **Rewards**, **Drops** and **Treasure**.
  - 1,024 events have readable item lists, and 3,058 items link back to them.
- **Shops** (`#/shops`, `#/shop/<key>`): all 864 exchange shops, named by currency, with their full stock and prices.
  - A shop is tied to an event when its currency carries the event's name or is only priced in one or two events. 123 are tied this way.
- **Item pages** gain an "Events" section with banner thumbnails. Currency items link to their shop page.
- Event pages are keyed by the wiki title (`to-liberate-god`, `...--jp` for Japan pages). The old hand-written ids redirect through `data/event-alias.json`.

Hand-written extras (like Azure Pearl's event rewards with running totals) go in
`data/curated/<name>.json`, and the build merges them into that item's page.

## Data provenance

Everything comes from the FFBE Wiki (Fandom), read through its MediaWiki API on 2026-11-30,
plus @FFBE_EN posts for release and gift dates. Each page lists its sources. Anything worked
out rather than stated is tagged **Inferred** on the page. See `research/NOTES.md`.

## Vision Cards, Espers, Expeditions and summon banner art

`tools/ffbe-extras.mjs` builds them. Run it **after** the item, unit and offline builds, because it reads their outputs:
```
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-extras.mjs wiki    # Category:Vision Cards + Category:Espers pages, Gacha-* image list
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-extras.mjs art     # VC art, esper art + thumbnails, summon banner images
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node --max-old-space-size=4096 tools/ffbe-extras.mjs build
```
- **Vision Cards** (`#/visioncards`, `#/vc/<id>`): 360 cards (Global + Japan), 305 with art.
  - Each page shows stats at level 1 and at max level, and each ability by unlock level, with requirements in brackets.
  - Sources: the unit awakenings that give the card (EX1, EX3), exchange shops with prices, quest rewards, and the wiki's notes (summon pools, bundles).
  - Art fallback order: `VC Art-*.png`, then the animated `VC Animation-*.gif`, then the card's `Wallpaper-*`.
- **Espers** (`#/espers`, `#/esper/<id>`): 21 espers.
  - A rank switch changes the art, stats, evocation, resistances and the skill board together. An esper of an imported save opens at the rank you have it at.
  - The skill board (`site/app/esperboard.js`) is drawn with the game's own tiles. **My plan** is for trying things out (one plan per esper and side, `esper.plans`); **From your save** shows what the esper in an imported save has learned (`beasts[].board`: hex digits read from the left, node bit 0 is the first digit's highest bit). `nodesOn()` and `boardGives()` are what `stats.js` counts in a build. The page's Stats and Resistances panels follow the board through `onLearn`.
  - Boards, level caps, growth curves and stats come from the game's tables through `tools/esper-board.mjs` (`F_BEAST_BOARD_PIECE_MST`, `F_BEAST_STATUS_MST`, `F_BEAST_GROW_MST`, `F_BEAST_CP_MST`, fetched by `eo-update.mjs pull`), with the datamines where a table is missing. Names of the skills only Japan got come from Exvius Offline's English text.
  - **How to get** is a step-by-step guide per esper in `tools/esper-guides.json`, written from the wiki's esper, dungeon, town and quest pages in plain words; the extras build copies it into the esper files. Its maps (`assets/guides/`) come from the wiki's quest maps through `tools/ffbe-guide-maps.py`. Espers without a guide (Bismarck) show the wiki's notes.
  - Pictures: `tools/ffbe-esper-art.py` cuts the tiles, the portraits (`face-<esper>-<rank>.webp`) and the skill icons from the game's files in `tools/cache/cdn/`. Run it after the extras build (which lists the icons it needs), and the extras build once more if it made new portraits.
- **Expeditions** (`#/expeditions`): 102 Global expeditions by rank: cost, time, party size, reward and bonuses.
- **Unit pages** now include **Enhancements** (+1/+2 effects and materials: 1,073 units) and **Latent skills** (EP cost: 41 units). Both are built by `ffbe-units.mjs` from `enhancements.json` and `unit_latent_skills.json`.
- **Summon banner art** (`data/summon-art.json`): the wiki's 415 `Gacha-*` images are matched to banners.
  - Matching uses the featured unit names in the file name, and the upload date (between 60 days before and 120 days after the banner opened).
  - Files named with a date (`Gacha-20170818`) match by date. `7★-*` awakening banners are skipped, because they weren't unit releases.
  - Result: 283 of 736 banners have their real art. Exvius Offline banners borrow the art of the official banner with the same release date and units (399 of 840 have art).
  - Matched art is marked **Inferred** on the banner page. Every other banner shows a stage built from its featured units' icons, or a named title plate when the units have no icon (mostly Japan-only).

## My Box

`#/box`, plus an "Add to my box" button on every unit and vision card page.
- Each unit is stored as a list of copies, and every copy keeps its own rarity: 3★ to 7★, NV, NV+, and an EX level (0 to 3) for NV copies.
- The forms a unit offers come from its base and max rarity in `units.json`.
- Storage is `localStorage["<game>:box"]` = `{ v: 1, units: { uid: [{ f, ex? }] }, vcs: { id: n }, added: { key: time } }`.
- Export downloads that JSON. Import merges a file into the current box.
- Copies filled from a game save (Campaign page) carry `s: 1`, and `saveVcs` holds the vision-card counts it
  added, so importing a newer save replaces exactly those and keeps what was added by hand.

### Collection (My Box tabs Missing and Sets)
`site/app/collection.js`, `#/box?view=missing` and `#/box?view=sets`. Owned = My box plus the imported save, per side. Every version of a unit counts on its own. Sets group by game series, or by how the units are got (Offline side: the offline app's own sources, including "Free in the mailbox" for the units it lets you claim once; Official side: the game's acquisition groups).

## Team Builder

`#/team` (nav: Team; also "Build a team from my box" on My Box). Modelled on BF Revive's Team builder.
- **Party:** five slots plus a friend slot. Tap a slot to change its form, turn on **Lock in this party** (auto-pick never swaps it out), remove its equipment, remove it or open the unit page. The picker lists My Box or Every unit, sorted by how much each unit adds.
- **Auto-pick:** tries every candidate in each free slot, keeps the best, then swaps single slots until nothing improves. Two copies of one unit can both be picked when you have them and they serve the fight better (they always chain with each other), unless the quest forbids it. The friend slot is filled from every unit in the game. Undo is offered.
- **Goals** (All-round, Damage, Tanky, Easy to use) or an **event**: the event's bosses (race, HP, element and status resistances, break notes, listed attacks), "What to bring" (Covered / Partly / Missing, and who covers it), recommended types and units (from the whole game, units in your box marked) and its bonus units.
- **Potentials:** a fit % (meeting the asked level = 85%, Strong = 100%), 16 jobs as None / Light / Solid / Strong with who provides each, damage power bars, element and killer coverage, stat totals, weak spots, and why each unit is in.
- The address carries the team (`u=id~tier~pin,…&fr=&ev=&d=&goal=&pool=`), and the last team is kept in `localStorage["<game>:team.last"]`.
- Words, job types, icons, goals and the method text live in `game.json` → `team`; `app/team.js` reads no skill text.

### Who can join, and the gear auto-pick (2026-12-17)
- **Party rules:** `tools/ffbe-rules.mjs` (build step `rules`, before `team`) reads the game's own tables (F_RULE_MST, F_MISSION_MST, F_UNIT_MST in `tools/cache/offline`) into `data/party-rules.json`: each rule in words and as tests (listed units, a game series, a unit category, base rarity, a unit that must be there, barred units and vision cards, no two of the same unit, at least one Neo Vision unit, whether the friend counts), and every unit's series, categories and base rarity. `tools/ffbe-team.mjs` puts the rule on each event's fights, and adds the events only Exvius Offline has (`eo-<area>`, bosses with weaknesses and race from its encounter records) and other quests with a rule (`q-<area>`). `site/app/partyrules.js` is asked wherever a unit is chosen. An unknown unit counts as not allowed.
- **Gear:** `tools/ffbe-gear.mjs` also writes `data/gear-fx.json` (every passive line that matters, by number). `site/app/gearpick.js` is the search (no page, testable): several starts, every slot in turn, then pairs of slots. `site/app/gearview.js` builds the pool (what the save holds, or everything with a known source), picks for the party (damage dealers first; a piece is used only as often as there is one) and draws "Gear for this party" with where to get each piece. The result is a build named "Auto-pick" beside the unit's own builds.
- **One reader of effect text:** `site/app/fx.js`, shared by the stats page, the gear picker and the build, so the number shown is the number chosen by. Vision card passives count in the stats since then, where the card's condition fits the unit.
- **Checks:** `tools/check-gear.mjs` (part of `check.mjs`): totals equal the stats page's, nothing a unit can't wear, unique materia once, the rules let the right units in, two copies only where allowed.
- **Not weighed:** abilities that gear grants, morale, effects that depend on the battle, and the Brave Shift set (only the normal set is filled).

### Weapon enhancements, limits and battle bonuses (2026-12-18)
- **Enhancements** (Steel Castle Melfikya, "Item World"): up to three abilities on a weapon, kept in the build (`en: { slot: [ids] }`, `sen` for the Brave Shift set). `tools/weapon-enh.json` says what goes on which weapon (FFBE Wiki; a few older weapons from FFBE Equip's list), `tools/ffbe-weapon-enh.mjs` adds the effects from the game data -> `data/weapon-enh.json`. A save export doesn't hold them, so they are chosen by hand; auto-pick keeps those of a weapon it picks again but doesn't count them when it chooses.
- **Limits** (`stats.js`, FFBE Wiki "Effect Stacking"): passives 400% a stat (600% for NV+), equipment boosts 400%, LB fill rate 1000%, LB damage 300%, LB gauge 12 a turn, killers 300%, physical evasion 100% (magic evasion: only the highest counts), MP cost 80%. `tools/check-gear.mjs` tests them in every build.
- **Battle bonuses** are read from the effect lines by `readMore()` in `fx.js`: only what lasts, not buffs for a few turns.

### Tier List (`#/tiers`)
`tools/ffbe-tiers.mjs` (a build step after `team`) writes `data/tiers.json`: a kit score per unit at its best form, from the Team Builder's role reading (damage power, tank, healer and support levels, 30% release date for the level-based jobs), overall = best job + 35% of the second + 15% of the third, tiers by rank (S top 5%, A 12%, B 23%, C 25%, D 20%, F 15%), among all units and among Global units, overall and per role. Community lists live in `tools/tier-community.json` (names as their pages write them; matched by name, typos fixed in the script). `site/app/tiers.js` shows it, with the Units list's filters; the Units page has a Tier list button.

### Unit role tags
The wiki's role icons were thin: 149 Japan-only units had no role, and 904 units had only one. The `tags` step of `ffbe-team.mjs` (it also runs inside `build` and `units`) rewrites `role` and `tags` in `units.json`, and `roles` in `units/<id>.json`:
- **The wiki's roles stay** (kept in `wikiRoles`, so a rerun never merges twice). A generic "Attacker" becomes Physical or Magic Attacker when the skills say which.
- **Tags from skills** are added: each job the unit's top form does at Solid or better, in the wiki's words (Physical/Magic Attacker, Physical/Magic Tank, Healer, Breaker, Debuffer, Support), plus **Mitigator** and **Buffer**.
  - Breaker needs Strong breaks (75%).
  - Debuffer needs Strong imperil on 3 or more elements, because nearly every hitter imperils its own element.
- **Fallbacks:** a unit with no Solid job takes its Light jobs. A version with no data at all takes its other versions' tags.
- `roleSources` records where each tag came from. Unit pages show it as the chip's tooltip, and tags read from skills are drawn dashed. The units list's Role filter offers every tag.
- Result: every unit has a role, and 1,346 have more than one tag.

Data: `tools/ffbe-team.mjs` (`art`, then `build`; or `units` / `events` / `tags` alone). Run it after `ffbe-units.mjs build`, because a units rebuild resets the tags to the wiki's:
```
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-team.mjs art
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node tools/ffbe-team.mjs wiki
docker run --rm -v "%CD%:/work" -w /work node:22-alpine node --max-old-space-size=4096 tools/ffbe-team.mjs build
```
- `data/team-units.json`: per unit, one row per group of forms (3★…7★, NV EX0–3) that share a profile: 15 job levels, damage power (physical / magic), damage elements, imperils, imbues, party and own killers, ailments covered, stats. `data/team/<id>.json` holds the effect line behind each level.
- `data/team-events.json` + `data/team-events/<key>.json`: 885 events and 1,179 bosses (swept 2026-12-09 from today's wiki pages, fetched by the `wiki` step into `tools/cache/wiki/team-events-wiki.json`), with 233 bonus-unit tables and the needs worked out per fight. A boss's attacks are read in every form the wiki writes them: `{{mstable}}` rows, filled wikitables, and bullets (`* '''Name''': effect`) under an Abilities heading; bullets under Preemptive / Conditional / Regular attack headings become its "How it fights" pattern. Boss forms in `<tabber>` tabs share the attacks after the tabs. A fight is named by the heading above it, skipping a boss's own sub-headings and name headings (bosses of one wave form one fight). Where the wiki lists no attacks, they are taken from the same boss elsewhere (another difficulty, a rerun or the Japan page, or the same name with HP within 10×), said on the page; failing that, the page's Tips are read for how it fights. Result: 731 bosses with attacks on their page, 55 borrowed, 84 from tips, 309 with nothing on the wiki (an empty table, or no attack section at all).
- `data/battles/<key>.json` (1,067 events, same step): each Battle Infobox (energy, waves, gil, EXP, boss, clear bonus, missions with their rewards resolved to item / materia / unit / Lapis), the page's strategy bullets and the clear-video teams. The event page shows them as Battles and missions, Bosses (with a Build a team button), Strategy and Clear teams.
- **Cap to event date** (`site/app/release.js`, address `cap=1`): while ticked, `capped()` in team.js turns every pool into what it was on the event's first day on its server (`capMember`: a lower star, later gear off the build), and the build editor's pickers get the same answer (`outBy`). It never changes a save copy or My box: a unit taken back to an earlier star is a plan, and a build with gear taken off has the year in its name.
- Scoring, auto-pick and the friend are plain functions in `site/app/teamscore.js` (no page, no loading), so they can be run in Node over all events. **The friend** (`rankFriends`): every unit's fit with the party for the event or goal; among those within 2% of the best, `together()`: power in this fight, +35% for a shared chain family and damage type with one of the party's hitters, up to +25% when the party imperils its element, +20% when the leader's skill raises its stats, and a little for imperiling the party's elements. It follows the party, event and goal (`followFriend`, address `fa=0` marks one picked by hand).
- Damage power is a rough guide: 45% strongest skill × casts, 40% release era (an NV form counts from Aug 2020), 15 points if the wiki role is a damage role. Chain boosts, gear and espers are not read.

## Handbook (`#/handbook`)
Guides to the game's systems (chaining, damage, pots, awakening, crafting…), with a search, "Continue reading", recommended guides and category tabs; guides are also in the main search ("Handbook guides"). Each guide is a reviewed JSON file in `tools/handbook/<id>.json` (`_meta.json`: categories, recommended, start-here). `tools/ffbe-handbook.mjs` (build step "handbook", before "search") checks them (shape, site links, sources in `tools/cache/wiki/handbook-sources.json`, and every number of a wiki-based guide must appear in its sources) and writes `data/handbook.json` + `data/handbook/<id>.json`. Adding a guide: fetch its wiki pages into handbook-sources.json, write the JSON, run the step. The page is `site/app/handbook.js`.

## Character descriptions and skill icons (2026-12-23)
- **Units no summon gave:** `tools/unit-ways.mjs` (step `ways`, after `save`) writes `ways` into the unit files: story units from `tools/unit-story.json` (by hand, quest numbers checked), event rewards from the original game's quest tables. A new story unit: add it to unit-story.json; the build says when one is missing.
- **Descriptions:** `tools/unit-bios.mjs` (step `bios`, after `save`) writes `forms[].bio` / `bioJa` and `race` into every unit file. English from `F_TEXT_UNIT_DESCRIPTION`, Japanese from `F_UNIT_EXPLAIN_MST` (both refreshed by `eo-update.mjs`), then the wiki page's introduction. Texts known to belong to another character are listed at the top of the file.
- **On the page:** `bioDialog()` in `units.js`, opened by the i button beside the name. Consecutive forms with the same text share a chip.
- **Skill icons:** `skillIcon()` in `skillkey.js`, from each skill's `ic`. Limit Bursts share the game's `limit_00000.png` (F_ICON_MST 700000000, from the Japan `item1.cpk`); leader skills have none in the game data and get a general one.

## Languages (2026-12-18)
The globe in the header: English (default), Japanese, Bahasa Indonesia, Spanish. The choice is kept in the browser; `?lang=ja` opens a language directly. The code stays in English; text is translated where it goes onto the page (`site/app/i18n.js`, called by `h()` and `put()` in `core.js`). What has no translation stays in English.

| What | Where | Made by |
|---|---|---|
| The app's own words | `site/lang/<l>.json`: `{ "Show {0} units": "…{0}…" }`, `{0}` a value, `<0>` an element in the sentence | written and reviewed; `tools/lang/work` → `node tools/lang-merge.mjs <l>` |
| Names and item descriptions | `data/lang/<l>/names.json`, `desc/` | `tools/ffbe-lang.mjs`, official texts only: the Japan game's tables, the Global game's own Indonesian and Spanish |
| Effect lines ("Increase ATK by 20% …") | `site/app/fx-lines.js` (sentences), `fx-lang.js` (reader) | by rule; a line with an unknown part stays whole in English |
| Handbook | `tools/lang/handbook.<l>.json` → `data/lang/<l>/handbook/` | `tools/ffbe-lang-guides.mjs` |

- **Rules and glossaries:** `tools/lang/RULES.md`, `glossary.ja.md`, `glossary.id.md`, `glossary.es.md`. Terms come from the game's own texts; the ones that are our choice are marked.
- **What the game holds:** the Global "strings" lists have English, Chinese, Korean, French, German, Spanish, Indonesian and Thai. There is no Italian, in the game or in Exvius Offline (whose own tables are English only): Italian would need a glossary of our own.
- **After changing a text in the code:** `node tools/lang-extract.mjs` lists the app's texts, `node tools/lang-check.mjs <l>` says what is missing and checks placeholders, numbers, names and glossary.
- **Drafts without using a plan:** `node tools/lang-draft.mjs <l> <texts.json>` asks a local model (Hy-MT3 7B, Apache 2.0) with the glossary and the five most similar reviewed texts. Start it with `docker run -d --rm --name hy-mt3 -p 127.0.0.1:8090:8080 -v "<model folder>:/m:ro" ghcr.io/ggml-org/llama.cpp:server -m /m/Hy-MT3-7B-Q4_K_M.gguf --jinja -c 4096 --host 0.0.0.0 --port 8080`. Drafts are never final: review every one.
- **Fixed test of 60 texts:** `node tools/lang-draft.mjs <l> bench [label|placeholder|sentence]`. Closeness on 2026-12-18, Indonesian / Japanese: placeholders 84 / 64, sentences 79 / 66, no marks broken.
- **Browser tests:** `tools/ui-tests/` (language switch, weapon enhancements, screenshots), run in the Playwright image on the site's Docker network.
- **Effect lines:** `node tools/fx-cover.mjs <l> 40 20` shows the coverage, the commonest lines not covered and samples.
- **What pages still say in English:** `tools/lang-crawl.py` in the Playwright image opens every kind of page, then `node tools/lang-todo.mjs <l> <file>` takes out the names that never had an official form.
- **A new language:** one line in `LANGS` (i18n.js), a glossary, `site/lang/<l>.json`, a column in `fx-lines.js`, dates and numbers in `core.js`. The Global data also has Traditional Chinese, Korean, French, German, Spanish and Thai names.

## UI notes (engine)
- **Filter panel** (`filterPanel()` in `views.js`): labelled groups of wrapping chips, so there are no sideways sliders.
  - A group with more than about 12 options shows "+N more".
  - Wide screens open the panel. Phones fold it into one "Filters" row that names the active filters.
  - Every browser uses it: units, banners, items, events, shops, VCs, box, expeditions, and the Exvius Offline views.
- **Nav** (`game.json` `nav`): entries marked `"phone": true` sit in the phone bottom bar, and the rest open from a **More** sheet. Wide screens show every entry in the left rail.
- **Logo**: `game.json` `logo` (`mark` for the header, `hero` for home). It is the official FFBE logo from the Square Enix Latin America press site, cut out and recoloured for the dark theme (original in `research/`).
- **Events without banner art** get a title plate in the menu style, not a blank box. The Exvius Offline event list is now picture cards too.

## Game art from the content-server dumps (icons the wiki never had)

`tools/ffbe-cdn.md` has the full steps. In short:
- `tools/cdn-fetch.sh` pulls single packs out of the archive.org end-of-service dumps of both content servers.
- `tools/cpk_extract_all.py` (with `tools/cpk.py`) unpacks the game's own PNGs.
- `tools/ffbe-fill.mjs` copies whatever is still missing into `assets/` and records it in the build caches (`icons.json`, `unit-art.json`, `extras-art.json`). It only adds: wiki art already in place stays.
- `tools/ffbe-banner-ocr.py` (Docker image `ffbe-ocr`) reads each Global summon banner's creation date and printed unit names, so `ffbe-extras.mjs` can match the 2023–24 banners the wiki stopped archiving.

Coverage after the fill (2026-12-01):
| | before | after |
|---|---|---|
| Units without an icon | 211 | 0 |
| Units without a sprite | 278 | 0 |
| Items without an icon | 4,803 | 7 (their game record names no icon) |
| Vision cards without art | 55 | 0 |
| Espers without art | 1 | 0 |

- **Event banners:** events with no banner of their own borrow their series' banner (`data/event-art.json`), shown with a "Series banner" tag. "…of Unknown Origin" raids are left as title plates, because each had a different boss.
- **Summon banners:** 41 Global 2023–24 banners got their real art from the dump, so 324 of 376 Global banners now have it. The others (mostly 2016–22, older than the dump) and all Japan banners show their featured units’ full sprites.

## Unit animations
Every unit page plays the unit's idle (standby) animation, rendered from the game's own sprite sheet and timeline by `tools/ffbe-anim.py` (see `tools/ffbe-cdn.md`). A switch under it shows the still sprite instead, which is also the default for reduced-motion readers. Output is animated WebP; the same script writes GIF with `gif`.

## Unit star forms (5★ … NV, NV+, EX)
Every unit page has a Form switch, one chip per form the unit can take, and three EX stars on NV forms, like the esper rank switch. It changes the sprite and idle animation (each form has its own), the "This form" section (stats with EX added, pots, slots, LB, leader skill, resistances), the Kit's LB, and which abilities are learned yet. The address keeps the choice (`?form=NV%2B&ex=2`).
- Data: `units/<id>.json → forms` and `lbs`, written by `ffbe-units.mjs build`. A unit born NV has NV then NV+ (its NV awakening); older units have 7★, NV, NV+. A skill with `rarity "NV+2"` unlocks at EX2.
- Brave Shift: units with a shift form (`shift` / `shiftOf` in the unit file) get a Normal / Brave Shift row; each side shows its own sprite, stats, LB and ability list, and the address keeps `&shift=1`. A shift form has no EX steps of its own, so its EX stars (from the normal form) count for abilities only.
- Base: the game's own stand for the form (`unitStand()` in units.js; art cut by `tools/ffbe-stands.py`), with a Base on/off button that is remembered. Sprites are seated on it by the empty rows under their solid pixels, measured over every frame by `tools/ffbe-ground.py` (faint shadows ignored, so units that hover in the game stand on their body or aura); run it after new animations and before `ffbe-units.mjs build`. The Account party, its unit pages and the Team Builder draw units the same way through `standStage()` (units.js): the form's stand and its idle animation, seated from the unit file's `idleFoot`. The Team Builder has an Idle | Attack switch above the party (`team.motion`; Attack loops each unit's basic attack, made to loop in the browser from the play-once files), and its "Show bases" switch shares the unit page's setting. (The original SVG base, `unitBase()`, was removed on 2026-12-09.)
- Art: `node tools/ffbe-forms.mjs` copies each form's still to `assets/units/forms/<entry>.png` and writes `tools/cache/cdn/anim-ids-forms.txt`. Then render: `docker run --rm -v "%CD%:/w" -w /w ffbe-ocr python -I tools/ffbe-anim.py tools/cache/cdn/anim-gl,tools/cache/cdn/anim-jp site/games/ffbe/assets/units/anim tools/cache/cdn/anim-ids-forms.txt`. Then run `ffbe-units.mjs build` → offline → extras → team (the units build reads which form files exist).

## Account page and save import

`#/account` (formerly Campaign; `#/campaign` still works), on the Exvius Offline side only. A profile header (your in-game name, rank and wallet, with a choice of built-in icons: Rain, Lasswell, Vivi, Sora) sits over tabs (also reachable from the profile icon at the top right of every Offline page, with a menu of the sections): **Party** (the default: your parties with each unit's idle animation at the exact form it has in your save, standing on the game's own rarity stand, over the game's party background, which can be turned off), **My units** (every copy you own, each with its own page: level, LB level, EX, trust, stats with pots, doors and EX bonuses, equipment and materia including the Brave Shift set, vision card, the esper on its party slot, and named upgrades such as Darkra +3; separate from the unit database), **Story**, **Events**, **Records** and **Save & updates** (the save upload, then the app's update check). Import an Exvius Offline save export to see how far the account has come. Its units and parties go to the Offline side's My Box and Team Builder; the Official side's box is never touched.
- **What to import:** in Exvius Offline, *Save transfer > Export save* writes `Download/Exvius Saves/<name>-<date>.zip`.
  The page takes that zip, or the folder it unzips to (desktop browsers). Drag and drop works. A `campaign.json` on its
  own is refused: without its manifest it can't be verified.
- **Verification:** `campaign.json` must match the length and SHA-256 that the export's `manifest.json` records.
- **What is read:** only `manifest.json` and `campaign.json`. The zip is read in the browser (its central directory,
  then `DecompressionStream('deflate-raw')` for just those two entries); the `client/` folder (login, device and
  settings files) is never unpacked. Nothing is uploaded.
- **What is kept** (`localStorage["<game>:account"]`): profile name and rank, gil and lapis, unit and vision-card ids
  with each copy's form and EX level, party slots, espers, cleared mission ids with challenges won, and the
  `TOTAL_*` / `MAX_*` lifetime counters. Not kept: the account id, mail, purchases, login or device data.
  *Forget this save* removes it (optionally with the units it put in My Box).
- **The page:** profile and headline numbers, *Up next* (the first mission not cleared after the furthest one cleared),
  the story by world with an area list that folds open (each dungeon's missions, cleared or not, with challenge pips),
  events played (linked to event pages, with their banners), parties (each opens in the Team Builder) and espers,
  lifetime records, and the save file details.
- **My Box:** every roster copy becomes a box copy at its form (a save names a copy by its form id, the same ids as
  the unit page's Form switch) with its NV EX level. Forms the companion's data doesn't have are listed, not guessed.
- **Team Builder:** opens on the party that was in use in the game; a *Your parties in the game* row loads any of them.

How it is built:
- Exvius Offline numbers some late Japan units itself (891…/892… ids in saves). Its own unit table names them; fetch
  that one file from its data pack before the save build (about 5 MB, read by HTTP range requests, no full download):
  `docker run --rm -v "%CD%:/w" -w /w python:3.12-alpine python -I tools/remote-zip.py get https://github.com/Elvlin/exvius-offline/<pack url, see tools/exvius-offline.json unitTablePack> static/mst_decoded/F_UNIT_MST.ndjson tools/cache/offline/packs/<unitTable> (tools/eo-update.mjs pull does this)`
- `tools/ffbe-save.mjs build` (run last, after the units and offline builds) writes `data/save-map.json`
  (form id → unit id + form label) and `data/campaign.json` (story worlds in game order: regions, areas,
  dungeons, missions with challenge counts; plus the Dimensional Vortex event areas, each linked to an event page
  when one matches, and a dungeon → area map, because event mission ids come in 7 and 8 digits).
- The engine part is `site/app/save.js` (file reading, applying, the page). The game-specific reader is
  `site/games/ffbe/save.js`, named by `game.json → save.adapter`, with labels, steps and record names in `game.json → save`.
  Another game adds its own reader and campaign data; no engine change is needed.

After new event, shop or summon banners are added, run `tools/ffbe-art-box.py` (in the `ffbe-ocr` image, `python -I`): it measures where the picture sits in each file, so `banner()` in core.js can line it up. A banner it doesn't know still shows, with its empty edge.

After new unit pictures are added, run `tools/ffbe-ground.py` (the row under the feet) and then `tools/ffbe-feet.py` (how far the feet are from the picture's middle) before the units build.

Build order after a data change (`node tools/build.mjs` runs it all): items → gear → units → offline → extras → rules → team → jptext → kit → save → lb-choice → bios → icons → eo-items → recipes → tidy-text → release-dates → handbook → itemtags → skills → search. (`node tools/tidy-text.mjs [dry]` takes wiki and game markup out of every text readers see: `{{…}}`, `[[…]]`, `<br>`, `&#44;`.) (`node tools/release-dates.mjs` writes `data/release/`: when each unit form, item, esper and vision card came out on each server, for the Team Builder's "Cap to event date". It reads the wiki's Update Schedule from the cache, corrects rows with a wrong year, and places what has no date between its neighbours by id, marked `~`; it prints how far off that is on known ones.) After a **units** rebuild run everything from offline on a second time: the role ratings read the ability text, and some of it is Japanese until jptext has run (25 units' roles differ after one pass; a third pass changes nothing). Abilities that only name another one ("Unlock X on turn 1", "Use X once") are written out by `tools/skill-text.mjs`. **A new unit always uses the one unit template** (`unitView` in `site/app/units.js`; reference page: Poppy, 100029305). The offline step writes the units only Exvius Offline has in that same file layout (`eo-units.mjs`, abilities from `eo-skills.mjs`); never give a unit a page of its own. My Box has one unit page too (`boxUnitView` in `site/app/boxunit.js`; reference page: Aileen, `#/box/100005905`). On every page the stand stays in the middle and the unit is moved onto it. To refresh just those: `node tools/eo-units.mjs`, `node tools/eo-items.mjs`, `node tools/ffbe-kit.mjs`. (`node tools/eo-items.mjs` gives every item only Exvius Offline has, and every key item the battles name, a page of its own at `#/item/eo-<i|k|e|m><id>` (data/offline/items/, data/offline/eo-items.json): name, picture, description from the offline app's text tables (F_TEXT_ITEM_EXPLAIN_SHORT / _LONG, F_TEXT_IMPORTANT_ITEM_EXPLAIN_SHORT, F_TEXT_MATERIA_EXPLAIN_SHORT, fetched like the other text tables), where to get it and what it pays for; it links every record that names one, and names banner costs the offline build left as "ticket <id>". It edits offline/ and battles/ files, so it runs after icons and before search.) (`node tools/ffbe-icons.mjs` fills every picture the builds left empty from the game's own icons: items with no icon, and any record with `icon: null` (rewards, shop offers, sources), through `tools/icon-resolver.mjs`, which reads Exvius Offline's F_ITEM_MST, F_IMPORTANT_ITEM_MST and F_ICON_MST (fetched into `tools/cache/offline/text/` with `remote-zip.py get`, like the text tables) and the content-server dumps; items whose art exists nowhere take the icon of their kind from `tools/icon-fallbacks.json`. It also names the key items the offline build could only call "Item 70", and copies each offline shop's currency into `offline/item-sources.json`. Run `node tools/ffbe-icons.mjs dry` to see what it would change. It only fills empty pictures, so running it twice changes nothing.) (`node tools/ffbe-extras.mjs expeditions` rebuilds only `data/expeditions.json`.) (After `node tools/ffbe-team.mjs events`, `node tools/ffbe-team.mjs icons` fetches the pictures of event rewards the item data doesn't have, from each reward's own FFBE Wiki page ("Icon-<item>.png" or "Unit-<unit>-<stars>.png", 64 px), into `assets/icons/wiki/` with `tools/cache/wiki/reward-icons.json`; run `events` once more to use them. Rewards with no wiki picture take a sibling item's icon ("Lapis Replica (8th Anniversary)" takes another Lapis Replica's); vision cards link to their page.) (`node tools/ffbe-gear.mjs` writes `data/gear.json`: every piece of equipment and materia with its stats, who may wear it and its first passive line, so the build pickers can list, sort and check them without opening thousands of item files. It reads `items/*.json`, so it runs after items.) (`node tools/ffbe-jptext.mjs` gives Japan-only units English names for their skills, limit bursts, leader skills, enhancements, trust rewards and fragments, from Exvius Offline's English text tables; it rewrites `units/*.json` and `team/*.json`, so it runs after the units and team builds, and before kit, which reads spell names. Its inputs are fetched once into `tools/cache/offline/text/` with `python tools/remote-zip.py get <pack url> static/text_decoded/<table>.ndjson <out>` (F_TEXT_ABILITY_NAME, F_TEXT_ABILITY_EXPLAIN_SHORT, F_TEXT_MAGIC_NAME, F_TEXT_LIMIT_BURST_NAME, F_TEXT_ITEM_NAME, F_TEXT_ITEM_EQUIP_NAME, F_TEXT_MATERIA_NAME, F_TEXT_IMPORTANT_ITEM_NAME, F_TEXT_VISION_CARD_NAME) and `static/mst_decoded/<table>.ndjson` (F_ABILITY_MST, F_MAGIC_MST, F_LEADER_SKILL_MST), each from the newest pack in `tools/cache/offline/packs-index.json` that has it.) Names no source has in English (the newest Japan-only units, which Exvius Offline never imported, and which have no wiki page) come from `tools/jp-en-unofficial.json`: the companion's own translations (1,640 names, 2026-12-09), used only where Exvius Offline has nothing and shown with the Japanese in brackets ("Wild Dance (乱舞)") so readers can check them; those unit pages say so in their sources. To add or correct one, edit that file and run the step again from freshly built unit files (it leaves bracketed Japanese alone, so a second run changes nothing). (`node tools/ffbe-search.mjs` writes `data/search.json`, the search index, from the units, items, banners, events, vision cards and espers indexes, plus (since 2026-12-17) every unit's Japanese name and own ability and Limit Burst names (names more than 4 units share are left out), the quests and bosses of every event (official and Exvius Offline), Exvius Offline's own events and summons, and `tools/unit-aliases.json`; `tools/ffbe-audit.mjs` warns when it is older than any of them. **Nicknames:** `tools/unit-aliases.json` holds the other names readers type: `wiki` (from the FFBE wiki's redirect pages, checked by hand), `own` (add yours: `"<unit id>": ["name", …]`) and `words` (same meaning for any entry: a name with `christmas` also answers to `xmas`). Run `node tools/ffbe-search.mjs` after a change. **Search tests:** `node tools/check-search.mjs` (also run by `check.mjs`) searches fixed cases readers type ("rain" lists every Rain unit before any item, "cg rain", "レイン", "shining nova", a boss finds its event) and every unit, vision card and esper by its own name; add a case to its `CASES` list when a search goes wrong. The search itself is `search()` in `site/app/search-index.js` (core.js passes it on), so it runs in Node too.) (`tools/ffbe-kit.mjs` writes the unit tags: the game a unit comes from (named by `tools/games.json` from the game data's `game_id`; add a line there for a new one), the game's own unit categories (`categories` in the datamines, nine of them named from their numbers, the wiki's list where the data has none), elements, magic types, abilities, imbues, imperils, killers, chain families and equipment types, a unit's tags including its Brave Shift form's, plus `units.json → shiftOf`, which keeps Brave Shift forms out of every list. It reads the built unit files, so it runs after units and team, which both rewrite `units.json`.)

**Backgrounds** (`site/app/look.js`): the reader picks a picture for the page, the header, the menu, the party and the panel a unit stands in on its page (Account → Customization, which needs no save and also works on the Official side; the party also from the Team Builder and the Account's Party tab). The list is `game.json → look`: `pictures` (id, label, file, where it looks best, and `shade` / `edge` for bright ones: text must keep a contrast of 4.5 on every picture), `defaults`, `example` (units for the preview). A choice is kept in `<game>:look` and becomes `--lk-*` variables on `<html>`, which `theme.css` and `app.css` paint with. To add one: put it in `tools/ffbe-backgrounds.py`, run it, add a line to the list. A game without a `look` block simply has no choice.

The stands are the game's own UI art: `tools/ffbe-stands.py` cuts them from
`unit_charastand.png/.plist` and `unit_partybg_unitonly.png` in Exvius Offline's `Ver172_resources_common_tutorial.cpk`
(data pack 006, read by range requests). The save map also learns NV+ ids (`<family>27`) and Japan-server ids named in
Exvius Offline's `nv_vision_cards.json`.

## Releases and build numbers

`site/version.json` (`{ "version": "1.0.0", "build": 1, "date": … }`) is the single source of truth. The app shows it on the
About page and the home page; the Android app uses the version as its versionName and the build as its versionCode;
Docker images are tagged `<version>` and `latest`; every release file name carries the version. No build number appears on anything published (commits, tags, release titles, files, images): it stays inside the app, where Android needs it as the version code.

To release:
1. `node tools/release.mjs patch` (or `minor`, `major`, an exact `1.2.3`, or `build` for a rebuild of the same version).
   It raises the build number by one, sets the date, and renames the offline cache in `site/sw.js`.
2. Commit, then push the tag it prints: `git tag v1.0.1 && git push origin v1.0.1`.
3. `.github/workflows/release.yml` builds the APK, the web zip and the Docker image (pushed to ghcr.io, amd64 + arm64,
   plus a `docker load` file) and publishes a GitHub release named "FFBE Companion v<version>". (The build number stays inside the app only.)

Local Docker builds use the same numbers: `node tools/docker-build.mjs`.

Android signing: the release workflow signs with the repository secrets `ANDROID_KEYSTORE_BASE64` and
`ANDROID_KEYSTORE_PASSWORD` (key alias `ffbe-companion`). Every release must use the same key, or installed copies can't
update. Without the secrets the APK is debug-signed. The Android project is in `android/` (a WebView serving the bundled
site through `WebViewAssetLoader`; the internet is used only for the update check). An Android app holds at most 65,535 files, so
the build packs `site/` into a few large ones (`packSite` in `android/app/build.gradle`) and `SitePack.java` reads them in place. Build it yourself with `gradle -p android assembleRelease`
(Gradle 9.9.4, Android plugin 9.5.3, Android SDK 35, Java 17; raise Gradle and the plugin together).

## Security

Imported saves and box files are treated as untrusted: only verified Exvius Offline exports are accepted (size and
SHA-256 must match the export's manifest), zips are unpacked with size caps, CRC checks and zip-bomb protection, every field
is checked, and nothing is ever run or shown as HTML. The Android app shows only its own bundled
files and goes online only to look for and download its own updates. See [SECURITY.md](SECURITY.md).

## Credits and rights

- **Fan project:** FFBE Companion does not own the rights to any characters, names, logos, artwork or music.
  FINAL FANTASY BRAVE EXVIUS and all related content are © SQUARE ENIX CO., LTD. All rights reserved to SQUARE ENIX.
  Developed by gumi Inc. Not affiliated with, endorsed by or sponsored by Square Enix or gumi. Non-commercial.
- **BF Companion:** a fan adaptation of [BF Companion](https://github.com/Nervequakes/BF-Companion) for FFBE.
  All credit for its layout, design and intuitive approach goes to the BF Companion project and team.
- **Exvius Offline:** Exvius Offline data and files are used from the FFBE Offline repo
  ([Exvius Offline by Elvlin](https://github.com/Elvlin/exvius-offline)).
- **Game data:** the aEnigmatic [`ffbe`](https://github.com/aEnigmatic/ffbe) and `ffbe-jp` datamines (MIT), the
  [FFBE Wiki](https://exvius.fandom.com/) (Fandom, CC BY-SA), and the archive.org
  [end-of-service content-server dumps](https://archive.org/details/ffbe-eos-contentserver-archive) (see `tools/ffbe-cdn.md`).
- **Weapon enhancements:** for about 25 older weapons the wiki leaves out, from [FFBE Equip](https://github.com/lyrgard/ffbeEquip) by lyrgard (ISC).
- **Original art:** the app icon and the unit bases are original drawings made for this project.
- The same credits are on the in-app About page (`game.json → credits`) and in [NOTICE.md](NOTICE.md).

## Licence

The companion's own code (and its original icon and unit-base art) is released under the [MIT licence](LICENSE),
© 2026 FFBE Companion contributors. The licence does not cover any third-party names, characters, art or data
listed above, which belong to their owners.
