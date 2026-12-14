"""Part 2: side-by-side sheets. Real images only, nothing composed by hand.

  old vs new            docs/missions/h1-58/views/vest-01-front.png
                        shots/part2-vest-01-front.png
  new vs the reference  ref/reference-vest-sheet.png
                        shots/part2-vest-04-three-quarter.png
                        shots/part2-lelu-vest-04-three-quarter.png
  pendant vs reference  ref/reference-pendant-front.png
                        shots/part2-pendant-05-closeup-bezel-emblem.png
                        shots/part2-lelu-pendant-01-front.png
"""

import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "shots")
H158 = os.path.abspath(os.path.join(HERE, "..", "h1-58", "views"))
FONT_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT = ImageFont.truetype(FONT_PATH, 34) if os.path.exists(FONT_PATH) else ImageFont.load_default()


def load(path):
    return Image.open(path).convert("RGB")


def tile(img, height, label):
    w = int(img.width * height / img.height)
    im = img.resize((w, height), Image.LANCZOS)
    draw = ImageDraw.Draw(im)
    draw.rectangle([0, 0, w, 52], fill=(20, 20, 20))
    draw.text((14, 8), label, fill=(245, 245, 245), font=FONT)
    return im


def sheet(images, out, height=1100, gap=18):
    tiles = [tile(im, height, label) for im, label in images]
    W = sum(t.width for t in tiles) + gap * (len(tiles) - 1)
    canvas = Image.new("RGB", (W, height), (238, 238, 235))
    x = 0
    for t in tiles:
        canvas.paste(t, (x, 0))
        x += t.width + gap
    path = os.path.join(SHOTS, out)
    canvas.save(path)
    print(f"{path}  {canvas.width}x{canvas.height}")


sheet([(load(os.path.join(H158, "vest-01-front.png")), "BEFORE — H1.58 vest, front, 1600x2000"),
       (load(os.path.join(SHOTS, "part2-vest-01-front.png")), "AFTER — part 2 vest, same camera and light")],
      "part2-sheet-vest-old-vs-new.png")

sheet([(load(os.path.join(HERE, "ref", "reference-vest-sheet.png")), "REFERENCE vest sheet"),
       (load(os.path.join(SHOTS, "part2-vest-04-three-quarter.png")), "PART 2 render, three-quarter"),
       (load(os.path.join(SHOTS, "part2-lelu-vest-04-three-quarter.png")), "PART 2 in the LELU viewer")],
      "part2-sheet-vest-vs-reference.png")

sheet([(load(os.path.join(HERE, "ref", "reference-pendant-front.png")), "REFERENCE pendant front"),
       (load(os.path.join(SHOTS, "part2-pendant-05-closeup-bezel-emblem.png")), "PART 2 render, bezel close-up"),
       (load(os.path.join(SHOTS, "part2-lelu-pendant-01-front.png")), "PART 2 in the LELU viewer")],
      "part2-sheet-pendant-vs-reference.png")
