"""Original 120×240 integer-grid room. Only permanent furniture belongs here."""
from pathlib import Path
from PIL import Image, ImageDraw

im = Image.new("RGB", (120, 240), "#273c45")
g = ImageDraw.Draw(im)
def r(x, y, w, h, c):
    g.rectangle((x, y, x+w-1, y+h-1), fill=c)
def p(vertices, c):
    g.polygon(vertices, fill=c)
# Room shell: cooler window wall, darker corners and a single warm wood floor.
r(6, 0, 108, 137, "#405963")
r(7, 0, 106, 47, "#384c56")
r(1, 127, 118, 11, "#26383f")
r(0, 131, 120, 104, "#534043")
r(0, 132, 120, 2, "#866051")
for y in range(143, 232, 9):
    r(0, y, 120, 1, "#46353b")
    for x in range((y%4)*6, 120, 29):
        r(x, y, 1, 9, "#46353b")
        r(x+4, y+4, 7, 1, "#634746")
# Window and storm clouds.
r(32, 29, 56, 65, "#253541")
r(34, 31, 52, 60, "#b18b72")
r(37, 34, 46, 54, "#283b57")
p([(37,74),(47,64),(55,67),(66,62),(82,70),(82,87),(37,87)], "#354d6b")
p([(37,83),(49,76),(58,79),(69,72),(82,81),(82,88),(37,88)], "#263647")
r(40, 63, 2, 6, "#667f92")
for x,y in [(42,51),(50,42),(70,47),(76,59),(45,81),(74,78),(62,37)]:
    r(x, y, 1, 4, "#7592a4")
r(59, 34, 2, 54, "#aa816a")
r(37, 59, 46, 2, "#aa816a")
r(30, 90, 60, 4, "#d1a580")
r(30, 94, 60, 2, "#876455")
# A bare two-tier display shelf. Achievements are separate sprite layers.
r(84, 105, 29, 1, "#31454d")
r(84, 106, 29, 27, "#253942")
r(86, 108, 25, 22, "#30454e")
r(84, 105, 2, 28, "#936c56")
r(111, 105, 2, 28, "#936c56")
for y in [105,119,130]:
    r(84, y, 29, 2, "#be9065")
# Desk, shadow, drawers, a paper notebook that belongs to X.
p([(8,153),(50,153),(58,158),(15,158)], "#392f39")
r(15, 119, 3, 35, "#2b3036")
r(48, 119, 3, 35, "#2b3036")
r(33, 122, 17, 22, "#795748")
for y in [124,132,140]:
    r(33, y, 16, 1, "#55413e")
    r(39, y+2, 4, 1, "#d2a875")
p([(17,111),(46,111),(54,119),(8,119)], "#ce996a")
r(8,119,47,4,"#90634e")
p([(20,114),(30,114),(34,117),(16,117)], "#e8c893")
r(22,115,6,1,"#b78c60")
# A flat stitched rug anchors X, with empty walking space around it.
p([(40,152),(84,152),(104,185),(22,185)], "#382d39")
p([(41,151),(84,151),(100,181),(25,181)], "#997263")
p([(43,154),(82,154),(94,177),(31,177)], "#516966")
p([(46,157),(79,157),(87,174),(39,174)], "#627c73")
for x in range(31, 98, 5):
    r(x, 181, 2, 3, "#c09774")
# A hint of the doorway; not decoration inventory.
r(102, 28, 12, 65, "#2b3e45")
r(104, 31, 10, 59, "#567078")
r(105, 61, 2, 2, "#cba76c")
dest = Path(__file__).resolve().parents[1] / "assets" / "x-room-grid.png"
im.resize((480, 960), Image.Resampling.NEAREST).save(dest, optimize=True)
