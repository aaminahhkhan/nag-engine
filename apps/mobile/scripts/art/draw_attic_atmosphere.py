"""Pixel overlays calibrated on the existing chair-side painting (390×700 guide)."""
from pathlib import Path
from math import exp
from PIL import Image, ImageDraw

DEST = Path(__file__).resolve().parents[2] / 'assets' / 'room-props'
art = Image.new('RGBA', (91, 171))
d = ImageDraw.Draw(art)
mask = Image.new('1', art.size)
md = ImageDraw.Draw(mask)
# Preserve the painted rod, tied-back outer curtain, plant and books.
outline = [(12,1),(29,6),(50,13),(72,21),(79,26),(79,62),(82,109),
           (87,151),(68,158),(58,155),(54,142),(46,143),(42,131),
           (34,130),(26,137),(20,144),(12,144),(4,155),(5,123),(9,79),(11,34)]
md.polygon(outline, fill=1)
d.polygon(outline, fill='#514727')
folds = [
    ('#302e21',[(13,0),(20,3),(20,73),(13,158),(4,169),(8,88)]),
    ('#6e6237',[(24,0),(33,5),(31,45),(32,99),(24,165),(18,153),(23,91)]),
    ('#393322',[(35,3),(42,9),(40,63),(42,101),(40,158),(33,166),(36,104)]),
    ('#5d542f',[(47,10),(56,15),(51,68),(54,112),(53,161),(45,170),(46,100)]),
    ('#2d2b1d',[(58,13),(64,20),(61,77),(65,117),(63,167),(56,161),(59,109)]),
    ('#655936',[(68,17),(74,21),(72,75),(73,105),(80,159),(69,170),(66,104)]),
    ('#393325',[(76,18),(84,25),(83,92),(91,158),(85,166),(77,110)]),
]
for fill,poly in folds:
    d.polygon(poly,fill=fill)
for x,y in [(21,17),(38,23),(53,29),(70,35)]:
    d.line([(x-2,y),(x+4,y+2)],fill='#83744b',width=2)
for x,y in [(16,149),(29,145),(46,143),(61,156),(78,156)]:
    d.line([(x,y),(x+7,y-1)],fill='#3a2f22',width=3)
art.putalpha(mask.convert('L'))
art.resize((273,513),Image.Resampling.NEAREST).save(DEST/'attic-drawn-curtains.png')
glow=Image.new('RGBA',(120,160))
for y in range(160):
    for x in range(120):
        u=(x-59.5)/29; v=(y-50)/47
        alpha=int(92*exp(-1.4*(u*u+v*v)))
        if alpha>=1: glow.putpixel((x,y),(255,182,82,alpha))
glow.save(DEST/'attic-lantern-glow.png')
