"""Pictures of the enemies for the Bestiary (#/bestiary), from Exvius Offline's monster packs.

Writes assets/monsters/<species>.webp (the game's own framed icon, 96 px) and assets/monsters/idle/<species>.webp (its idle
movement). Files that exist are kept: delete one to draw it again. Every species that has an icon in the packs is drawn.

Before it, when an Exvius Offline data release brings new monster packs (about 170 MB; names.txt lists the files wanted, from
tools/cache/offline/packs-index.json: everything in sd/monster/, F_MONSTER_DICTIONARY_* and F_TEXT_MONSTER_DIC*). Empty the
folder of the old .cpk and .ndjson files first:
  python3 -I tools/remote-zip.py getmany tools/cache/offline/packs-index.json tools/cache/offline/monster/names.txt tools/cache/offline/monster newest
  python3 -I tools/cpk_extract_all.py tools/cache/offline/monster tools/cache/offline/monster/x ".*"
Then this, and node tools/build.mjs from offline.
usage: docker run --rm -v "%CD%:/w" -w /w ffbe-ocr python -I tools/ffbe-monsters.py [workers=6]"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

M, OUT = 'tools/cache/offline/monster', 'site/games/ffbe/assets/monsters'
N = int(sys.argv[1]) if len(sys.argv) > 1 else 6
ids = sorted(f[len('monster_icon_'):-4] for f in os.listdir(f'{M}/x') if f.startswith('monster_icon_') and f[len('monster_icon_'):-4].isdigit())
os.makedirs(f'{OUT}/idle', exist_ok=True)


def icon(i):
    src, dst = f'{M}/x/monster_icon_{i}.png', f'{OUT}/{i}.webp'
    if os.path.exists(src) and not os.path.exists(dst):
        Image.open(src).convert('RGBA').resize((96, 96), Image.LANCZOS).save(dst, quality=82, method=6)


def idle(k):
    part = f'/tmp/ids-{k}.txt'
    open(part, 'w').write('\n'.join(ids[k::N]) + '\n')
    r = subprocess.run([sys.executable, '-I', 'tools/ffbe-anim.py', f'{M}/x', f'{OUT}/idle', part, 'idle', 'webp', 'monster'], capture_output=True, text=True)
    return [l for l in (r.stdout + r.stderr).splitlines() if not l.startswith('progress')]


with ThreadPoolExecutor(N) as ex:
    list(ex.map(icon, ids))
    for lines in ex.map(idle, range(N)):
        print('\n'.join(lines[-8:]))
