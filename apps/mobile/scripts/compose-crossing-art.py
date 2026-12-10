"""Extract the walk-behind foreground from the continuous room painting.

The panorama is an authored single canvas, not a stitch of the original
attic/cupboard shots. The trim, woven carpet and furniture are continuous
in the base. Trace only opaque furniture in the overlay: the two open spaces
between the table legs must remain transparent to show X walking behind it.

Coordinates are on the 732 x 520 art grid. The foreground crop coordinates
also live in roomCrossing.ts, where they pin the layer to the same world.
"""
from pathlib import Path
from PIL import Image, ImageDraw

props = Path(__file__).resolve().parents[1] / "assets" / "room-props"
scale = 2
crop = (294, 318, 461, 520)
world = Image.open(props / "x-room-crossing-panorama.webp").convert("RGBA")
assert world.size == (732 * scale, 520 * scale), world.size
mask = Image.new("L", world.size)
draw = ImageDraw.Draw(mask)

def silhouette(points):
    draw.polygon([(round(x * scale), round(y * scale)) for x, y in points], fill=255)

# Leaves and clay pot.
silhouette([(333,354),(333,349),(337,343),(338,336),(343,332),(350,332),
 (353,328),(358,327),(361,322),(366,320),(372,323),(373,328),(370,333),
 (377,333),(382,336),(386,342),(389,348),(386,352),(381,350),(377,353),
 (373,352),(370,360),(367,367),(365,373),(358,377),(348,377),(342,374),
 (338,370),(336,361)])
# Main tabletop and cloth, then independent legs (negative space stays open).
silhouette([(301,376),(335,368),(371,368),(397,375),(398,386),(392,392),
 (385,394),(381,399),(377,400),(373,398),(367,403),(362,402),(358,407),
 (354,407),(350,405),(348,410),(343,411),(340,405),(334,405),(333,399),
 (326,399),(315,395),(306,391),(300,388)])
silhouette([(300,386),(315,393),(314,426),(307,430),(301,428)])
silhouette([(324,397),(338,399),(337,441),(332,445),(325,443)])
silhouette([(384,391),(396,384),(394,426),(388,431),(384,429)])
# Foreground book stack and its table.
silhouette([(331,422),(344,418),(356,413),(368,414),(379,418),(400,427),(407,430),
 (407,437),(404,445),(413,450),(420,451),(447,458),(450,462),(450,520),
 (301,520),(301,468),(300,451),(310,446),(324,443),(334,439)])
world.putalpha(mask)
world.crop(tuple(value * scale for value in crop)).save(
    props / "x-room-crossing-furniture.webp", lossless=True, method=6)
