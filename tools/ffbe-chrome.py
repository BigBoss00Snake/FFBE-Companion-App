"""ffbe-chrome.py: the header and side-bar backgrounds, from the game's own menu art (owner, 2026-12-10: "give the top
banner a nice background … the side bar a nice separate background"; a first try with the home screen's mottled blue
and the bottom menu's dot grid was too subtle, so these are the game's full-screen backgrounds instead).

Reads the Exvius Offline client packs already cached in tools/cache/offline/client/res (see tools/ffbe-cdn.md) and writes
site/games/ffbe/assets/ui/:
  hdr-cosmos.webp  gacha_cosmos_bg (640 x 1136): the summon cosmos, behind the header (a band at 32%) and down the
                   menu (owner's pick, 2026-12-10, over the crystal hall mission_bg and six other game backgrounds)
  hdr-glow.webp    footer_bg_bluedot_eff (footer atlas): the blue light line glowing under the header's middle
and site/games/ffbe/assets/img/nav-about.webp: footer_expt_moogle2 (footer atlas), the Moogle with its staff, cropped
to its solid pixels and centred on a 96 x 96 square: the About icon in the menu (owner, 2026-12-10: "a good icon for about").

usage (from the project folder, in Docker):
  docker run --rm -v "$PWD:/w" -w /w ffbe-pw sh -c "pip install -q pillow; python -I tools/ffbe-chrome.py"
"""
import os, plistlib, re, subprocess, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'tools/cache/offline/client/res')
TMP = os.path.join(ROOT, 'tools/cache/offline/client/ui/chrome')
OUT = os.path.join(ROOT, 'site/games/ffbe/assets/ui')
nums = lambda s: [int(x) for x in re.findall(r'-?\d+', s)]

os.makedirs(TMP, exist_ok=True)
# the extractor matches the file name only (not its folder)
subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools/cpk_extract_all.py'), RES, TMP,
                r'^(footer\.(png|plist)|gacha_cosmos_bg\.png)$'], check=True)

def frame(atlas, name):
    im = Image.open(os.path.join(TMP, atlas + '.png')).convert('RGBA')
    f = plistlib.load(open(os.path.join(TMP, atlas + '.plist'), 'rb'))['frames'][name]
    x, y, w, h = nums(f.get('textureRect') or f.get('frame'))
    rot = f.get('textureRotated', f.get('rotated', False))
    c = im.crop((x, y, x + (h if rot else w), y + (w if rot else h)))
    return c.transpose(Image.Transpose.ROTATE_90) if rot else c

Image.open(os.path.join(TMP, 'gacha_cosmos_bg.png')).convert('RGB').save(os.path.join(OUT, 'hdr-cosmos.webp'), quality=80, method=6)
frame('footer', 'footer_bg_bluedot_eff.png').save(os.path.join(OUT, 'hdr-glow.webp'), lossless=True, method=6)
# cropped to its solid pixels (alpha > 96), not its faint glow, so the Moogle fills the square (owner: 'a bit bigger')
m = frame('footer', 'footer_expt_moogle2.png'); m = m.crop(m.getchannel('A').point(lambda v: 255 if v > 96 else 0).getbbox())
side = max(m.size); sq = Image.new('RGBA', (side, side)); sq.alpha_composite(m, ((side - m.width) // 2, (side - m.height) // 2))
sq.resize((96, 96), Image.LANCZOS).save(os.path.join(ROOT, 'site/games/ffbe/assets/img/nav-about.webp'), lossless=True, method=6)
for n in ('hdr-cosmos', 'hdr-glow'):
    p = os.path.join(OUT, n + '.webp'); print(n, Image.open(p).size, os.path.getsize(p), 'bytes')

# Source-kind icons for "How to get" plates that have no item or event picture of their own (owner, 2026-12-10: "make
# sure everything has icons"): assets/img/kind-chest.webp (menu atlas mail_icon_treasurebox, a treasure chest),
# kind-explore.webp (mypage_ext3 mypage_icon_explore1, the Chocobo above its "Chocobo exploration" lettering) and
# kind-login.webp (footer btn_reward1, the Rewards scroll and pouch above their "Rewards" lettering), 64 x 64.
# The menu atlases are the ones tools/ffbe-navicons.py reads (tools/cache/offline/client/ui/menu-art).
MENU = os.path.join(ROOT, 'tools/cache/offline/client/ui/menu-art')
def frame_in(d, atlas, name):
    im = Image.open(os.path.join(d, atlas + '.png')).convert('RGBA')
    f = plistlib.load(open(os.path.join(d, atlas + '.plist'), 'rb'))['frames'][name]
    x, y, w, h = nums(f.get('textureRect') or f.get('frame'))
    rot = f.get('textureRotated', f.get('rotated', False))
    c = im.crop((x, y, x + (h if rot else w), y + (w if rot else h)))
    return c.transpose(Image.Transpose.ROTATE_90) if rot else c
def kind_icon(im, out):
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
    side = max(im.size); sq = Image.new('RGBA', (side, side)); sq.alpha_composite(im, ((side - im.width) // 2, (side - im.height) // 2))
    sq.resize((64, 64), Image.LANCZOS).save(os.path.join(ROOT, 'site/games/ffbe/assets/img', out), lossless=True, method=6)
    print(out)
kind_icon(frame_in(MENU, 'menu', 'mail_icon_treasurebox.png'), 'kind-chest.webp')
ex = frame_in(MENU, 'mypage_ext3', 'mypage_icon_explore1.png'); kind_icon(ex.crop((0, 0, ex.width, 56)), 'kind-explore.webp')
rw = frame_in(TMP, 'footer', 'footer_btn_reward1.png'); kind_icon(rw.crop((0, 0, rw.width, 52)), 'kind-login.webp')
