"""Draw the original Blue Hour navigation sprites (no external art input).

Grid: 4×4, 14 logical pixels per tile, exported at 4× resolution.
The app crops the atlas on integer logical boundaries instead of creating
hundreds of native pixel views. Keep HomeQuestGlyph's atlas order in sync.
"""
from pathlib import Path
from PIL import Image, ImageDraw

CELL, COLS, ROWS, SCALE = 14, 4, 4, 4
INK = "#382f4c"
CREAM = "#fff0cf"
GOLD = "#e8b96a"
SHADOW = "#aa7057"
BLUE = "#81abc4"
BLUE_DARK = "#54758e"
SAGE = "#8db9a1"
SAGE_DARK = "#527e71"
ROSE = "#dc8999"
ROSE_DARK = "#a14e66"
LILAC = "#a4a0c6"
LILAC_DARK = "#686595"

def tile():
    img = Image.new("RGBA", (CELL, CELL))
    return img, ImageDraw.Draw(img)

def rect(d, x1, y1, x2, y2, fill, outline=None):
    d.rectangle((x1,y1,x2,y2), fill=fill, outline=outline)

def poly(d, points, fill):
    d.polygon(points, fill=fill)

def agenda():
    im,d=tile(); rect(d,2,3,11,12,CREAM,INK); rect(d,3,4,10,5,BLUE); rect(d,4,1,5,3,GOLD,INK); rect(d,8,1,9,3,GOLD,INK)
    for y in (7,9): rect(d,4,y,9,y,BLUE_DARK)
    d.line([(4,10),(5,11),(8,8)],fill=SAGE_DARK,width=1); return im

def chat():
    im,d=tile(); poly(d,[(2,2),(11,2),(12,3),(12,9),(10,11),(7,11),(3,13),(3,10),(1,9),(1,3)],INK)
    poly(d,[(3,3),(10,3),(11,4),(11,8),(9,10),(6,10),(4,11),(4,9),(2,8),(2,4)],BLUE)
    rect(d,3,3,10,4,CREAM); rect(d,4,6,4,7,INK); rect(d,6,6,7,7,INK); rect(d,9,6,9,7,INK); return im

def room():
    im,d=tile(); rect(d,2,1,11,12,INK); rect(d,3,2,10,12,SHADOW); rect(d,4,3,9,11,GOLD)
    rect(d,5,4,8,6,INK); rect(d,6,5,7,5,LILAC); rect(d,8,8,9,9,INK); rect(d,8,8,8,8,CREAM); rect(d,1,12,12,12,INK); return im

def cards():
    im,d=tile(); rect(d,4,1,11,10,LILAC,INK); rect(d,2,3,9,12,CREAM,INK)
    rect(d,3,4,4,11,BLUE); rect(d,5,5,8,5,BLUE_DARK); rect(d,5,7,8,7,BLUE_DARK); rect(d,5,9,7,9,SAGE_DARK); return im

def focus():
    im,d=tile(); rect(d,2,1,11,2,GOLD,INK); rect(d,2,11,11,12,GOLD,INK)
    poly(d,[(3,3),(10,3),(10,4),(7,7),(10,10),(3,10),(6,7),(3,4)],INK)
    poly(d,[(4,3),(9,3),(9,4),(6,7),(9,10),(4,10),(7,7),(4,4)],CREAM)
    rect(d,5,4,8,4,GOLD); rect(d,6,5,7,5,GOLD); rect(d,6,9,7,9,GOLD); rect(d,5,10,8,10,GOLD); return im

def promises():
    im,d=tile(); rect(d,1,4,12,11,ROSE_DARK,INK); rect(d,2,5,11,10,CREAM)
    d.line([(2,5),(6,8),(11,5)],fill=SHADOW,width=1)
    poly(d,[(4,6),(5,5),(6,6),(7,5),(8,6),(8,7),(6,9),(4,7)],INK)
    poly(d,[(5,6),(6,7),(7,6),(7,7),(6,8),(5,7)],ROSE); return im

def health():
    im,d=tile(); rect(d,4,2,9,4,INK); rect(d,5,3,8,3,CREAM); rect(d,1,4,12,12,SAGE_DARK,INK); rect(d,2,5,11,11,SAGE)
    rect(d,2,5,11,6,CREAM); rect(d,6,6,7,10,CREAM); rect(d,4,7,9,8,CREAM); return im

def progress():
    im,d=tile(); rect(d,1,2,12,12,CREAM,INK); rect(d,3,8,4,10,SAGE_DARK); rect(d,6,6,7,10,BLUE_DARK); rect(d,9,4,10,10,ROSE_DARK)
    rect(d,3,8,4,8,SAGE); rect(d,6,6,7,6,BLUE); rect(d,9,4,10,4,ROSE); rect(d,2,11,11,11,INK); return im

def gift():
    im,d=tile(); rect(d,2,5,11,12,ROSE,INK); rect(d,1,4,12,6,ROSE_DARK,INK); rect(d,6,5,7,11,GOLD)
    poly(d,[(3,1),(5,1),(6,3),(7,3),(8,1),(10,1),(11,2),(10,4),(3,4),(2,2)],INK)
    poly(d,[(3,2),(5,2),(6,3),(4,3)],GOLD); poly(d,[(8,2),(10,2),(9,3),(7,3)],GOLD); rect(d,3,8,4,9,CREAM); return im

def shop():
    im,d=tile(); rect(d,2,5,11,12,LILAC,INK); rect(d,4,7,6,12,INK); rect(d,5,8,5,11,GOLD); rect(d,8,7,10,9,BLUE_DARK); rect(d,9,8,9,8,CREAM)
    poly(d,[(2,2),(11,2),(13,5),(12,6),(1,6),(0,5)],INK)
    for i,c in enumerate((ROSE,CREAM,ROSE,CREAM,ROSE)):
        rect(d,2+i*2,3,3+i*2,5,c)
    return im

def trophy():
    im,d=tile(); rect(d,1,3,4,7,GOLD,INK); rect(d,9,3,12,7,GOLD,INK); rect(d,3,2,10,8,GOLD,INK); rect(d,4,3,9,4,CREAM)
    rect(d,5,8,8,9,SHADOW,INK); rect(d,6,9,7,11,GOLD); rect(d,4,11,9,12,GOLD,INK); rect(d,4,5,4,6,CREAM); return im

def guide():
    im,d=tile(); poly(d,[(1,3),(5,2),(7,4),(9,2),(12,3),(12,11),(9,10),(7,12),(5,10),(1,11)],INK)
    poly(d,[(2,4),(5,3),(6,5),(6,10),(5,9),(2,10)],CREAM); poly(d,[(8,5),(9,3),(11,4),(11,10),(9,9),(8,10)],BLUE)
    rect(d,3,5,5,5,BLUE_DARK); rect(d,3,7,5,7,BLUE_DARK); rect(d,9,5,10,5,CREAM); rect(d,9,7,10,7,CREAM); return im

def rest():
    im,d=tile(); poly(d,[(7,1),(4,2),(2,5),(2,9),(4,12),(8,12),(11,10),(12,7),(9,8),(6,6),(5,3)],INK)
    poly(d,[(5,2),(3,5),(3,9),(5,11),(8,11),(10,9),(8,9),(5,6),(4,3)],GOLD); rect(d,4,5,4,7,CREAM)
    rect(d,10,1,10,4,LILAC_DARK); rect(d,9,2,11,3,LILAC_DARK); rect(d,10,2,10,3,CREAM); return im

def coin():
    im,d=tile(); poly(d,[(4,1),(9,1),(12,4),(12,9),(9,12),(4,12),(1,9),(1,4)],INK)
    poly(d,[(4,2),(9,2),(11,4),(11,9),(9,11),(4,11),(2,9),(2,4)],GOLD)
    rect(d,4,3,9,3,CREAM); rect(d,3,4,3,8,CREAM); rect(d,8,5,8,8,SHADOW); rect(d,6,4,7,9,CREAM); return im

def xp():
    im,d=tile(); poly(d,[(6,0),(8,4),(12,5),(9,8),(10,12),(6,10),(2,12),(3,8),(0,5),(4,4)],INK)
    poly(d,[(6,2),(7,5),(10,5),(8,8),(9,10),(6,9),(4,10),(5,8),(2,6),(5,5)],LILAC); rect(d,5,5,6,7,CREAM); return im

def plan():
    im,d=tile(); rect(d,2,2,11,12,CREAM,INK); rect(d,5,1,8,3,BLUE,INK)
    rect(d,4,5,9,5,BLUE_DARK); rect(d,4,7,9,7,BLUE_DARK); rect(d,4,9,5,10,SAGE_DARK); rect(d,6,8,7,9,SAGE_DARK); rect(d,8,7,9,8,SAGE_DARK); return im

sprites = [agenda, chat, room, cards, focus, promises, health, progress, gift, shop, trophy, guide, rest, coin, xp, plan]
atlas=Image.new("RGBA", (COLS*CELL, ROWS*CELL))
for i, fn in enumerate(sprites):
    atlas.alpha_composite(fn(), ((i%COLS)*CELL, (i//COLS)*CELL))
target = Path(__file__).resolve().parents[1]/"assets/home/quest-glyphs.png"
atlas.resize((COLS*CELL*SCALE, ROWS*CELL*SCALE), Image.Resampling.NEAREST).save(target, optimize=True)
print(target)
