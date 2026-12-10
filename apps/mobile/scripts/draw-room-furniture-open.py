"""Draw the registered cupboard/drawer overlays on a 195×400 logical room grid."""
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parents[1] / "assets"
SIZE = (195, 400)


def layer():
    im = Image.new("RGBA", SIZE)
    d = ImageDraw.Draw(im)
    return im, d.polygon, d.line


def save(im, name):
    # Keep every transparent margin: their edges register to the full backdrop.
    im.save(ASSETS / f"room-{name}.png", optimize=True)


# Register all drawer pieces to one three-axis projection. The drawer face
# follows the painted fronts below; the depth axis follows the desktop edge.
# Translating along depth keeps the rails parallel and the floor level.
def drawer_point(u, depth, down):
    return (round(52 + 43*u + 24*depth), round(161 - 19*u + 13*depth + down))


def drawer_poly(poly, points, color):
    poly([drawer_point(*pt) for pt in points], color)


def drawer_line(line, points, color, width=1):
    line([drawer_point(*pt) for pt in points], color, width)


im, poly, line = layer()
q = lambda points, color: drawer_poly(poly, points, color)
l = lambda points, color, width=1: drawer_line(line, points, color, width)
# Shadowed socket cut into the original closed upper drawer only.
q([(0,0,0),(1,0,0),(1,0,27),(0,0,27)], "#341e14")
q([(.07,0,3),(.94,0,3),(.94,0,24),(.07,0,24)], "#1c110d")
l([(0,0,0),(1,0,0)], "#9f6637", 2)
l([(0,0,1),(0,0,26)], "#59331c", 2)
# Back of the opening remains recessed while a single rectangular box projects
# toward the room. Both sides use the same slide vector and wall height.
q([(0,.01,17),(1,.01,17),(1,.98,17),(0,.98,17)], "#805733")
q([(.09,.06,17),(.93,.06,17),(.93,.89,17),(.09,.89,17)], "#987047")
l([(.12,.28,17),(.89,.28,17)], "#89603d")
l([(.1,.48,17),(.88,.48,17)], "#89603d")
# Far side, then near side: apron and side walls, not triangular wedges.
q([(1,0,9),(1,.98,9),(1,.98,23),(1,0,23)], "#9e6536")
q([(.91,.03,9),(.91,.94,9),(.91,.94,16),(.91,.03,16)], "#664025")
l([(1,0,11),(1,.98,11)], "#c38a51", 2)
q([(0,0,9),(0,.98,9),(0,.98,23),(0,0,23)], "#6d4329")
l([(0,.01,9),(0,.98,9)], "#b37d46", 2)
l([(0,.1,19),(0,.87,19)], "#482a1e", 2)
q([(0,.98,9),(1,.98,9),(1,.98,26),(0,.98,26)], "#59331e")
q([(.04,.98,11),(.96,.98,11),(.96,.98,23),(.04,.98,23)], "#956039")
q([(.10,.98,14),(.90,.98,14),(.90,.98,21),(.10,.98,21)], "#804f2d")
l([(0,.98,10),(1,.98,10)], "#c0874d", 2)
l([(0,.98,25),(1,.98,25)], "#40261a", 2)
q([(.39,.98,15),(.63,.98,15),(.63,.98,21),(.39,.98,21)], "#41271b")
l([(.42,.98,16),(.60,.98,16),(.60,.98,20),(.42,.98,20)], "#ba8d59")
save(im, "drawer-open")

im, poly, line = layer()
q = lambda points, color: drawer_poly(poly, points, color)
l = lambda points, color, width=1: drawer_line(line, points, color, width)
# Same depth and width axes as the bottom panel: no independent paper tilt.
q([(.16,.17,17),(.72,.17,17),(.79,.63,17),(.22,.63,17)], "#5a3e29")
q([(.18,.15,16),(.70,.15,16),(.76,.59,16),(.23,.59,16)], "#ecd39b")
q([(.2,.17,16),(.68,.17,16),(.73,.55,16),(.24,.55,16)], "#f2d9a5")
l([(.20,.17,16),(.48,.43,16),(.68,.17,16)], "#ad8656")
l([(.24,.55,16),(.45,.40,16),(.48,.43,16),(.53,.39,16),(.73,.55,16)], "#c4a16b")
q([(.43,.37,16),(.50,.34,16),(.56,.39,16),(.52,.47,16),(.45,.47,16)], "#a45a48")
save(im, "drawer-note")

im, poly, line = layer()
# Recess boundaries align to the original painted case, above its kick plate.
poly([(43, 83), (105, 76), (106, 248), (43, 247)], "#21140f")
poly([(43, 83), (105, 76), (101, 90), (54, 99)], "#2b1b11")
poly([(54, 99), (101, 90), (101, 224), (55, 226)], "#412b20")
poly([(43, 83), (54, 99), (55, 225), (43, 246)], "#352317")
poly([(101, 90), (105, 76), (106, 247), (101, 224)], "#251910")
line([(46, 90), (50, 102), (51, 229), (44, 244)], "#5a3b26")
line([(102, 93), (102, 221)], "#352216")
rng = Random(504)
for x in range(55, 101):
    y = rng.randint(102, 119)
    for _ in range(4):
        length = rng.randint(6, 25)
        line([(x, y), (x, min(y+length, 224))], rng.choice(["#493125", "#4d3324", "#3b271c", "#452e21"]))
        y += length + rng.randint(4, 14)
for x in [60, 73, 87, 97]:
    line([(x, 98), (x+1, 223)], "#382318")
# Bottom panel recedes to the back wall; the warm front lip rests on the original sill.
poly([(55, 225), (101, 224), (105, 245), (44, 245)], "#654329")
poly([(55, 225), (101, 224), (102, 229), (52, 231)], "#4d331f")
for x in [56, 68, 80, 94]:
    line([(x, 226), (x+(x-76)//5, 243)], "#573b27")
line([(45, 245), (105, 246)], "#ad7446", 2)
line([(45, 247), (103, 248)], "#442819")
# Rail goes into drill holes in both sidewalls, not edge-to-edge on top of the panels.
line([(47, 106), (102, 97)], "#241910", 5)
line([(48, 104), (102, 95)], "#9c7049", 3)
line([(49, 104), (101, 96)], "#c2925d")
line([(47, 104), (47, 108)], "#513626", 3)
line([(102, 95), (102, 99)], "#563b28", 2)
# Hanging olive coat: folded shoulders, separate sleeves, dark opening and stitched lapels.
line([(67, 116), (67, 108), (70, 106), (72, 108), (72, 112)], "#c1975c")
line([(67, 115), (58, 125), (77, 121), (67, 115)], "#92754f", 2)
poly([(62, 120), (73, 117), (79, 121), (83, 157), (79, 178), (75, 178), (76, 210),
      (73, 219), (53, 223), (51, 217), (54, 177), (47, 181), (46, 168), (48, 147), (53, 129)], "#2a2b1b")
poly([(62, 122), (72, 120), (78, 124), (80, 155), (78, 174), (74, 175), (73, 214),
      (54, 219), (55, 173), (50, 177), (49, 167), (51, 146), (54, 132)], "#66704a")
poly([(73, 121), (77, 125), (79, 153), (76, 171), (74, 164), (73, 145)], "#45543a")
poly([(59, 127), (62, 124), (64, 147), (60, 189), (61, 215), (54, 218), (56, 164)], "#788158")
poly([(66, 122), (72, 121), (68, 152), (69, 211), (65, 216), (63, 188), (65, 153)], "#354635")
poly([(60, 124), (65, 132), (64, 148), (60, 143), (59, 136)], "#9c9a65")
poly([(72, 121), (74, 132), (69, 146), (67, 135)], "#8b8f5e")
line([(51, 153), (50, 171)], "#889063", 1)
line([(55, 181), (61, 179)], "#a3a473")
line([(68, 177), (73, 175)], "#8e9466")
line([(57, 216), (72, 213)], "#9b9869", 2)
for y in [151, 161, 172, 184]:
    line([(65, y), (65, y+1)], "#baa372")
# Folded rose scarf, with a double end and fringes over the rail.
poly([(88, 102), (94, 100), (98, 105), (98, 144), (100, 156), (92, 158),
      (88, 148), (86, 126), (86, 108)], "#895146")
poly([(89, 105), (91, 104), (91, 126), (93, 147), (96, 151), (94, 155), (90, 146)], "#ac6d55")
line([(87, 110), (87, 133), (89, 148)], "#664637", 2)
for x in range(92, 100, 2):
    line([(x, 154), (x, 159)], "#9f684e")
# Blanket stack catches the warm amber light on the shelf.
poly([(80, 221), (100, 216), (103, 222), (103, 236), (79, 240), (76, 234), (76, 224)], "#8a6540")
poly([(78, 223), (99, 218), (101, 222), (78, 228)], "#d3ab6b")
poly([(78, 229), (101, 224), (101, 231), (78, 235)], "#b48a57")
line([(79, 230), (100, 226)], "#624e35")
line([(80, 235), (102, 231)], "#d2ad6e")
# Use the original door paint, including its moulding, grain and latches.
# Back sides use the same texture with an inside shadow and hinge knuckles.
from PIL import ImageEnhance

source = Image.open(ASSETS / "room-props/x-room-crossing-panorama.webp").convert("RGBA")
source = source.crop((684, 0, 1464, 1040)).resize(SIZE, Image.Resampling.NEAREST)
left_quad = [(44, 85), (44, 245), (74, 246), (74, 81)]
right_quad = [(73, 81), (73, 246), (104, 247), (104, 77)]


def door_texture(points):
    return source.transform((31, 167), Image.Transform.QUAD,
                            [a for xy in points for a in xy], Image.Resampling.NEAREST)


def panel(canvas, texture, hinge_x, top, bottom, edge_x, edge_top, edge_bottom, left, back):
    # Rasterize an outward rotating plane as vertical strip samples. Edges
    # stay on their hinge lines. The divergent top/bottom make depth visible.
    d = ImageDraw.Draw(canvas)
    spread = abs(edge_x-hinge_x)
    d.polygon([(hinge_x, top), (edge_x, edge_top), (edge_x, edge_bottom),
               (hinge_x, bottom)], fill="#412717")
    if back:
        texture = ImageEnhance.Brightness(texture).enhance(.79 if left else .67)
        texture = texture.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    start, end = sorted((hinge_x, edge_x))
    for x in range(start, end+1):
        depth = abs(x-hinge_x)/max(1,spread)
        y0 = round(top+(edge_top-top)*depth)
        y1 = round(bottom+(edge_bottom-bottom)*depth)
        u = round((x-start)*30/max(1,spread))
        strip = texture.crop((u, 0, u+1, texture.height)).resize((1, max(1,y1-y0+1)),
                                                               Image.Resampling.NEAREST)
        canvas.alpha_composite(strip, (x,y0))
    # Front/back bevel, thickness and hinge fittings read against the frame.
    thickness = (2 if left else -2) if back else (-1 if left else 1)
    d.polygon([(edge_x, edge_top), (edge_x+thickness, edge_top+1),
               (edge_x+thickness, edge_bottom-1), (edge_x, edge_bottom)],
              fill="#988064" if left and back else "#533723")
    d.line([(edge_x,edge_top+1),(edge_x,edge_bottom-1)], fill="#57351d")
    if back:
        for h in (32, 127):
            y=top+h
            d.rectangle((hinge_x-1, y, hinge_x+1, y+4),fill="#2b2118")
            d.line([(hinge_x,y),(hinge_x,y+3)],fill="#a37e51")


frames = [(28, 30), (26, 29), (21, 23), (15, 17), (8, 10), (.5, 3),
          (-7, -4), (-13, -10), (-19, -16), (-24, -22)]
columns = 6
sheet = Image.new("RGBA", (SIZE[0]*columns, SIZE[1]*2))
for index, (lw, rw) in enumerate(frames, start=1):
    canvas = im.copy()
    panel(canvas, door_texture(left_quad), 44, 85, 246, round(44+lw),
          round(81+min(index,7)*1.4), round(246+min(index,10)*1.35), True, lw<0)
    panel(canvas, door_texture(right_quad), 104, 77, 248, round(104-rw),
          round(81+min(index,10)*1.05), round(247+min(index,10)*1.25), False, rw<0)
    sheet.alpha_composite(canvas,(SIZE[0]*(index % columns), SIZE[1]*(index // columns)))
save(sheet, "cupboard-open")
