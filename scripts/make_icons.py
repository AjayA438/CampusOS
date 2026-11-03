#!/usr/bin/env python3
"""
Generate every CampusOs icon asset from the supplied CS-leaf logo
(~/Documents/icon.png: 1024x2048, white background).

Outputs:
  assets/icon.png            1024x1024 app icon (cropped + padded square)
  assets/adaptive-icon.png   1024x1024 Android foreground (extra safe-zone padding)
  assets/favicon.png         64x64 web favicon
  assets/logo.png            512x512 in-app logo plate (white, rounded)
  assets/splash.png          1024x1024 splash: logo on a white card over forest green
"""
from PIL import Image, ImageChops, ImageDraw
import os

SRC = next(
    p for p in (
        os.path.expanduser('~/Documents/icon1.png'),
        os.path.expanduser('~/Documents/icon.png'),
    ) if os.path.exists(p)
)
OUT = '/home/ajay/Documents/Vscode/CampusOs/assets'
FOREST = (27, 67, 50)      # #1B4332
WHITE = (255, 255, 255)

im = Image.open(SRC).convert('RGB')

# 1. trim the white margins → tight bounding box of the artwork
diff = ImageChops.difference(im, Image.new('RGB', im.size, WHITE))
bbox = diff.getbbox()
crop = im.crop(bbox)
w, h = crop.size
print(f'source {im.size} → artwork bbox {bbox} ({w}x{h})')

def padded_square(art, ratio):
    """Square canvas with the artwork centred; ratio = artwork/side."""
    side = int(max(art.size) / ratio)
    canvas = Image.new('RGB', (side, side), WHITE)
    x = (side - art.size[0]) // 2
    y = (side - art.size[1]) // 2
    canvas.paste(art, (x, y))
    return canvas

def rounded_plate(art, size, radius, margin):
    """White rounded card on white — plate used for the in-app logo."""
    plate = Image.new('RGB', (size, size), WHITE)
    scale = (size - 2 * margin) / max(art.size)
    resized = art.resize((max(1, int(art.size[0] * scale)), max(1, int(art.size[1] * scale))), Image.LANCZOS)
    plate.paste(resized, ((size - resized.size[0]) // 2, (size - resized.size[1]) // 2))
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(plate, (0, 0), mask)
    return out

# 2. app icon (standard padding)
padded_square(crop, 0.80).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/icon.png')

# 3. adaptive icon — keep art inside the 66/108 safe circle
padded_square(crop, 0.58).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/adaptive-icon.png')

# 4. favicon
padded_square(crop, 0.80).resize((64, 64), Image.LANCZOS).save(f'{OUT}/favicon.png')

# 5. in-app logo plate (rounded corners, transparent outside)
plate = rounded_plate(crop, 512, radius=150, margin=54)
plate.save(f'{OUT}/logo.png')

# 6. splash: forest background + white rounded card holding the logo
splash_size = 1024
splash = Image.new('RGB', (splash_size, splash_size), FOREST)
card_side = 620
card = rounded_plate(crop, card_side, radius=140, margin=60)
# give the card a thin dark edge to echo the app's outlined-card language
edge = Image.new('RGBA', (card_side + 12, card_side + 12), (0, 0, 0, 0))
edge_layer = Image.new('L', (card_side + 12, card_side + 12), 0)
ImageDraw.Draw(edge_layer).rounded_rectangle([0, 0, card_side + 11, card_side + 11], radius=146, fill=255)
edge.paste(Image.new('RGB', (card_side + 12, card_side + 12), (15, 23, 42)), (0, 0), edge_layer)
off = (splash_size - card_side) // 2
splash.paste(edge, (off - 6, off - 6), edge)
splash.paste(card, (off, off), card)
splash.save(f'{OUT}/splash.png')

for name in ['icon.png', 'adaptive-icon.png', 'favicon.png', 'logo.png', 'splash.png']:
    p = f'{OUT}/{name}'
    print(f'  {name:20s} {os.path.getsize(p):>8,d} bytes  {Image.open(p).size}')
print('done')
