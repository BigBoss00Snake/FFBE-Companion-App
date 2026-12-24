"""Render FFBE unit animations (idle/standby by default) from the game's own files into animated images.

Inputs per unit form <id> (extracted by cpk_extract_all.py):
  unit_anime_<id>.png         sprite sheet
  unit_cgg_<id>.csv           part groups: anchor, count, then 11 fields per part:
                              x, y, flip (1 h, 2 v, 3 both), blend (1 additive), opacity 0-100, rotation (deg),
                              sheet x, sheet y, width, height, page
  unit_<action>_cgs_<id>.csv  timeline: group index, x, y, delay (1/60 s)
Parts are listed front to back, so they are drawn in reverse.

usage: python -I tools/ffbe-anim.py <in folder>[,<in folder>...] <out folder> <ids file|-> [action=standby] [format=webp|gif] [kind=unit|monster]
  (enemies: action idle, kind monster; run by tools/ffbe-monsters.py)
  ids file: one form id per line; '-' renders every id that has the files. Existing outputs are skipped."""
import csv, io, os, sys
from PIL import Image, ImageChops

ins, out = sys.argv[1].split(','), sys.argv[2]
ids_arg = sys.argv[3]
action = sys.argv[4] if len(sys.argv) > 4 else 'standby'
fmt = sys.argv[5] if len(sys.argv) > 5 else 'webp'
kind = sys.argv[6] if len(sys.argv) > 6 else 'unit'
os.makedirs(out, exist_ok=True)


def find(name):
    for d in ins:
        p = os.path.join(d, name)
        if os.path.exists(p):
            return p
    return None


def rows(path):
    res = []
    for r in csv.reader(io.StringIO(open(path, encoding='ascii', errors='replace').read())):
        while r and r[-1] == '':
            r.pop()
        if r:
            res.append(r)
    return res


def render(fid):
    sheet_p, cgg_p, cgs_p = find(f'{kind}_anime_{fid}.png'), find(f'{kind}_cgg_{fid}.csv'), find(f'{kind}_{action}_cgs_{fid}.csv')
    if not (sheet_p and cgg_p and cgs_p):
        return 'missing files'
    sheet = Image.open(sheet_p).convert('RGBA')
    groups = []
    for r in rows(cgg_p):
        n = int(r[1]); parts = []
        for i in range(n):
            f = r[2 + 11 * i: 2 + 11 * (i + 1)]
            if len(f) < 11:
                break
            x, y, flip, blend, op, rot, sx, sy, w, h, page = (int(float(v)) for v in f)
            parts.append((x, y, flip, blend, op, rot, sx, sy, w, h, page))
        groups.append(parts)
    timeline = [(int(r[0]), int(float(r[1])), int(float(r[2])), max(1, int(float(r[3])))) for r in rows(cgs_p) if len(r) >= 4]
    if not timeline:
        return 'empty timeline'
    # bounding box over every frame (rotated parts use their rotated size)
    cache, boxes = {}, []
    def piece(p):
        x, y, flip, blend, op, rot, sx, sy, w, h, page = p
        key = p[2:10]
        if key not in cache:
            im = sheet.crop((sx, sy, sx + w, sy + h))
            if flip in (1, 3): im = im.transpose(Image.FLIP_LEFT_RIGHT)
            if flip in (2, 3): im = im.transpose(Image.FLIP_TOP_BOTTOM)
            if rot % 360: im = im.rotate(-rot, expand=True, resample=Image.NEAREST)
            if op < 100:
                a = im.getchannel('A').point(lambda v: v * op // 100); im.putalpha(a)
            cache[key] = im
        return cache[key]
    for g, ox, oy, _ in timeline:
        for p in groups[g] if g < len(groups) else []:
            if p[10] != 0 or p[8] <= 0 or p[9] <= 0:
                continue
            im = piece(p)
            cx, cy = p[0] + ox + p[8] / 2, p[1] + oy + p[9] / 2  # rotation keeps the part's centre
            boxes.append((cx - im.width / 2, cy - im.height / 2, cx + im.width / 2, cy + im.height / 2))
    if not boxes:
        return 'no drawable parts'
    x0, y0 = int(min(b[0] for b in boxes)) - 2, int(min(b[1] for b in boxes)) - 2
    x1, y1 = int(max(b[2] for b in boxes)) + 2, int(max(b[3] for b in boxes)) + 2
    W, H = x1 - x0, y1 - y0
    frames, durs = [], []
    for g, ox, oy, delay in timeline:
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for p in reversed(groups[g] if g < len(groups) else []):
            if p[10] != 0 or p[8] <= 0 or p[9] <= 0:
                continue
            im = piece(p)
            cx, cy = p[0] + ox + p[8] / 2 - x0, p[1] + oy + p[9] / 2 - y0
            pos = (int(round(cx - im.width / 2)), int(round(cy - im.height / 2)))
            if p[3] == 1:  # additive glow: add colour weighted by alpha, keep the brighter alpha
                layer = Image.new('RGBA', (W, H), (0, 0, 0, 0)); layer.paste(im, pos)
                black = Image.new('RGB', (W, H), (0, 0, 0))
                prem = Image.composite(layer.convert('RGB'), black, layer.getchannel('A'))
                rgb = ImageChops.add(canvas.convert('RGB'), prem)
                alpha = ImageChops.lighter(canvas.getchannel('A'), layer.getchannel('A'))
                canvas = Image.merge('RGBA', (*rgb.split(), alpha))
            else:
                canvas.alpha_composite(im, pos)
        frames.append(canvas); durs.append(round(delay * 1000 / 60))
    if kind == 'monster' and (W > 330 or H > 300):  # the enemy page shows at most 260x240: a giant kept whole was 300 KB
        k = min(330 / W, 300 / H)
        frames = [f.resize((max(1, round(W * k)), max(1, round(H * k))), Image.LANCZOS) for f in frames]
    dest = os.path.join(out, f'{fid}.{fmt}')
    if fmt == 'gif':
        # GIF has 1-bit transparency: 255 colours + index 255 for "clear" (glows lose their soft edge)
        def to_p(f):
            p = f.convert('RGB').quantize(255, dither=Image.Dither.NONE)
            pal = p.getpalette()[:765]; p.putpalette(pal + [0, 0, 0])
            p.paste(255, mask=f.getchannel('A').point(lambda v: 255 if v < 128 else 0))
            return p
        ps = [to_p(f) for f in frames]
        ps[0].save(dest, save_all=True, append_images=ps[1:], duration=durs, loop=0, disposal=2, transparency=255)
    elif fmt == 'png':
        # a still: the first frame only, on the same canvas as the animation (so it lines up the same on a base)
        frames[0].save(dest, optimize=True)
    else:
        def save(fs, ds, **how): fs[0].save(dest, save_all=True, append_images=fs[1:], duration=ds, loop=0, method=4, **how)
        if kind != 'monster':
            save(frames, durs, lossless=True)
        else:  # 3,560 enemies: small files, or the site outgrows its host. 500 long movements were half of it: those keep every 2nd, 3rd... picture
            save(frames, durs, quality=50, alpha_quality=70, minimize_size=True)
            if os.path.getsize(dest) > 50000 and len(frames) > 8:
                n = -(-len(frames) // 8)
                save(frames[::n], [sum(durs[i:i + n]) for i in range(0, len(durs), n)], quality=45, alpha_quality=60, minimize_size=True)
    return f'{len(frames)} frames {W}x{H}'


if ids_arg == '-':
    ids = sorted({f[len(f'{kind}_{action}_cgs_'):-4] for d in ins for f in os.listdir(d) if f.startswith(f'{kind}_{action}_cgs_')})
else:
    ids = [l.strip() for l in open(ids_arg) if l.strip()]
done = 0
for i, fid in enumerate(ids):
    if os.path.exists(os.path.join(out, f'{fid}.{fmt}')):
        continue
    try:
        msg = render(fid)
    except Exception as e:
        msg = f'error {e}'
    if not msg[0].isdigit() or len(ids) < 20:
        print(fid, msg, flush=True)
    else:
        done += 1
    if i % 200 == 0:
        print('progress', i, '/', len(ids), flush=True)
print('rendered', done)
