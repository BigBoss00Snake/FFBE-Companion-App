"""The esper board's own pictures, as the game draws it (owner, 2026-12-12: "use the icons/images from the game, the start
icon is an image of the selected esper").

Sources, from Exvius Offline's packs (tools/remote-zip.py + tools/cpk.py), unpacked into tools/cache/cdn/beast:
  ui/   image/ui/beast/summon.png, summon_ext2.png, summon_ext3.png + .plist   TexturePacker atlases: a tile per kind of
        node (plain and learned), frames by star rank (gold for the nodes that need Galvanite), the SP and Learned labels,
        links, the lock, the gold portrait frame, the magic circle
  eo/   beast_thum<n><rank>.png      the portraits at each star rank (English pack; jp/ has the Japanese one). <n> is not the
        esper's id for 9 of the 21 (Ramuh and Carbuncle, and the later ones): F_BEAST_STATUS_MST names each picture
  ../x-gl, ../x-jp  ability_<n>.png  the icons of the abilities and spells on the boards
Writes site/games/ffbe/assets/ui/esper/*.webp, assets/espers/face-<id>-<rank>.webp and assets/img/ability-<n>.webp.
usage: python -I tools/ffbe-esper-art.py      (project folder; run after the icon list tools/cache/esper-icons.json exists)"""
import json, os, plistlib, re
from PIL import Image

B = os.path.join('tools', 'cache', 'cdn', 'beast')
A = os.path.join('site', 'games', 'ffbe', 'assets')
UI = os.path.join(A, 'ui', 'esper')
os.makedirs(UI, exist_ok=True)
KIND = {'attack': 'atk', 'deffence': 'def', 'hp': 'hp', 'mp': 'mp', 'magic': 'mag', 'mind': 'spr', 'magicspell': 'magic', 'special': 'ability'}


def name_of(n):
    n = n[:-4]
    m = re.match(r'sumboard_gridbg_([a-z]+)(_learned)?$', n)
    if m:
        return f"tile-{KIND[m[1]]}{'-on' if m[2] else ''}"
    m = re.match(r'sumboard_gridframe(_gold)?(_learned)?_rank(\d)$', n)
    if m:
        return f"frame{'-gold' if m[1] else ''}-{m[3]}{'-on' if m[2] else ''}"
    m = re.match(r'sumboard_arrow(_yellow)?_(\w+)$', n)
    if m:
        return f"link-{m[2]}{'-on' if m[1] else ''}"
    return {'sumboard_gridinfo': 'info', 'sumboard_gridinfo_learned': 'info-on', 'sumboard_icon_lock': 'lock', 'summon_frame': 'portrait',
            'sumboard_bg': 'circle', 'sumborad_center': 'glow'}.get(n)


count = 0
for atlas in ('summon', 'summon_ext2', 'summon_ext3'):
    im = Image.open(os.path.join(B, 'ui', atlas + '.png')).convert('RGBA')
    for k, v in plistlib.load(open(os.path.join(B, 'ui', atlas + '.plist'), 'rb'))['frames'].items():
        out = name_of(k)
        if not out:
            continue
        x, y, w, h = map(int, re.findall(r'-?\d+', v['frame'] if 'frame' in v else v['textureRect']))
        im.crop((x, y, x + w, y + h)).save(os.path.join(UI, out + '.webp'), quality=90, method=6)
        count += 1
faces = 0
for line in open(os.path.join('tools', 'cache', 'offline', 'packs', 'F_BEAST_STATUS_MST.ndjson'), encoding='utf-8'):
    if line.strip():
        r = json.loads(line)  # esper id, star rank, picture
        src = next(p for p in (os.path.join(B, d, r['79YMZxpD']) for d in ('eo', 'jp')) if os.path.exists(p))  # the English pack first
        im = Image.open(src).convert('RGBA')  # inside a see-through edge
        im.crop(im.getchannel('A').point(lambda a: 255 if a > 250 else 0).getbbox()).convert('RGB').resize((128, 128), Image.LANCZOS).save(os.path.join(A, 'espers', f"face-{r['Iwfx42Wo']}-{r['9fW0TePj']}.webp"), quality=86, method=6)
        faces += 1
made, missing = 0, []
for n in json.load(open(os.path.join('tools', 'cache', 'esper-icons.json'))):
    out = os.path.join(A, 'img', n.replace('global_ability_', 'global-ability-').replace('ability_', 'ability-').replace('.png', '.webp'))
    if os.path.exists(out):
        continue
    src = next((p for p in (os.path.join('tools', 'cache', 'cdn', s, n) for s in ('x-gl', 'x-jp')) if os.path.exists(p)), None)
    if not src:
        missing.append(n)
        continue
    Image.open(src).convert('RGBA').save(out, quality=90, method=6)
    made += 1
print('board pictures', count, '· portraits', faces, '· ability icons', made, 'new · missing', missing)
