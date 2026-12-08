"""Cut the game's unit stands (the pedestals units stand on in the unit list and party screens) and the party
background out of the client UI art, for the Account page's party view.

Source: Exvius Offline's data packs (used with permission, see NOTICE.md). The art lives in
  native/common_lang/sd/resources/Ver172_resources_common_tutorial.cpk  (data-006):
    image/ui/unit/unit_charastand.png + .plist   a TexturePacker atlas: rare1..rare7, rarenv, rarenvplus, raremc, common,
                                                 each as _large, _small, _small_active, _small_off
    image/ui/unit/unit_partybg_unitonly.png      the party slot background, a 16 px strip repeated sideways
Fetch it with the range reader described in tools/ffbe-cdn.md, then unpack it into tools/cache/offline/client/ui/.

usage: python -I tools/ffbe-stands.py      (from the project folder)
writes site/games/ffbe/assets/ui/stands/<rarity>_<size>.webp, site/games/ffbe/assets/ui/partybg.webp and
tools/cache/offline/client/ui/stands-preview.png (a labelled contact sheet)."""
import os, plistlib, re
from PIL import Image, ImageDraw

SRC = os.path.join('tools', 'cache', 'offline', 'client', 'ui')
OUT = os.path.join('site', 'games', 'ffbe', 'assets', 'ui')
os.makedirs(os.path.join(OUT, 'stands'), exist_ok=True)

atlas = Image.open(os.path.join(SRC, 'unit_charastand.png')).convert('RGBA')
frames = plistlib.load(open(os.path.join(SRC, 'unit_charastand.plist'), 'rb'))['frames']
nums = lambda s: [int(x) for x in re.findall(r'-?\d+', s)]

cut = {}
for name, f in frames.items():
    x, y, w, h = nums(f['textureRect'])
    rot = f.get('textureRotated', False)
    im = atlas.crop((x, y, x + (h if rot else w), y + (w if rot else h)))
    if rot:
        im = im.transpose(Image.Transpose.ROTATE_90)
    # put the trimmed frame back on its full source canvas, so every stand of a size lines up the same
    sw, sh = nums(f['spriteSourceSize'])
    ox, oy = nums(f['spriteOffset'])
    canvas = Image.new('RGBA', (sw, sh))
    canvas.alpha_composite(im, ((sw - im.width) // 2 + ox, (sh - im.height) // 2 - oy))
    m = re.match(r'unit_charastand_(\w+?)_(large|small_active|small_off|small)\.png$', name)
    if not m:
        continue
    key = f'{m.group(1)}_{m.group(2)}'
    canvas.save(os.path.join(OUT, 'stands', f'{key}.webp'), lossless=True, method=6)
    cut[key] = canvas

bg = Image.open(os.path.join(SRC, 'unit_partybg_unitonly.png')).convert('RGBA')
bg.save(os.path.join(OUT, 'partybg.webp'), lossless=True)

# a labelled preview, one row per rarity
order = ['rare1', 'rare2', 'rare3', 'rare4', 'rare5', 'rare6', 'rare7', 'rarenv', 'rarenvplus', 'raremc', 'common']
sizes = ['large', 'small', 'small_active', 'small_off']
cw, ch = 180, 200
sheet = Image.new('RGBA', (cw * len(sizes) + 110, ch * len(order)), (12, 16, 40, 255))
d = ImageDraw.Draw(sheet)
for r, rar in enumerate(order):
    d.text((6, r * ch + 90), rar, fill=(255, 255, 255, 255))
    for c, size in enumerate(sizes):
        im = cut.get(f'{rar}_{size}')
        if im:
            sheet.alpha_composite(im, (110 + c * cw + (cw - im.width) // 2, r * ch + (ch - im.height) // 2))
sheet.convert('RGB').save(os.path.join(SRC, 'stands-preview.png'))
print('stands', len(cut), '· background', bg.size)
