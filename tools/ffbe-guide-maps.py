"""The maps in the esper guides (owner, 2026-12-12: readers couldn't follow "talk to the following people": the wiki shows them
on a map the page had dropped). From the wiki's quest maps in tools/cache/wiki/maps/ (FFBE Wiki, CC BY-SA), kept lossless.
The boy and the exit in Ordol Port, and Evan in Downtown Zoldaad, are marked here from the wiki's written directions; Wolfsfang
Peak is cut to the part that matters. usage: docker run --rm -v "%CD%:/w" -w /w ffbe-ocr python -I tools/ffbe-guide-maps.py"""
import os
from PIL import Image, ImageDraw, ImageFont

SRC, OUT = 'tools/cache/wiki/maps', 'site/games/ffbe/assets/guides'
os.makedirs(OUT, exist_ok=True)
GOLD = (255, 226, 60)


def label(d, xy, text, size=26):
    d.text(xy, text, font=ImageFont.load_default(size), fill=GOLD, stroke_width=4, stroke_fill=(0, 0, 0))


def ring(d, x, y, r=15):
    d.ellipse((x - r, y - r, x + r, y + r), outline=(0, 0, 0), width=7)
    d.ellipse((x - r + 1, y - r + 1, x + r - 1, y + r - 1), outline=(255, 70, 70), width=4)


def ordol(im):  # the corner by the item shop, twice as large
    x0, y0 = 250, 480
    im = im.crop((x0, y0, 571, 760)).resize((642, 560), Image.NEAREST)
    d = ImageDraw.Draw(im)
    ring(d, (455 - x0) * 2, (622 - y0) * 2, 24)
    label(d, ((455 - x0) * 2 + 32, (622 - y0) * 2 - 18), 'Boy', 32)
    ring(d, (487 - x0) * 2, (570 - y0) * 2, 22)
    label(d, ((487 - x0) * 2 + 28, (570 - y0) * 2 - 46), 'Exit', 32)
    return im


def evan(im):
    d = ImageDraw.Draw(im)
    ring(d, 526, 20, 14)
    label(d, (588, 4), 'Evan')
    return im.crop((330, 0, 780, 702))


MAPS = {  # name in the guide -> (wiki picture, change)
    'lodin': ('Quest-Unlocking_Ordol_Port.png', None), 'ordol-port': ('Quest_Map-Ordol_Port.png', ordol), 'wolfsfang': ('Treasure_Map-Wolfsfang_Peak.png', lambda im: im.crop((0, 0, 1368, 770))),
    'amore': ('Quest-Carbuncle.png', None), 'dilmagia': ('Quest-Diabolos.png', None), 'westersands': ('Quest-Unlocking_Zadehl_Southersands.png', None), 'felicitas': ('Quest-Thunder.png', None),
    'mysidia': ('Quest-Sorcerer_s_Hideaway.png', None), 'hideaway': ('Quest-Titan.png', None), 'zoldaad': ('Quest-Odin.png', None), 'duggle': ('Quest-Lakshmi-1.png', None), 'gaberada': ('Quest-Lakshmi-2.png', None),
    'naturia': ('Quest-Leviathan.png', None), 'dendalio': ('Quest-Alexander.png', None), 'zoldaad-evan': ('Treasure_Map-Downtown_Zoldaad.png', evan), 'vesta': ('Quest-A_Future_Dragoon.png', None), 'dragons-village': ('Quest-Fenrir.png', None),
    'visectrum': ('Quest-Anima.png', None), 'moraque': ('Map-Militant_Town_of_Moraque.png', None), 'pearl': ('Map-Pearl_Cavern.png', None), 'sian': ('Quest-Kokuryu.png', None),
}
total = 0
for name, (src, change) in MAPS.items():
    im = Image.open(os.path.join(SRC, src)).convert('RGB')
    if change:
        im = change(im)
    p = f'{OUT}/{name}.webp'
    im.save(p, lossless=True, method=6)
    total += os.path.getsize(p)
    print(name, *im.size)
print('maps', len(MAPS), '·', total // 1024, 'KB')
