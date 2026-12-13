"""Find where the picture really sits inside each banner file, so banners line up with the boxes around them (owner,
2026-12-12). The game's banner files have an empty, see-through edge of 0 to 5% that differs from file to file.

For every event, shop and summon banner: the file's size and the box of its solid pixels (alpha >= 128), without the
near-black outline or black strip around most frames (up to 16 pixels, invisible on the dark page: the gold or silver edge is what lines
up). A side where something bright sticks out past the frame keeps it.
Writes site/games/ffbe/data/art-box.json { boxes: [[width, height, left, top, right, bottom], ...],
files: { folder: { "name without .webp (others keep their ending)": box number } } }. The pictures are not changed: core.js (banner) zooms to the box.
usage: python -I tools/ffbe-art-box.py      (run from the project folder; run again after new banner pictures are added)
"""
import json, os
from PIL import Image, ImageChops

ROOT = os.path.join('site', 'games', 'ffbe', 'assets')
OUT = os.path.join('site', 'games', 'ffbe', 'data', 'art-box.json')
boxes, files = {}, {}
OUTLINE = 16


def solid_box(im):
    """(left, top, right, bottom) of the visible picture"""
    alpha = im.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    box = alpha.getbbox()
    if not box:
        return (0, 0) + im.size
    r, g, b, a = im.split()
    light = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v >= 70 else 0)
    light = ImageChops.multiply(light, alpha)
    l, t, rr, bb = box
    share = lambda q: sum(1 for v in light.crop(q).getdata() if v) / max(1, (q[2] - q[0]) * (q[3] - q[1]))

    def trim(line):  # how many dark lines to drop on one side: the first well-lit one ends them, a few bright dots stop it
        for k in range(OUTLINE + 1):
            s = share(line(k))
            if s >= .5:
                return k
            if s > .06:
                return 0
        return 0
    return (l + trim(lambda k: (l + k, t, l + k + 1, bb)), t + trim(lambda k: (l, t + k, rr, t + k + 1)),
            rr - trim(lambda k: (rr - k - 1, t, rr - k, bb)), bb - trim(lambda k: (l, bb - k - 1, rr, bb - k)))


for d in ('banners', 'events', 'summons', 'img', 'units', 'offline', 'offline/summons', 'offline/events'):
    folder = os.path.join(ROOT, *d.split('/'))
    for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if not f.endswith(('.webp', '.png')) or (d == 'img' and not f.startswith('banner-')) or (d == 'units' and not f.startswith('gacha-')):
            continue
        im = Image.open(os.path.join(folder, f)).convert('RGBA')
        b = solid_box(im)
        files.setdefault(d, {})[f[:-5] if f.endswith('.webp') else f] = boxes.setdefault(im.size + b, len(boxes))
with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
    json.dump({'about': 'Where the picture sits in each banner file (tools/ffbe-art-box.py).', 'boxes': [list(b) for b in boxes], 'files': files}, fh, separators=(',', ':'), ensure_ascii=False)
print(sum(len(v) for v in files.values()), 'banners,', len(boxes), 'different boxes,', os.path.getsize(OUT), 'bytes')
