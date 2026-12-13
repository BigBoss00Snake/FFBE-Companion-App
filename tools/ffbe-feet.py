"""Find how far each unit's feet are from the middle of its picture, so the page can stand the unit, not the picture, on
its stand (owner, 2026-12-12: Leon stood beside his: his sword makes the picture wide on one side).

For every idle / battle animation and still: the solid pixels (alpha >= 180) in the lowest tenth of the figure, over all
frames; their middle (between the 5th and 95th percentile of their columns) minus the picture's middle, in picture pixels.
Ground row: tools/cache/unit-ground.json (ffbe-ground.py; run that first).

Writes tools/cache/unit-feet.json { "idle/<form>.webp": [offset to use, feet, middle of the body, picture width,
how far solid pixels reach left and right of the middle] }. ffbe-units.mjs and
eo-units.mjs put the offset in each form (idleX / animX / battleX / stillX) when it is large enough to show.
usage: python -I tools/ffbe-feet.py      (run from the project folder; existing entries are kept)
"""
import json, os
from multiprocessing import Pool
from PIL import Image, ImageSequence

ROOT = os.path.join('site', 'games', 'ffbe', 'assets', 'units')
CACHE = os.path.join('tools', 'cache')
OUT = os.path.join(CACHE, 'unit-feet.json')


def feet(job):
    key, empty = job
    try:
        im = Image.open(os.path.join(ROOT, *key.split('/')))
        w, h = im.size
        low, band, cols, body, reach = h - empty, None, [0.0] * w, [0.0] * w, None
        for k, f in enumerate(ImageSequence.Iterator(im)):
            if k % 3:  # every third frame is enough: feet hardly move
                continue
            a = f.convert('RGBA').getchannel('A').point(lambda v: 255 if v >= 180 else 0)
            box = a.getbbox()
            if not box:
                continue
            reach = (box[0], box[2]) if reach is None else (min(reach[0], box[0]), max(reach[1], box[2]))
            if band is None:
                band = max(5, round((low - box[1]) * 0.1))
            # the band squeezed to one row: each pixel is then the share of its column that is solid
            row = a.crop((0, max(0, low - band), w, low)).resize((w, 1), Image.BOX).tobytes()
            cols = [c + v for c, v in zip(cols, row)]
            body = [c + v for c, v in zip(body, a.crop((0, 0, w, max(1, low))).resize((w, 1), Image.BOX).tobytes())]
        n = sum(cols)
        if not n:
            return key, None
        run, x0, x1 = 0, None, w - 1
        for x, v in enumerate(cols):
            run += v
            if x0 is None and run >= n * .05:
                x0 = x
            if run >= n * .95:
                x1 = x
                break
        half, run, mid = sum(body) / 2, 0, w / 2
        for x, v in enumerate(body):
            run += v
            if run >= half:
                mid = x + .5
                break
        # a weapon tip or a cape can touch the ground far from the body: the feet count only within 8px of the body's middle
        f, m = (x0 + x1 + 1) / 2 - w / 2, mid - w / 2
        return key, [round(max(m - 8, min(m + 8, f)), 1), round(f, 1), round(m, 1), w, round(w / 2 - reach[0], 1), round(reach[1] - w / 2, 1)]
    except Exception as e:
        return key, None


if __name__ == '__main__':
    ground = json.load(open(os.path.join(CACHE, 'unit-ground.json')))
    res = json.load(open(OUT)) if os.path.exists(OUT) else {}
    jobs = [(k, v[0]) for k, v in ground.items() if k not in res and os.path.exists(os.path.join(ROOT, *k.split('/')))]
    with Pool() as p:
        for k, v in p.imap_unordered(feet, jobs, 32):
            res[k] = v
    json.dump(dict(sorted(res.items())), open(OUT, 'w'))
    print('measured', len(jobs), 'total', len(res), 'no solid feet', sum(v is None for v in res.values()))
