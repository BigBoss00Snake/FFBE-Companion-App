# unit-ways.py: "How to get" on story and event reward units, both sides, two sizes, four languages (2026-12-31).
#   docker run --rm --network finalfantasybraveexviuscompanionapp_default -v "<project>:/work" -w /work ffbe-pw python tools/ui-tests/unit-ways.py [out dir]
import sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else 'tools/cache/ui-ways'
BASE = 'http://ffbe-companion/'
import os; os.makedirs(OUT, exist_ok=True)
WANT = { # unit -> what its How to get must say (English)
  '100000102': ['Start of the game', 'Season 1'], '100000202': ['Start of the game'], '100000302': ["Bandit's Hideout", 'Season 1', 'Grandshelt', 'level 20'],
  '100000503': ['Beast in the Storm', 'Season 1', 'Dirnado'], '100000403': ['Will of the Ferocious', 'Aquapolis Olderion'], '100000703': ['Conclusion', 'Downtown Zoldaad'],
  '100000603': ['Showdown of Destiny', 'Magi Nation Mysidia'], '100025705': ['Starting on a New Journey', 'Season 2'], '100037407': ['Underground Nest', 'Season 4'],
  '207003007': ['Covert Ops', 'Power Pot'], '302000505': ['Trial of the Creator', 'Diabolos'], '401006305': ['Red Hot Music'],
  '100026103': ['Aldore Five-O'], '207001305': ['Shinra Building', 'The Town That Never Sleeps'], '401001004': ['2nd Anniversary login gift', 'Los Angeles Fan Festa'], '206000113': ['June 2016'],
  '401007505': ["Katy's Limited-Time Quests", 'four quests'], '343000107': ['Divine Light', 'October 2022'], '344000407': ['June 2-22, 2022'], '401014707': ['Passionate Performer'] }
ITEMS = { 'i300000010': ['Prism conversion', 'spare 5★ copy', 'Lightning'], 'i109201030': ['Port City Lydira', 'strongbox 4', 'War Hammer'], 'i235049400': ['The Road to Terra'], 'e1100000397': ['Daily Login'], 'i250007500': ['Actraiser'] }
STORY = [k for k in WANT if k.startswith('1000') and k != '100026103']
bad = []
with sync_playwright() as p:
  b = p.chromium.launch()
  for size, (w, h) in {'pc': (1536, 864), 'phone': (390, 844)}.items():
    for side in ('official', 'offline'):
      for lang in ('en', 'ja', 'id', 'es') if side == 'official' else ('en',):
        c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); pg = c.new_page()
        pg.on('pageerror', lambda e: bad.append(f'{size} {side} {lang}: {e}'))
        pg.goto(f'{BASE}?lang={lang}#/'); pg.wait_for_selector('main')
        if side == 'offline':
          pg.evaluate("[...document.querySelectorAll('button, [role=radio], [role=switch]')].find(x => /Exvius Offline|^Offline$/.test(x.textContent.trim()))?.click()"); pg.wait_for_timeout(500)
        for uid in (WANT if side == 'official' else STORY):
          pg.goto(f'{BASE}?lang={lang}#/unit/{uid}'); sel = '#get' if side == 'official' else '#eo-get'
          try: pg.wait_for_selector(sel, timeout=15000)
          except Exception: bad.append(f'{size} {side} {lang} {uid}: no How to get'); continue
          pg.wait_for_timeout(150); t = pg.inner_text(sel); q = pg.inner_text('.answers')
          if lang == 'en':
            for x in WANT[uid]:
              if x.lower() not in t.lower(): bad.append(f'{size} {side} {uid}: "{x}" missing: {t[:300]!r}')
            if side == 'official' and ('per pull' in t or 'per pull' in q.lower()): bad.append(f'{size} {uid}: still talks of a summon rate')
          if pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1'): bad.append(f'{size} {side} {lang} {uid}: wider than the screen')
          if uid in ('207001305', '401001004', '100000503', '100000403', '207003007', '100025705', '100037407') and (lang == 'en' or uid == '100000403'):
            pg.screenshot(path=f'{OUT}/{size}-{side}-{lang}-{uid}.png')
            pg.locator(sel).screenshot(path=f'{OUT}/{size}-{side}-{lang}-{uid}-get.png')
          if size == 'pc' and side == 'official' and lang != 'en' and uid in ('401001004', '207001305', '100000403', '100025705', '100037407', '302000505'): print(lang, uid, repr(q), '|', repr(t))
        for key in ITEMS if side == 'official' else ():
          pg.goto(f'{BASE}?lang={lang}#/item/{key}')
          try: pg.wait_for_selector('#how', timeout=15000)
          except Exception: bad.append(f'{size} {lang} {key}: no How to get'); continue
          pg.wait_for_timeout(150); t = pg.inner_text('#how')
          for x in ITEMS[key] if lang == 'en' else ():
            if x.lower() not in t.lower(): bad.append(f'{size} {key}: "{x}" missing: {t[:300]!r}')
          if pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1'): bad.append(f'{size} {lang} {key}: wider than the screen')
          # the unit Lightning is not the element (2026-12-31: 雷, Petir, Rayo)
          if key == 'i300000010' and lang != 'en' and pg.evaluate("[...document.querySelectorAll('#how .get-t')].some(x => ['雷', 'petir', 'rayo'].includes(x.textContent.replace(/\u2060/g, '').trim().toLowerCase()))"): bad.append(f'{size} {lang} {key}: the unit is called by the element')
          if lang != 'en' and 'drop rates not' in t: bad.append(f'{size} {lang} {key}: the source line is in English')
          if size == 'pc' and lang != 'en': print(lang, key, repr(t))
          if lang == 'en' and key in ('i300000010', 'i109201030'): pg.locator('#how').screenshot(path=f'{OUT}/{size}-item-{key}.png')
        c.close()
  b.close()
print('\n'.join(bad) or 'all good'); sys.exit(1 if bad else 0)
