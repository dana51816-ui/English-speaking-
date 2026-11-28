# M6 assets: cut the approved reference art into the pieces the app needs.
# Baked-in UI text (titles, icon buttons, page dots) is softened away with a feathered blur of the surrounding art;
# cards, pins, pills and bubbles stay in the art and are covered at runtime by live elements at the same positions.
# Run: python3 tools/m6-assets.py   (reads tools/assets/ref-*.png, writes app-m6/img/)
import os
from PIL import Image, ImageFilter, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda n: os.path.join(ROOT, "tools", "assets", n)
OUT = os.path.join(ROOT, "app-m6", "img")
os.makedirs(OUT, exist_ok=True)

def soften(im, box, radius=22, feather=14):
    """Replace a box with a blur of its surroundings, feathered at the edges."""
    x0, y0, x1, y1 = box
    pad = radius * 3
    big = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))
    bl = big.filter(ImageFilter.GaussianBlur(radius)).filter(ImageFilter.GaussianBlur(radius // 2))
    ox, oy = max(0, x0 - pad), max(0, y0 - pad)
    mask = Image.new("L", big.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((x0 - ox, y0 - oy, x1 - ox, y1 - oy), radius=feather, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(feather))
    im.paste(bl, (ox, oy), mask)

def save(im, name, q=84):
    im.convert("RGB").save(os.path.join(OUT, name), quality=q, optimize=True, progressive=True)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")

home = Image.open(A("ref-home.png")).convert("RGB")
mapi = Image.open(A("ref-map.png")).convert("RGB")
prac = Image.open(A("ref-practice.png")).convert("RGB")

# home hero: Margo on a Tuscan terrace. Title and icon buttons softened away; the note card stays (live text covers it).
h = home.crop((0, 0, 941, 560)).copy()
for b in [(295, 12, 690, 172), (40, 40, 220, 132), (722, 40, 910, 132)]:
    soften(h, b)
save(h, "hero-home.jpg")

# world map: the valley, without the title and buttons. Pins, greeting card and chapter count are covered live.
m = mapi.crop((0, 0, 941, 1120)).copy()
for b in [(292, 18, 650, 175), (718, 42, 912, 138)]:
    soften(m, b)
save(m, "map-world.jpg", 82)

# practice header: Margo at a Paris café. Title and page dots softened; pills, back button and bubble covered live.
p = prac.crop((0, 0, 941, 470)).copy()
for b in [(350, 6, 600, 118), (432, 186, 620, 220)]:
    soften(p, b, radius=16, feather=10)
save(p, "hero-practice.jpg")

# objects for the journey cards (they sit on cream paper in the reference, as in the app)
j = home.crop((50, 995, 275, 1112)).copy()
soften(j, (228, 0, 225, 0)) if False else None
# the red '12' badge on the journal is painted over with the card's paper tone
d = ImageDraw.Draw(j); px = j.getpixel((5, 5)); jb = (183, 4, 225, 58)
j2 = j.copy(); soften(j2, jb, radius=8, feather=6); j = j2
save(j, "obj-journal.jpg")
save(home.crop((380, 1005, 560, 1110)), "obj-binoculars.jpg")
save(home.crop((700, 980, 840, 1118)), "obj-compass.jpg")
save(home.crop((30, 1248, 340, 1482)), "postcard-harbor.jpg")
save(mapi.crop((33, 33, 183, 178)), "margo-portrait.jpg")
save(prac.crop((618, 488, 840, 755)), "postcard-paris.jpg")
save(prac.crop((128, 600, 226, 745)), "sprig.jpg")

# chapter art (until the commissioned set of 17 arrives): meeting room, café street, Paris balcony, harbor
save(mapi.crop((106, 1128, 402, 1432)), "ch-business.jpg")
save(mapi.crop((0, 560, 300, 900)), "ch-daily.jpg")
save(prac.crop((640, 60, 941, 470)), "ch-phrases.jpg")
save(home.crop((48, 1262, 268, 1470)), "ch-shows.jpg")
