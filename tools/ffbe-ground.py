"""Find where each unit sprite meets the ground, so the unit page can stand it on its base.

For every idle animation (assets/units/anim/<form>.webp) and still (assets/units/forms/<form>.png) this
finds the lowest SOLID row over all frames: alpha >= 180, after a 3x3 erosion that drops lone particles.
Faint pixels (ground shadows, soft glows) are ignored, so a unit that hovers in the game (a winged Brave Shift
form) is seated on its body or aura, not on its shadow.

Writes tools/cache/unit-ground.json: { "anim/<form>.webp": [empty rows below, height], "forms/<form>.png": [...] }.
ffbe-units.mjs build reads it into each form (animFoot / stillFoot).

usage: python -I tools/ffbe-ground.py      (run from the project folder; existing entries are kept)
"""
import json, os
from PIL import Image, ImageFilter, ImageSequence

ROOT = os.path.join('site', 'games', 'ffbe', 'assets', 'units')
OUT = os.path.join('tools', 'cache', 'unit-ground.json')
SOLID = 180

res = json.load(open(OUT)) if os.path.exists(OUT) else {}


def foot(path):
    im = Image.open(path)
    h = im.size[1]
    low = -1
    for f in ImageSequence.Iterator(im):
        a = f.convert('RGBA').getchannel('A').point(lambda v: 255 if v >= SOLID else 0)
        box = a.filter(ImageFilter.MinFilter(3)).getbbox()
        if box:
            low = max(low, box[3])  # the 3x3 erosion lifts the last solid row by one, so box[3] (one past it) is that row
    if low < 0:  # nothing solid at all: fall back to any visible pixel
        box = Image.open(path).convert('RGBA').getchannel('A').getbbox()
        low = box[3] - 1 if box else h - 1
    return [max(0, h - 1 - low), h]  # empty rows under the last solid row


done = 0
# anim = battle-stance animation, idle = idle animation, forms = idle still, battle = battle still (2026-12-07)
for sub, ext in (('anim', '.webp'), ('forms', '.png'), ('idle', '.webp'), ('battle', '.png')):
    d = os.path.join(ROOT, sub)
    if not os.path.isdir(d):
        continue
    for name in sorted(os.listdir(d)):
        if not name.endswith(ext):
            continue
        key = f'{sub}/{name}'
        if key in res:
            continue
        try:
            res[key] = foot(os.path.join(d, name))
            done += 1
        except Exception as e:  # a broken file: leave it unmeasured (the page then seats it at its bottom edge)
            print(key, 'error', e)
        if done and done % 500 == 0:
            print('measured', done, flush=True)
            json.dump(res, open(OUT, 'w'))
json.dump(res, open(OUT, 'w'))
print('measured', done, 'total', len(res))
