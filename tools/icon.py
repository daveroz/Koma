"""Komiroll's icon: a heavy K in halftone dots, as old American comics were printed, its rust shadow a
little out of register, and manga speed lines breaking around it. In the colours
of Nova's Thistle: heather, moss and rust.

    python3 tools/icon.py [<file.png>]      writes the app's icons, or one 512 px picture of it

Placed on the adaptive icon's 108 dp grid, of which launchers show about the middle 72."""
import math
import os
import sys

from PIL import Image, ImageChops, ImageDraw

HEATHER, MOSS, PALE, RUST = '#2E2935', '#AEBCAA', '#E7EDE6', '#DAAC90'
K = [(34.5, 29.5), (46.5, 29.5), (46.5, 46.5), (60.5, 29.5), (74.5, 29.5), (55.5, 52.5), (74.5, 75.5), (60.5, 75.5), (46.5, 58.5),
     (46.5, 75.5), (34.5, 75.5)]
SHADOW = [(x + 3, y + 3) for x, y in K]
CLEAR, FAR = 31, 84
# the ink: rows of dots that grow down the K, as (x, y, radius)
DOTS = [(x + j % 2 * 2.5, 41 + j * 4.3, (j + 1) / 9 * 2.5) for j in range(9) for x in range(32, 80, 5)]
INK = HEATHER


def ray(deg, half):
    """One speed line: a wedge from the clear middle out past the corner."""
    at = lambda r, a: (54 + r * math.cos(math.radians(a)), 54 + r * math.sin(math.radians(a)))
    return [at(CLEAR, deg - half), at(FAR, deg - half), at(FAR, deg + half), at(CLEAR, deg + half)]


RAYS = [ray(i * 15 + i % 3 * 2, 1.4 + i * 7 % 4 * 0.8) for i in range(24)]


def draw(px, parts, ground=None, view=(0, 108), shape=None):
    n, (a, b) = px * 4, view
    img = Image.new('RGBA', (n, n), ground or (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for colour, polygons in parts:
        for p in polygons:
            d.polygon([((x - a) * n / (b - a), (y - a) * n / (b - a)) for x, y in p], fill=colour)
            if p is K:
                on, k = Image.new('L', (n, n), 0), n / (b - a)
                ImageDraw.Draw(on).polygon([((x - a) * k, (y - a) * k) for x, y in K], fill=255)
                ink = Image.new('L', (n, n), 0)
                for x, y, r in DOTS:
                    ImageDraw.Draw(ink).ellipse([(x - r - a) * k, (y - r - a) * k, (x + r - a) * k, (y + r - a) * k], fill=255)
                img.paste(INK, (0, 0), ImageChops.multiply(on, ink))
    if shape is not None:
        cut = Image.new('L', (n, n), 0)
        ImageDraw.Draw(cut).rounded_rectangle([0, 0, n - 1, n - 1], radius=shape * n, fill=255)
        img.putalpha(cut)
    return img.resize((px, px), Image.LANCZOS)


LINES, LETTER = [(MOSS, RAYS)], [(RUST, [SHADOW]), (PALE, [K])]
SHOWN = (18, 90)


def main():
    if len(sys.argv) > 1:
        return draw(512, LINES + LETTER, HEATHER, SHOWN, 0.22).save(sys.argv[1])
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    res = os.path.join(root, 'android/app/src/main/res')
    for dpi, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
        to = lambda name: os.path.join(res, f'mipmap-{dpi}', name + '.png')
        draw(round(108 * k), LETTER).save(to('ic_launcher_foreground'))
        draw(round(108 * k), LINES, HEATHER).save(to('ic_launcher_background'))
        draw(round(48 * k), LINES + LETTER, HEATHER, SHOWN, 0.22).save(to('ic_launcher'))
        draw(round(48 * k), LINES + LETTER, HEATHER, SHOWN, 0.5).save(to('ic_launcher_round'))
    draw(192, LINES + LETTER, HEATHER, SHOWN, 0.22).save(os.path.join(root, 'assets/icon-192.png'))
    path = ''.join('M' + 'L'.join(f'{x:.2f},{y:.2f}' for x, y in p) + 'Z' for p in [K] + RAYS)
    with open(os.path.join(res, 'drawable/ic_launcher_monochrome.xml'), 'w') as f:
        f.write(f'''<?xml version="1.0" encoding="utf-8"?>
<!-- The themed icon's silhouette: the K and its speed lines, drawn by tools/icon.py -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#FFFFFFFF" android:pathData="{path}" />
</vector>
''')


if __name__ == '__main__':
    main()
