"""Draw three warm pixel-art hand poses from the same sleeve and palette."""
from pathlib import Path
from PIL import Image, ImageDraw

assets=Path(__file__).resolve().parents[2]/'assets/room-props'
poses={
'rock':[
  (4,18),(4,13),(6,10),(7,6),(11,5),(12,3),(16,3),(17,4),(21,4),(24,6),(27,8),
  (29,12),(29,17),(26,22),(20,24),(19,27),(7,27),(7,23)],
'paper':[
  (5,18),(2,15),(3,11),(6,10),(9,13),(9,4),(10,1),(13,1),(15,4),(15,10),
  (16,2),(19,1),(21,3),(21,11),(22,5),(25,4),(27,6),(26,12),(29,8),(31,9),
  (31,13),(29,20),(26,24),(20,26),(19,29),(7,29),(7,24)],
'scissors':[
  (5,19),(4,15),(7,12),(10,11),(9,5),(9,2),(11,1),(14,3),(17,12),(20,7),
  (23,2),(26,2),(28,4),(27,8),(23,15),(27,14),(30,17),(28,21),(25,24),
  (19,25),(18,28),(7,28),(7,24)],
}
rim='#492c24';lit='#dda477';midtone='#c88864';highlight='#f3c28a';shadow='#93553f'
for name,points in poses.items():
    art=Image.new('RGBA',(34,32));d=ImageDraw.Draw(art)
    d.polygon(points,fill=lit,outline=rim,width=1)
    d.polygon([(7,24),(19,25),(19,28),(17,30),(7,30),(5,27)],fill='#676c43',outline='#38402e')
    d.line([(7,24),(17,25)],fill='#a1a46b')
    d.line([(20,24),(25,22),(28,17)],fill=shadow,width=2)
    d.line([(10,18),(16,20),(21,19)],fill=midtone,width=2)
    if name=='rock':
        d.line([(8,9),(11,8),(16,8),(21,8),(24,10)],fill=highlight,width=2)
        for x in (13,17,21):d.line([(x,8),(x,12)],fill=shadow)
    elif name=='paper':
        for x,y in [(11,4),(18,4),(24,7),(29,11)]:d.line([(x,y),(x,y+3)],fill=highlight)
        d.line([(12,13),(13,16),(17,17)],fill=shadow)
    else:
        d.line([(11,3),(13,8),(16,14)],fill=highlight)
        d.line([(25,4),(22,10),(19,14)],fill=highlight)
        d.line([(20,16),(23,19),(26,18)],fill=shadow)
    art.resize((136,128),Image.Resampling.NEAREST).save(assets/('hand-'+name+'.png'),optimize=True)
