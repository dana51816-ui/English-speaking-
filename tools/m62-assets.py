# M6.1b assets from the second set of 3D references: Margo (3D) and the world map.
# The map's baked signs that match our four tracks, its chapter sign and its progress board are covered live in the app;
# the other signs, check marks and play button are softened away so no invented progress shows.
# Run: python3 tools/m62-assets.py   (reads tools/assets/ref62-*.png, writes app-m61/img/)
import os
from PIL import Image, ImageFilter, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def soften(im, box, radius=22, feather=14):
    """Replace a box with a blur of its surroundings, feathered at the edges (as in m6-assets.py)."""
    x0, y0, x1, y1 = box; pad = radius * 3
    ox, oy = max(0, x0 - pad), max(0, y0 - pad)
    big = im.crop((ox, oy, min(im.width, x1 + pad), min(im.height, y1 + pad)))
    bl = big.filter(ImageFilter.GaussianBlur(radius)).filter(ImageFilter.GaussianBlur(radius // 2))
    mask = Image.new("L", big.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((x0 - ox, y0 - oy, x1 - ox, y1 - oy), radius=feather, fill=255)
    im.paste(bl, (ox, oy), mask.filter(ImageFilter.GaussianBlur(feather)))
A = lambda n: Image.open(os.path.join(ROOT, "tools", "assets", "ref62-" + n + ".png")).convert("RGB")
OUT = os.path.join(ROOT, "app-m61", "img")
card, grid, mp = A("card"), A("grid"), A("map")
def save(im, name, w=None, q=85):
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name), quality=q, optimize=True, progressive=True); print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")
save(card.crop((70, 175, 440, 545)), "margo3d.jpg", 300)          # face for the round medallions
save(card.crop((0, 170, 420, 690)), "margo3d-bust.jpg", 420)      # bust for the home card
save(grid.crop((806, 880, 1000, 1150)), "margo3d-happy.jpg")      # end of a round
m = mp.crop((0, 100, 1199, 1110)).copy()
for b in [(552, 236, 732, 338), (900, 300, 1120, 394), (866, 546, 1064, 654), (303, 383, 367, 447), (693, 343, 752, 402), (1055, 465, 1120, 530)]:
    x0, y0, x1, y1 = b; soften(m, (x0, y0 - 100, x1, y1 - 100), radius=14, feather=10)
save(m, "map61.jpg", 1199, 82)
