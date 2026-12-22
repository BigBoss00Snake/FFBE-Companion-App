"""eo-art.py: put the pictures of content only Exvius Offline has where the site and the other tools look for them (2026-12-21).

The offline app's own units, cards, fragments and some event banners sit inside CRI packs (.cpk) of its newest data pack, so
eo-update.mjs, which looks for loose files, does not see them. Fetch those packs with remote-zip.py, unpack them into one
folder with cpk_extract_all.py (README, "Pictures of a new Exvius Offline release"), then:

  python -I tools/eo-art.py <folder with the unpacked files>          (in the ffbe-ocr image, from the project folder)

  unit_*_<id>.*                      -> tools/cache/cdn/anim-eo          (input of ffbe-anim.py and ffbe-attack.py)
  unit_icon_<id>.png                 -> assets/units/icon-<id>.png       (kept when there: Xon's is a close-up made by eo-unit-icons.py)
  unit_ills_<id>.png                 -> assets/units/forms/<id>.png
  item_<n>.png                       -> tools/cache/cdn/x-eo             (icon-resolver.mjs reads it)
  vc_vignette_icon_s_<id>.png        -> assets/visioncards/vc-<id>.png
  event_<area>.png                   -> assets/offline/events/event_<area>.webp
Only ids the offline app gave its own number (82099.... units, 8731990.. cards) are taken; the rest is the game's own art.
Pictures the site already has are left alone; it says so when the release's version differs."""
import os, re, shutil, sys
from PIL import Image

SRC = sys.argv[1]
A, CDN = 'site/games/ffbe/assets', 'tools/cache/cdn'
new, kept, ids = [], [], set()


def put(src, out, replace=False):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if os.path.exists(out) and not replace:
        if not out.endswith('.webp') and open(src, 'rb').read() != open(out, 'rb').read():
            kept.append(out)
        return
    if out.endswith('.webp'):
        Image.open(src).convert('RGBA').save(out, 'WEBP', quality=82, method=6)
    else:
        shutil.copyfile(src, out)
    new.append(out)


for root, _, files in os.walk(SRC):
    for f in sorted(files):
        p = os.path.join(root, f)
        if m := re.fullmatch(r'unit_(.+)_(82099\d{4})\.(png|csv)', f):
            what, uid = m[1], m[2]
            old = f'{CDN}/anim-eo/{f}'
            if not os.path.exists(old) or open(old, 'rb').read() != open(p, 'rb').read():
                ids.add(uid)
            put(p, old, True)
            if what == 'icon': put(p, f'{A}/units/icon-{uid}.png')
            if what == 'ills': put(p, f'{A}/units/forms/{uid}.png')
        elif re.fullmatch(r'item_88299\d+\.png', f): put(p, f'{CDN}/x-eo/{f}', True)
        elif m := re.fullmatch(r'vc_vignette_icon_s_(8731990\d\d)\.png', f): put(p, f'{A}/visioncards/vc-{m[1]}.png')
        elif m := re.fullmatch(r'event_(\d+)\.png', f): put(p, f'{A}/offline/events/event_{m[1]}.webp')
with open(f'{CDN}/anim-ids-eo.txt', 'w') as o:
    o.write('\n'.join(sorted(set(re.findall(r'unit_cgg_(82099\d{4})\.csv', ' '.join(os.listdir(f'{CDN}/anim-eo')))))) + '\n')
site = [n for n in new if n.startswith('site/')]
print(f'{len(site)} new on the site:', *site, sep='\n  ')
print('kept, though this release has another version:', *(kept or ['none']), sep='\n  ')
print('units whose animation files are new or changed (render them again):', ', '.join(sorted(ids)) or 'none')
