# Draws SanaAI's mark: a marigold sun rising over a horizon, on a deep-indigo
# rounded square ("sana" = radiance; a new start). Writes PNGs at each size given.
import math, sys
from PIL import Image, ImageDraw

INDIGO = (38, 33, 92, 255)       # #26215C
MARIGOLD = (242, 181, 68, 255)   # #F2B544
PALE = (255, 214, 130, 255)      # #FFD682

def mark(size, ss=8):
    S = size * ss
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.24), fill=INDIGO)
    small = size < 32
    cx, hy, r = S * 0.5, S * (0.62 if small else 0.64), S * (0.3 if small else 0.22)   # sun centre on the horizon
    d.pieslice([cx - r, hy - r, cx + r, hy + r], 180, 360, fill=MARIGOLD)
    rays = [] if small else [-90, -55, -125, -20, -160]
    r1, r2, w = r * 1.32, r * (1.78 if small else 1.72), S * (0.075 if small else 0.052)
    for a in rays:
        t = math.radians(a)
        p1 = (cx + r1 * math.cos(t), hy + r1 * math.sin(t))
        p2 = (cx + r2 * math.cos(t), hy + r2 * math.sin(t))
        d.line([p1, p2], fill=PALE if not small else MARIGOLD, width=int(w))
        for p in (p1, p2):   # round caps
            d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=PALE if not small else MARIGOLD)
    hw = S * (0.11 if small else 0.06)
    x0, x1 = S * (0.14 if small else 0.18), S * (0.86 if small else 0.82)
    d.rounded_rectangle([x0, hy + S * (0.06 if small else 0.035), x1, hy + S * (0.06 if small else 0.035) + hw], radius=int(hw / 2), fill=MARIGOLD)
    if not small:
        d.rounded_rectangle([S * 0.32, hy + S * 0.13, S * 0.68, hy + S * 0.13 + hw * 0.8], radius=int(hw / 2), fill=PALE)
    return im.resize((size, size), Image.LANCZOS)

for out in sys.argv[1:]:
    path, size = out.rsplit(':', 1)
    mark(int(size)).save(path)
