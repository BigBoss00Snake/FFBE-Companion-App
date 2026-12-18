# eo-unit-icons.py: list icons for units only Exvius Offline has, framed like the game's own.
# The game's unit icons are a close-up of the head (56 x 38). The fan project drew Christmas Thief Xon's as a whole
# holiday scene, so in the Units grid he looked unlike every other unit (owner, 2026-12-17). This takes the head from
# that same picture, at exactly 2x (each pixel doubled, so it stays sharp pixel art), and writes the site's icon.
# The original stays in tools/cache/cdn/anim-eo. Run in Docker:
#   docker run --rm -v "<app>:/a" python:3.12-slim bash -c "pip -q install pillow; python /a/tools/eo-unit-icons.py"
from PIL import Image

SRC = '/a/tools/cache/cdn/anim-eo/unit_icon_{}.png'
OUT = '/a/site/games/ffbe/assets/units/icon-{}.png'
# form id -> the 28 x 19 box around the head in the 56 x 38 original (left, top, right, bottom)
HEADS = {'820990407': (22, 0, 50, 19), '820990417': (22, 0, 50, 19)}

for fid, box in HEADS.items():
    im = Image.open(SRC.format(fid)).convert('RGBA')
    w, h = box[2] - box[0], box[3] - box[1]
    assert (w * 2, h * 2) == (56, 38), 'the box must be exactly half the icon size'
    im.crop(box).resize((56, 38), Image.NEAREST).save(OUT.format(fid), optimize=True)
    print('icon', fid, 'head close-up from', box)
