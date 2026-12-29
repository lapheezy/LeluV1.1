"""Part 3: one before/after sheet per visual fix. Real images, no retouching."""

import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "shots")
FONT_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT = ImageFont.truetype(FONT_PATH, 34) if os.path.exists(FONT_PATH) else ImageFont.load_default()


def load(name):
    return Image.open(os.path.join(SHOTS, name)).convert("RGB")


def tile(img, height, label):
    w = int(img.width * height / img.height)
    im = img.resize((w, height), Image.LANCZOS)
    draw = ImageDraw.Draw(im)
    draw.rectangle([0, 0, w, 52], fill=(18, 18, 18))
    draw.text((12, 8), label, fill=(245, 245, 245), font=FONT)
    return im


def sheet(pairs, out, height=900, gap=14):
    tiles = [tile(im, height, label) for im, label in pairs]
    width = sum(t.width for t in tiles) + gap * (len(tiles) - 1)
    canvas = Image.new("RGB", (width, height), (236, 236, 233))
    x = 0
    for t in tiles:
        canvas.paste(t, (x, 0))
        x += t.width + gap
    canvas.save(os.path.join(SHOTS, out))
    print(f"{out}  {canvas.width}x{canvas.height}")


def crop(img, box):
    return img.crop(box)


# 1. waist: the side silhouette, before and after
sheet([(load("part2-vest-03-side.png"), "BEFORE side: waist 304 mm wide of a 350 mm chest"),
       (load("part3-vest-03-side.png"), "AFTER side: waist 284 mm, 66 mm narrower than the chest")],
      "part3-sheet-waist.png")

# 2. web, drips and shoulder strap on the front view
sheet([(load("part2-vest-01-front.png"), "BEFORE front: separate petals, thin fingers"),
       (load("part3-vest-01-front.png"), "AFTER front: merged web, fat drips, straps on the shoulders")],
      "part3-sheet-web-front.png")

# 3. hem lobes, cropped from the same camera
before_front = load("part2-vest-01-front.png")
after_front = load("part3-vest-01-front.png")
sheet([(crop(before_front, (300, 1450, 1350, 1990)), "BEFORE hem: spikes"),
       (crop(after_front, (300, 1450, 1350, 1990)), "AFTER hem: rounded lobes")],
      "part3-sheet-hem-drips.png", height=760)

# 4. shoulder strap, cropped from the same camera
sheet([(crop(before_front, (150, 430, 1450, 900)), "BEFORE shoulder: gel ends at the edge"),
       (crop(after_front, (150, 430, 1450, 900)), "AFTER shoulder: strap carried over the shoulder")],
      "part3-sheet-shoulder-strap.png", height=560)

# 5. the rim, cropped from the same camera, plus the close-up render
sheet([(crop(before_front, (700, 700, 1200, 1200)), "BEFORE rim"),
       (crop(after_front, (700, 700, 1200, 1200)), "AFTER rim, same crop"),
       (crop(load("part3-vest-05-closeup-web.png"), (500, 700, 1600, 1800)), "AFTER rim, close-up")],
      "part3-sheet-rim-teeth.png", height=700)

# 6. copper in the viewer, before and after the environment map
sheet([(load("part2-lelu-pendant-01-front.png"), "BEFORE copper: no environment to reflect"),
       (load("part3-lelu-pendant-01-front.png"), "AFTER copper: procedural environment map")],
      "part3-sheet-copper.png", height=900)
