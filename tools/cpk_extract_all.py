"""Extract every member matching a pattern from every .cpk under a folder into one flat folder.
usage: cpk_extract_all.py <pack folder> <out folder> <regex>   (later packs win on name clashes)"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cpk import toc, read

src, out, pat = sys.argv[1], sys.argv[2], re.compile(sys.argv[3])
os.makedirs(out, exist_ok=True)
packs = []
for root, _, files in os.walk(src):
    packs += [os.path.join(root, f) for f in files if f.endswith('.cpk')]
packs.sort(key=lambda p: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', p)])
n = 0
for p in packs:
    try:
        entries = toc(p)
    except Exception as e:
        print('skip', p, e); continue
    for e in entries:
        name = os.path.basename(e['FileName'])
        if not pat.search(name):
            continue
        data = read(p, e)
        if data[:8] != b'\x89PNG\r\n\x1a\n' and name.endswith('.png'):
            print('not a png after decode:', p, name); continue
        with open(os.path.join(out, name), 'wb') as f:
            f.write(data)
        n += 1
print('extracted', n, 'from', len(packs), 'packs')
