"""Read the Global summon banner images from the content-server dump: their size, the Photoshop
creation date in their XMP block, and the text printed on them (unit names), so ffbe-extras.mjs can
match each one to a summon banner.

usage (in the ffbe-ocr image, see tools/docker/Dockerfile.ocr):
  python -I tools/ffbe-banner-ocr.py <folder of banner pngs> <out.json>
Re-runs only read images that are not in out.json yet."""
import json, os, re, sys
from PIL import Image, ImageOps
import pytesseract

src, out = sys.argv[1], sys.argv[2]
done = json.load(open(out, encoding='utf-8')) if os.path.exists(out) else {}
files = sorted(f for f in os.listdir(src) if f.endswith('.png'))
for i, f in enumerate(files):
    h = f[:-4]
    if h in done:
        continue
    p = os.path.join(src, f)
    raw = open(p, 'rb').read()
    m = re.search(rb'<x(?:mp)?:CreateDate>([^<]+)<', raw)
    im = Image.open(p).convert('RGBA')
    w, ht = im.size
    # white text with dark outlines: flatten on black, grey, upscale, then read both the image and its negative
    bg = Image.new('RGBA', im.size, (0, 0, 0, 255)); bg.alpha_composite(im)
    g = ImageOps.grayscale(bg).resize((w * 2, ht * 2), Image.LANCZOS)
    text = ' '.join(pytesseract.image_to_string(x, config='--psm 11') for x in (g, ImageOps.invert(g)))
    done[h] = {'created': m.group(1).decode()[:10] if m else None, 'w': w, 'h': ht, 'text': re.sub(r'\s+', ' ', text).strip()}
    if i % 50 == 0:
        print(i, '/', len(files), flush=True)
        json.dump(done, open(out, 'w', encoding='utf-8'))
json.dump(done, open(out, 'w', encoding='utf-8'))
print('read', len(done))
