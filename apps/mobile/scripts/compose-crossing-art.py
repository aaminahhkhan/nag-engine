"""Register the two original room paintings along one continuous rug.

Coordinates use a 390 × 520 art grid. The stitch follows the right of the
chair, then passes to the LEFT of the intact table, pot and stacked books.
The near painting’s duplicate rug edge is mixed into the cloth interior.
Foreground props remain a separate transparent layer above the walking X.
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
def projected_edge(y, anchors):
    for (a, u), (b, v) in zip(anchors, anchors[1:]):
        if a <= y <= b:
            return u + (v - u) * (y - a) / (b - a)
    return anchors[-1][1]


def eased(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


# The two paintings show the SAME rug. The near rug's right trim curves
# inward before the far painting's real right trim (at x~420). Continue the
# burgundy weave up to the table instead of keeping both trims. Only paint
# inside the rug polygon: leave its top border, central motifs, chair feet,
# and the foreground table/books unchanged.
inside_trim = [(362,331),(380,310),(405,296),(435,271),(465,254),(495,237),(520,218)]
cover_edge = [(362,342),(415,342),(426,335),(440,306),(520,306)]
unified_rug = world.copy()
source = world.load()
target = unified_rug.load()
for y in range(362 * scale, h * scale):
    art_y = y / scale
    left_edge = projected_edge(art_y, inside_trim)
    right_edge = projected_edge(art_y, cover_edge)
    for x in range(round(left_edge * scale), round(right_edge * scale)):
        distance = x / scale - left_edge
        alpha = eased(distance / 6) * eased((art_y - 362) / 11)
        # Mirror a narrow swatch of the original cloth. Retains the pixel
        # palette and grain; a scaled rug would distort the flower motif.
        wave = distance % 12
        sx = round((left_edge - 5 - min(wave, 12 - wave)) * scale)
        target[x, y] = tuple(round(a + alpha * (b - a))
                             for a, b in zip(source[x, y], source[sx, y]))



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
# Register the foreground overlap locally. The cupboard painting starts right
# at the planter/table; a straight crop through the cloth reads as a screen
# edge. Move the cropped left edge along the painted pot rim, tabletop and
# straight leg instead. Resample the floor and the occlusion mask together,
# so this cannot put a floating cutout over X on the crossing frames.
table_registration = [
    (330,0),(341,4),(346,5),(354,2),(372,2),
    (388,7),(421,7),(431,0),
]
registration = []
for y in range(330 * scale, 431 * scale):
    offset = projected_edge(y / scale, table_registration)
    for x in range(320 * scale, 383 * scale):
        room_x = x / scale
        influence = eased((room_x - 320) / 18) * (1 - eased((room_x - 344) / 39))
        sample = round(x + scale * offset * influence)
        if sample != x:
            registration.append((x, y, sample))


def register_table(image):
    moved = image.copy()
    source, target = image.load(), moved.load()
    for x, y, sample in registration:
        target[x, y] = source[sample, y]
    return moved


panorama = register_table(unified_rug)
panorama.save(assets/"room-props"/"x-room-crossing-panorama.webp",quality=91,method=6)
overlay=panorama.convert("RGBA")
mask=register_table(mask)
overlay.putalpha(mask)
overlay.crop((306*scale,302*scale,460*scale,h*scale)).save(
    assets/"room-props"/"x-room-crossing-furniture.webp",lossless=True,method=6)
