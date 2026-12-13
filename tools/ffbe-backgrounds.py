"""The backgrounds a reader can choose (owner, 2026-12-12: "make it an option to toggle between backgrounds"), for the page, the
header, the menu and the party. The list with labels and positions is game.json -> look; app/look.js applies a choice.

Sources (Exvius Offline's packs, tools/remote-zip.py + tools/cpk.py; the pack names are in SCENES):
  tools/cache/cdn/battlebg/x/<pack>/battle_bg_<n>.jpg     the scenes behind the game's battles (960 x 1024),
                                                          from native/common_lang/sd/battlebg/<pack>.cpk
  tools/cache/offline/client/ui/menu-bg/<name>.png        the game's full-screen menu backgrounds (640 px wide), from the
                                                          client packs: tools/cpk_extract_all.py <res> <out> "^(mission_bg|...)\\.png$"
Writes site/games/ffbe/assets/bg/<id>.webp and a small t-<id>.webp for the pickers. The starry sky and the summon cosmos keep
the files they had (assets/img/bg-stars.webp, assets/ui/hdr-cosmos.webp) and only get a small one.
usage (project folder): docker run --rm -v "%CD%:/w" -w /w ffbe-ocr python -I tools/ffbe-backgrounds.py"""
import glob, os
from PIL import Image

SCENES = {'crystals': '0074_01', 'moonlit': '0222_01', 'forest': '0078_01', 'glass': '0081_01', 'airship': '0069_01', 'aurora': '0217_01', 'plains': '0057_01', 'falls': '0075_01'}
MENUS = {'hall': 'spchallenge_bg', 'starburst': 'lgb_bg_total', 'carpet': 'eg_bg', 'library': 'memory_bg', 'violet': 'common_bg_x-3', 'teal': 'common_bg-4', 'crimson': 'common_bg_red'}
A = 'site/games/ffbe/assets'
KEPT = {'stars': f'{A}/img/bg-stars.webp', 'cosmos': f'{A}/ui/hdr-cosmos.webp'}
OUT = f'{A}/bg'
os.makedirs(OUT, exist_ok=True)


def find(pattern):
    hits = sorted(glob.glob(pattern, recursive=True))
    if not hits:
        raise SystemExit(f'not found: {pattern} (see the notes at the top of this file)')
    return hits[0]


def small(im, name, y=.42):  # 192 x 120, the part a picture is known by
    w, h = im.size
    ch = round(w * 120 / 192)
    top = max(0, min(h - ch, round(h * y - ch / 2)))
    im.crop((0, top, w, top + ch)).resize((192, 120), Image.LANCZOS).save(f'{OUT}/t-{name}.webp', quality=78, method=6)


total = 0
for name, src in [(k, find(f'tools/cache/cdn/battlebg/x/**/battle_bg_{v}.jpg')) for k, v in SCENES.items()] + [(k, find(f'tools/cache/offline/client/ui/menu-bg/**/{v}.png')) for k, v in MENUS.items()]:
    im = Image.open(src).convert('RGBA')
    flat = Image.new('RGBA', im.size, (5, 8, 22, 255))
    flat.alpha_composite(im)
    im = flat.convert('RGB')
    if im.width > 1440:
        im = im.resize((1440, round(im.height * 1440 / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', quality=80, method=6)
    small(im, name)
    size = os.path.getsize(f'{OUT}/{name}.webp')
    total += size
    print(name, im.size, size // 1024, 'KB')
for name, src in KEPT.items():
    small(Image.open(src).convert('RGB'), name)
print('pictures', len(SCENES) + len(MENUS) + len(KEPT), '· new files', total // 1024, 'KB')
