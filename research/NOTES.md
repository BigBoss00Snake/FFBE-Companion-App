# Research notes (2026-11-30)

## Reference app: BF Companion for Android (v5.6.110)
- An Android WebView wrapper: `classes.dex` is 30 KB, and the app is `assets/www/` = one `index.html` (590 KB)
  + `data/*.json` (14 MB) + `thumbs/` (168 MB, 12k images) + `static/` (game UI art, the Rodin font).
- Item data shape (`items.json`): `get: [{kind, text, total, drops: [{p: "Area › Dungeon › Quest", c: chance %, n: count, b: boss, w: how}]}]`.
  Live where-to-get comes from `usrc.json`, and crafting from `recipes.json` (`id: [zel, [[mat, n], ...]]`).

## FFBE facts used
| Fact | Value | Source |
|---|---|---|
| Global end of service | 30 Oct 2024 | Gematsu 2024-08 |
| Japan end of service | 31 Oct 2025 | Gematsu 2025-08 |
| Eithne ID / number | 401016507 / 8456, 8458 | wiki Eithne infobox |
| Eithne rarity, role | NV → NV+, Magic Attacker, FFBE original | wiki |
| Eithne Global release | 27 June 2024, with Fundamental Force (both NV) | wiki Update Schedule |
| Time-limited | No | wiki Unit List |
| Acquisition | Rare Summon | wiki |
| NV rate model | NV crystal 3% total; each featured NV +1%; off-banner = 3% − featured | wiki Summon (since 2021-03-18) |
| Multi-summon | 5,000 Lapis, first pull boosted to 4★+ | wiki Summon |
| Azure Pearl use | 300 for NV → NV+ (+3,000,000 Gil) | wiki Azure Pearl, Eithne |
| NV+ on Global | 7 March 2024 (Japan 30 Sept 2023) | wiki Update Schedule |
| Launch gift | 600 Azure Pearls with Avalanche's Tifa, 14 Mar 2024 | @FFBE_EN 1768235793632674138 |
| CoW events | 6 × 100 pearls at rank 28/49/53/56/62/82 | wiki event pages |
| WoV events | 6 × 100 at 525k–2M points | wiki |
| Path of Vengeance | 2 × 300 | wiki |
| Land Swarming w/ Omega Spawn | 5 × 300 + event shop 50 certificates each, no limit | wiki |
| SBB EXT (4 Jul 2024) | 300 each × 4 trials (mission 3) | wiki SBB pages |
| Trust Coin shop | 10 pearls / 400 coins, limit 30 | wiki |

## Not recorded anywhere we could reach (shown as such on the site)
- The in-game **title** of Eithne's banner and its **end date**. The wiki's featured-summon archive stops in April 2023.
  The site names it "Eithne & Fundamental Force featured summon" and marks it Inferred.
- Whether that banner had a step-up variant.
- Eithne's Japanese release date (the `Eithne/JP` wiki page doesn't exist).
- STMR "Dearest Memories" effects (not pulled for this test).

## Access notes
- WebFetch on exvius.fandom.com returns HTTP 402. The MediaWiki API answers plain curl:
  `https://exvius.fandom.com/api.php?action=parse&page=<Title>&prop=wikitext&format=json`.
- Fandom serves images as WebP even when the name ends in .png, so check with `file` and rename.
- `asset-urls.tsv` lists every downloaded image and its source URL.
