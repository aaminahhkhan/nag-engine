"""Register the two original room paintings and trace their foreground furniture.

Coordinates use a 390 × 520 art grid. The stitch follows the right of the
chair, then passes to the LEFT of the intact table, pot and stacked books.
Those props are copied onto a separate transparent layer over the walking X.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

assets = Path(__file__).resolve().parents[1] / "assets"
scale = 2
origin = 342
w, h = 390, 520
world_w = w + origin
def backdrop(name):
    return Image.open(assets / f"x-room-{name}.webp").convert("RGB").resize((w*scale,h*scale),Image.Resampling.LANCZOS)

left, right = backdrop("attic"), backdrop("cupboard")
world = Image.new("RGB",(world_w*scale,h*scale))
world.paste(left)
world.paste(right,(origin*scale,0))
cut = [(0,382),(224,378),(310,371),(344,347),(386,344),(425,343),(520,342)]
stitch = Image.new("L",left.size)
ImageDraw.Draw(stitch).polygon([(0,0)] + [(x*scale,y*scale) for y,x in cut] + [(0,h*scale)],fill=255)
world.paste(left,(0,0),stitch.filter(ImageFilter.GaussianBlur(.95*scale)))
world.save(assets/"room-props"/"x-room-crossing-panorama.webp",quality=91,method=6)

# Follow the original pixel shapes. Transparent gaps around the legs leave
# the floor visible while X walks behind the surface and the pot.
mask = Image.new("L",world.size)
draw = ImageDraw.Draw(mask)
def silhouette(points):
    draw.polygon([(round(x*scale),round(y*scale)) for x,y in points],fill=255)
silhouette([(343,307),(348,308),(354,315),(355,320),(363,323),(369,328),(369,337),
 (376,345),(377,353),(369,357),(366,370),(382,370),(396,376),(395,399),(390,406),
 (386,428),(374,429),(373,401),(351,404),(349,438),(343,435),(342,380),(343,368)])
silhouette([(310,463),(321,452),(337,444),(339,425),(356,416),(375,420),(386,416),
 (408,416),(427,425),(430,440),(442,445),(453,453),(456,464),(448,470),(447,520),
 (310,520)])
overlay=world.copy().convert("RGBA")
overlay.putalpha(mask)
overlay.crop((306*scale,302*scale,460*scale,h*scale)).save(
    assets/"room-props"/"x-room-crossing-furniture.webp",lossless=True,method=6)
