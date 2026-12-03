"""Gentle mouth shapes made by warping existing mouth pictures: narrower for oo/oh, wider for ee.
Usage: python softshapes.py <assets dir> <out dir> [write]   (patch pictures are 235x153 RGBA webp)."""
import sys, os, json
import numpy as np, cv2
from PIL import Image

assets, out = sys.argv[1], sys.argv[2]
write = len(sys.argv) > 3 and sys.argv[3] == 'write'
meta = json.load(open(os.path.join(assets, 'patches.json')))
P = meta['patches']
CX, CY = 118.0, 57.0            # mouth centre inside the 235x153 picture (full face: 620, 378)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def warp(rgba, narrow, tall, sy=24.0, r0=46.0, r1=72.0):
    """narrow > 0 squeezes the lips towards the middle, < 0 widens them; tall > 0 makes them slightly taller."""
    h, w = rgba.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = xx - CX, yy - CY
    g = np.exp(-(dy / sy) ** 2) * (1 - smooth((np.abs(dx) - r0) / (r1 - r0)))      # 1 across the mouth, 0 at the cheeks
    map_x = CX + dx / (1 - narrow * g)
    map_y = CY + dy / (1 + tall * g)
    return cv2.remap(rgba, map_x.astype(np.float32), map_y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


SHAPES = {   # name: (picture to start from, narrow, tall)
    'mouth_oo_soft': ('open_3', 0.21, 0.07),
    'mouth_oh_soft': ('open_5', 0.12, 0.04),
    'mouth_ee_soft': ('open_3', -0.12, -0.05),
}
os.makedirs(out, exist_ok=True)
for name, (src, narrow, tall) in SHAPES.items():
    img = np.array(Image.open(os.path.join(assets, P[src]['file'])).convert('RGBA'))
    res = warp(img, narrow, tall)
    Image.fromarray(res).save(os.path.join(out, name + '.webp'), lossless=True, quality=100, method=6)
    print(name, 'from', src, 'narrow', narrow, 'tall', tall)
if write:
    for name in SHAPES:
        base = P[SHAPES[name][0]]
        P[name] = {'file': name + '.webp', 'group': 'mouth', 'x': base['x'], 'y': base['y'], 'w': base['w'], 'h': base['h'], 'changed_px_outside': 0}
    print('patch entries ready (not written to patches.json by this script)')
