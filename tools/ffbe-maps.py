"""Story map pictures: joins the game's map tiles (tools/cache/offline/story/maps) into one WebP per region and area map.
Usage (in the ffbe-ocr image): python -I tools/ffbe-maps.py [wiki]   (wiki: the marked maps instead)
Reads tools/cache/offline/story/maps.json (written by tools/ffbe-story.mjs): { out name: [columns, rows, [tile files]] }.
Writes site/games/ffbe/assets/maps/<name>.webp and tools/cache/offline/story/map-sizes.json { name: [w, h] }."""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'cache', 'offline', 'story')
OUT = os.path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'maps')


def one(job):
    name, (cols, rows, tiles) = job
    files = {f: os.path.join(d, f) for d, _, fs in os.walk(os.path.join(SRC, 'maps')) for f in fs}
    if any(t not in files for t in tiles):
        return name, None
    ims = [Image.open(files[t]).convert('RGB') for t in tiles]
    cw = [max(ims[r * cols + c].width for r in range(rows) if r * cols + c < len(ims)) for c in range(cols)]
    rh = [max(ims[r * cols + c].height for c in range(cols) if r * cols + c < len(ims)) for r in range(rows)]
    im = Image.new('RGB', (sum(cw), sum(rh)))
    for i, t in enumerate(ims):
        r, c = divmod(i, cols)
        im.paste(t, (sum(cw[:c]), sum(rh[:r])))
    full = im.size  # places are placed by the full size; the picture is at most 2000 px on its long side
    if max(full) > 2000:
        im.thumbnail((2000, 2000), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), quality=70, method=5)
    return name, list(full)


def wiki(job):
    """A marked map of the wiki (tools/ffbe-story-info.mjs wiki): at most 1100 px, enough to read its numbers."""
    src, name = job
    path = os.path.join(ROOT, 'tools', 'cache', 'wiki', 'wiki-maps', src)
    if not os.path.exists(path):
        return 0
    im = Image.open(path).convert('RGBA')
    flat = Image.new('RGB', im.size, (10, 14, 40))
    flat.paste(im, mask=im.getchannel('A'))
    flat.thumbnail((1100, 1100), Image.LANCZOS)
    flat.save(os.path.join(OUT, 'wiki', name), quality=74, method=5)
    return 1


if __name__ == '__main__':
    if sys.argv[1:] == ['wiki']:  # python -I tools/ffbe-maps.py wiki
        os.makedirs(os.path.join(OUT, 'wiki'), exist_ok=True)
        with ProcessPoolExecutor(4) as ex:
            n = sum(ex.map(wiki, json.load(open(os.path.join(ROOT, 'tools', 'cache', 'wiki', 'wiki-maps.json'))).items()))
        d = os.path.join(OUT, 'wiki')
        print('marked maps', n, 'MB', round(sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) / 1e6, 1))
        sys.exit()
    os.makedirs(OUT, exist_ok=True)
    jobs = json.load(open(os.path.join(SRC, 'maps.json')))
    with ProcessPoolExecutor(4) as ex:
        done = dict(ex.map(one, jobs.items()))
    json.dump({k: v for k, v in done.items() if v}, open(os.path.join(SRC, 'map-sizes.json'), 'w'))
    print('maps', sum(1 for v in done.values() if v), 'without tiles', [k for k, v in done.items() if not v],
          'MB', round(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) / 1e6, 1))
