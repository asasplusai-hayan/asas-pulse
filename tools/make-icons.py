"""Builds square app icons from assets/asas-logo.png (logo unaltered, centred on a brand gradient)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parent.parent
logo = Image.open(root / 'assets' / 'asas-logo.png').convert('RGBA')

def background(size):
    img = Image.new('RGB', (size, size))
    px = img.load()
    a, b = (8, 14, 46), (30, 8, 48)
    for y in range(size):
        for x in range(size):
            t = (x * 0.35 + y) / (size * 1.35)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    r = size * 0.42
    d.ellipse([size / 2 - r, size / 2 - r * 0.7, size / 2 + r, size / 2 + r * 0.7], fill=(80, 70, 230, 90))
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.12))
    img = img.convert('RGBA'); img.alpha_composite(glow)
    return img

def icon(size, logo_frac, name, rounded=False):
    img = background(size)
    lw = int(size * logo_frac)
    lh = round(lw * logo.height / logo.width)
    lg = logo.resize((lw, lh), Image.LANCZOS)
    img.alpha_composite(lg, ((size - lw) // 2, (size - lh) // 2))
    img.convert('RGB').save(root / 'assets' / name, optimize=True)
    print(name, img.size)

icon(192, 0.84, 'icon-192.png')
icon(512, 0.84, 'icon-512.png')
icon(512, 0.66, 'icon-maskable-512.png')   # inside the maskable safe zone
icon(180, 0.84, 'apple-touch-icon.png')
