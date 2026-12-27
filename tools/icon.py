"""KOMA's icon: こま, a comic's panel, one letter over the other in ember on the dark of the page, halftone dots rising behind.
The letters are drawn as Futura is: circles, straight strokes, one weight, flat ends.

    python3 tools/icon.py [<file.png>]      writes the app's icons, or one 512 px picture of it

Placed on the adaptive icon's 108 dp grid, of which launchers show about the middle 72."""
import math
import os
import sys

from PIL import Image, ImageChops, ImageDraw

DARK, DOT = '#17141B', '#2F2837'
EMBER = [(0, (240, 180, 126)), (0.45, (212, 106, 74)), (1, (156, 122, 184))]  # from the upper right to the lower left
WEIGHT, SIZE = 17, 0.33


def arc(x, y, r, a, b, n=40):
    return [(x + r * math.cos(math.radians(a + (b - a) * i / n)), y + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]


def curve(p, q, r, s, n=24):
    f = lambda k, t: (1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * q[k] + 3 * (1 - t) * t * t * r[k] + t ** 3 * s[k]
    return [(f(0, i / n), f(1, i / n)) for i in range(n + 1)]


# each letter's strokes along their middle, on a square of 100
KO = [[(20, 27), (80, 27)], arc(43, 57, 23, 180, 90) + [(82, 80)]]
MA = [[(17, 25), (83, 25)], [(17, 47), (83, 47)], [(55, 8)] + arc(40, 73, 15, 0, 276), curve((38.5, 58), (60, 58), (74, 67), (85, 83))]


def stroke(line, x, y):
    """The outline of one stroke, flat at both ends, at its place on the grid."""
    left, right, h = [], [], WEIGHT / 2
    for i, (a, b) in enumerate(line):
        (c, d), (e, f) = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        n = math.hypot(e - c, f - d)
        u, v = -(f - d) / n * h, (e - c) / n * h
        left.append((x + (a + u) * SIZE, y + (b + v) * SIZE))
        right.append((x + (a - u) * SIZE, y + (b - v) * SIZE))
    return left + right[::-1]


LETTERS = [stroke(s, 36.6, 20.6) for s in KO] + [stroke(s, 36.6, 50) for s in MA]
DOTS = [(x + j % 2 * 2.1, 20 + j * 3.6, min(1, j / 17) * 1.75) for j in range(26) for x in [i * 4.2 - 2 for i in range(28)]]


def draw(px, letters=True, ground=True, view=(0, 108), shape=None):
    n, (a, b) = px * 4, view
    k = n / (b - a)
    img = Image.new('RGBA', (n, n), DARK if ground else (0, 0, 0, 0))
    if ground:
        d = ImageDraw.Draw(img)
        for x, y, r in DOTS:
            d.ellipse([(x - r - a) * k, (y - r - a) * k, (x + r - a) * k, (y + r - a) * k], fill=DOT)
    if letters:
        on = Image.new('L', (n, n), 0)
        for p in LETTERS:
            ImageDraw.Draw(on).polygon([((x - a) * k, (y - a) * k) for x, y in p], fill=255)
        # across the letters, corner to corner
        small = Image.new('RGB', (108, 108))
        for y in range(108):
            for x in range(108):
                gx, gy = a + (x + 0.5) * (b - a) / 108, a + (y + 0.5) * (b - a) / 108
                t = min(1, max(0, ((66 - gx) / 26 * 0.3 + (gy - 28) / 52 * 0.7)))
                i = 0 if t < EMBER[1][0] else 1
                (p, c), (q, e) = EMBER[i], EMBER[i + 1]
                small.putpixel((x, y), tuple(round(u + (v - u) * (t - p) / (q - p)) for u, v in zip(c, e)))
        img.paste(small.resize((n, n), Image.BICUBIC), (0, 0), on)
    if shape is not None:
        cut = Image.new('L', (n, n), 0)
        ImageDraw.Draw(cut).rounded_rectangle([0, 0, n - 1, n - 1], radius=shape * n, fill=255)
        img.putalpha(ImageChops.multiply(img.getchannel('A'), cut))
    return img.resize((px, px), Image.LANCZOS)


SHOWN = (18, 90)


def main():
    if len(sys.argv) > 1:
        return draw(512, view=SHOWN, shape=0.22).save(sys.argv[1])
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    res = os.path.join(root, 'android/app/src/main/res')
    for dpi, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
        to = lambda name: os.path.join(res, f'mipmap-{dpi}', name + '.png')
        draw(round(108 * k), ground=False).save(to('ic_launcher_foreground'))
        draw(round(108 * k), letters=False).save(to('ic_launcher_background'))
        draw(round(48 * k), view=SHOWN, shape=0.22).save(to('ic_launcher'))
        draw(round(48 * k), view=SHOWN, shape=0.5).save(to('ic_launcher_round'))
    draw(192, view=SHOWN, shape=0.22).save(os.path.join(root, 'assets/icon-192.png'))
    paths = '\n'.join('    <path android:fillColor="#FFFFFFFF" android:pathData="M' + 'L'.join(f'{x:.2f},{y:.2f}' for x, y in p) + 'Z" />' for p in LETTERS)
    with open(os.path.join(res, 'drawable/ic_launcher_monochrome.xml'), 'w') as f:
        f.write(f'''<?xml version="1.0" encoding="utf-8"?>
<!-- The themed icon's silhouette: the two letters, drawn by tools/icon.py -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
{paths}
</vector>
''')


if __name__ == '__main__':
    main()
