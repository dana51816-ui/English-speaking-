# M6.1 assets: cut the three approved 3D reference images into the pieces the app uses.
# Objects keep their cream studio background; in the app they sit on matching cream cards with a soft edge mask.
# Run: python3 tools/m61-assets.py   (reads tools/assets/ref61-{a,b,c}.png, writes app-m61/img/)
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda n: Image.open(os.path.join(ROOT, "tools", "assets", "ref61-" + n + ".png")).convert("RGB")
OUT = os.path.join(ROOT, "app-m61", "img")
a, b, c = A("a"), A("b"), A("c")

def save(im, name, w=None, q=84):
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name), quality=q, optimize=True, progressive=True)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")

# home hero: the WORDPLAY sign with its ribbon, bulb, letter tiles, pencils and globe
save(c.crop((0, 0, 1672, 560)), "h61-home.jpg", 1290)
# objects for tiles and cards
save(a.crop((1270, 250, 1672, 790)), "o61-globe.jpg", 420)
save(c.crop((0, 420, 545, 941)), "o61-books.jpg", 420)
save(c.crop((1225, 330, 1505, 750)), "o61-pencils.jpg", 320)
save(b.crop((1200, 0, 1450, 270)), "o61-balloon.jpg", 300)
save(c.crop((220, 40, 440, 330)), "o61-bulb.jpg", 260)
save(b.crop((820, 30, 1070, 180)), "o61-plane.jpg", 300)
save(a.crop((130, 630, 370, 840)), "o61-star.jpg", 260)
save(b.crop((90, 0, 480, 260)), "o61-lamp.jpg", 400)
# track art (chapter cards, scenes, listening stage)
save(b.crop((140, 0, 566, 520)), "ch61-business.jpg", 560)
save(a.crop((1340, 110, 1672, 790)), "ch61-daily.jpg", 400)
save(c.crop((0, 40, 420, 760)), "ch61-phrases.jpg", 420)
save(b.crop((1250, 0, 1672, 730)), "ch61-shows.jpg", 422)
