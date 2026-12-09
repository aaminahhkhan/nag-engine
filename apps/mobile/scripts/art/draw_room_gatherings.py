"""Draw X's carved box and tea props at their native pixel grids."""
from pathlib import Path
from PIL import Image, ImageDraw

DEST = Path(__file__).resolve().parents[2] / 'assets' / 'room-props'
ink, dark, wood, oak = '#291b1a', '#472c20', '#714c32', '#a57043'
gold, glint, brass = '#b4844e', '#ffdb90', '#765238'

def make(name, size, draw):
    img = Image.new('RGBA', size)
    draw(ImageDraw.Draw(img))
    img.resize((size[0]*4, size[1]*4), Image.Resampling.NEAREST).save(DEST / (name + '.png'))

def box(d, opened):
    d.polygon([(2,53),(12,49),(87,49),(94,54),(89,60),(10,60)], fill='#21141995')
    if opened:
        d.polygon([(8,28),(12,7),(82,7),(88,28)], fill=ink)
        d.polygon([(12,25),(16,11),(78,11),(84,25)], fill=oak)
        d.rectangle((17,14,77,22),fill=dark)
        d.polygon([(7,30),(89,30),(92,49),(4,49)], fill=ink)
        d.polygon([(10,32),(86,32),(89,44),(7,44)], fill=gold)
        d.polygon([(14,34),(82,34),(86,42),(10,42)], fill='#3e3034')
        d.polygon([(48,29),(50,36),(57,37),(51,40),(52,44),(48,42),(44,44),(45,40),(39,37),(46,36)],fill=glint)
    else:
        d.polygon([(4,26),(16,9),(80,9),(92,26),(91,54),(5,54)],fill=ink)
        d.polygon([(7,25),(17,11),(79,11),(89,25)], fill=oak)
        d.polygon([(13,23),(20,14),(77,14),(83,23)], fill=wood)
        d.line([(13,23),(20,14),(77,14)], fill=gold)
        for x in (25,48,71):
            d.polygon([(x,15),(x+4,18),(x,21),(x-4,18)], fill=brass)
            d.point((x,17), fill=glint)
        d.rectangle((7,28,89,50), fill=wood)
        d.rectangle((7,28,89,30),fill=gold)
        for x in (9,85):
            d.rectangle((x,29,x+2,49), fill=brass)
            d.point((x,32), fill=glint)
            d.point((x,47), fill=glint)
    d.rectangle((7,50,89,53), fill=dark)
    d.rectangle((11,54,20,56), fill=ink)
    d.rectangle((76,54,85,56), fill=ink)
    if not opened:
        d.rectangle((42,46,54,54), fill=ink)
        d.rectangle((44,47,52,52), fill=gold)
        d.point((48,49),fill=dark)

def kettle(d):
    d.ellipse((4,20,29,25),fill='#211419a0')
    d.line([(19,10),(21,6),(26,6),(28,9),(27,16),(23,20)],fill=ink,width=3)
    d.line([(21,10),(22,7),(26,7),(27,10),(26,15)],fill=gold)
    d.polygon([(9,12),(6,10),(1,10),(1,12),(5,13),(7,20),(11,19)],fill=ink)
    d.line([(3,11),(6,12),(8,17)],fill=gold,width=2)
    d.polygon([(7,13),(11,9),(20,9),(24,13),(25,19),(22,23),(9,23),(6,19)],fill=ink)
    d.polygon([(9,13),(12,11),(19,11),(22,14),(23,19),(20,21),(10,21),(8,18)],fill='#925b3e')
    d.line([(10,17),(11,14),(15,13),(18,13)],fill='#da9f62',width=2)
    d.rectangle((11,8,21,10),fill=gold)
    d.rectangle((14,6,18,8),fill=brass)

def cup(d, full=True):
    d.ellipse((0,14,24,21), fill='#211419a0')
    d.ellipse((1,13,23,19),fill='#a28157')
    d.ellipse((3,13,21,17),fill='#e2c196')
    d.line([(17,5),(22,5),(23,8),(21,11),(17,12)],fill=ink,width=3)
    d.line([(18,6),(22,6),(22,9),(19,11)],fill='#e2c196')
    d.polygon([(4,5),(18,5),(18,12),(15,16),(8,16),(5,12)],fill=ink)
    d.polygon([(5,7),(17,7),(16,12),(14,14),(9,14),(7,12)], fill='#caa780')
    d.ellipse((4,4,18,9), fill='#ead7ab')
    d.ellipse((6,5,16,7), fill='#855436' if full else '#ab9069')
    d.line([(7,9),(8,12)],fill='#f5dbab')

def snack(d, full=True):
    d.ellipse((1,10,24,20), fill='#231719a0')
    d.ellipse((2,7,25,18), fill='#af9068')
    d.ellipse((3,7,23,16), fill='#e2c29b')
    for x,y in (((6,8),(13,5),(16,9)) if full else ((16,9),)):
        d.polygon([(x,y),(x+5,y-1),(x+7,y+1),(x+6,y+5),(x+1,y+5),(x-1,y+3)],fill=wood)
        d.rectangle((x+1,y,x+5,y+3),fill='#d4a05e')
        d.point((x+3,y+1),fill=dark)
        d.point((x+2,y+3),fill=dark)

make('puzzle-box-shut', (96,61), lambda d: box(d,False))
make('puzzle-box-open', (96,61), lambda d: box(d,True))
make('tea-kettle', (30,26), kettle)
make('tea-cup', (25,22), cup)
make('tea-snacks', (27,21), snack)
make('tea-cup-empty', (25,22), lambda d: cup(d, False))
make('tea-snacks-shared', (27,21), lambda d: snack(d, False))

def tea_table(d):
    d.ellipse((7,43,80,58),fill='#21141972')
    # Back legs first, then the apron and nearer legs. All feet share one floor plane.
    d.polygon([(16,22),(22,21),(20,45),(15,47),(14,44)],fill=ink)
    d.polygon([(69,20),(75,24),(74,44),(69,44)],fill=ink)
    d.polygon([(13,28),(74,28),(72,35),(17,35)],fill=dark)
    d.line([(24,48),(62,48),(67,43)],fill=dark,width=3)
    d.polygon([(12,28),(19,28),(18,52),(14,55),(9,53)],fill=ink)
    d.polygon([(13,33),(17,32),(15,51),(11,53)],fill=oak)
    d.polygon([(62,31),(70,28),(72,52),(68,55),(63,54)],fill=ink)
    d.polygon([(64,34),(68,33),(70,52),(65,53)],fill=wood)
    d.polygon([(3,24),(18,11),(65,9),(83,20),(78,31),(8,34)],fill=ink)
    d.polygon([(6,24),(19,13),(64,11),(80,20),(75,26),(9,29)],fill=oak)
    d.polygon([(8,29),(76,26),(77,30),(10,33)],fill=wood)
    d.line([(11,24),(23,16),(61,14),(74,20)],fill=gold)
    d.line([(25,23),(43,22),(61,20)],fill='#865536')
    d.line([(40,16),(48,18),(58,17)],fill='#8c5c3a')
    d.line([(12,29),(58,27),(74,26)],fill='#c29051')
    d.rectangle((13,35,16,36),fill=brass)
    d.rectangle((65,36,68,37),fill=brass)
make('attic-tea-table',(86,60),tea_table)

def extract_desk_foreground():
    """Same painted pixels, cut only around the desk and its chair; keep the gaps clear."""
    scene=Image.open(DEST.parent/'x-room-attic.webp').convert('RGBA')
    sx,sy=scene.width/390,scene.height/700
    bounds=tuple(round(v) for v in (0,275*sy,185*sx,540*sy))
    art=scene.crop(bounds)
    alpha=Image.new('L', art.size)
    mask=ImageDraw.Draw(alpha)
    def silhouette(points, fill=255):
        mask.polygon([(round(x*art.width/370),round(y*art.height/530)) for x,y in points],fill=fill)
    # Desktop, candle, books, and rear furniture support.
    silhouette([(19,233),(40,201),(53,197),(52,155),(62,145),(59,119),(68,105),
      (75,123),(73,148),(80,156),(77,193),(91,192),(96,182),(86,155),(91,128),
      (102,123),(99,104),(92,82),(107,85),(106,68),(113,61),(122,103),(130,78),
      (139,85),(128,116),(142,124),(170,108),(193,106),(203,128),(239,135),(291,147),
      (320,158),(351,167),(352,367),(329,376),(325,238),(220,266),(175,292),
      (170,474),(109,522),(20,526)])
    # The desk chair can cover a passing figure without filling the gap beneath its seat.
    silhouette([(259,166),(285,155),(311,160),(327,173),(327,223),(315,302),
      (312,361),(317,444),(305,452),(297,450),(282,374),(253,385),(252,484),
      (241,494),(232,488),(232,410),(215,403),(206,426),(191,431),(191,387),
      (179,366),(178,321),(218,295),(229,291),(237,234),(238,193)])
    silhouette([(254,246),(272,223),(270,281),(250,295)],0)
    silhouette([(289,211),(306,202),(302,255),(286,273)],0)
    art.putalpha(alpha)
    art.save(DEST/'attic-desk-front.png',optimize=True)
extract_desk_foreground()
