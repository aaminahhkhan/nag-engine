"""Room-specific sprite art: paper glider and the woven basket target."""
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[2] / 'assets/room-props'

def save(img,name):
    img.resize((img.width*4,img.height*4),Image.Resampling.NEAREST).save(out/name,optimize=True)

plane=Image.new('RGBA',(28,15)); d=ImageDraw.Draw(plane)
d.polygon([(1,1),(27,6),(13,14),(9,10),(4,10)],fill='#433329')
d.polygon([(2,2),(24,6),(9,8)],fill='#fcf1d1')
d.polygon([(9,8),(24,6),(13,13),(12,9)],fill='#bfaa7c')
d.line([(3,3),(11,7),(24,6)], fill='#e0c999')
d.line([(13,12),(15,10),(24,6)],fill='#e5d7ac')
save(plane,'paper-glider.png')

basket=Image.new('RGBA',(36,28));d=ImageDraw.Draw(basket)
d.ellipse((1,19,35,27),fill='#38291f88')
d.polygon([(2,9),(34,9),(30,23),(26,26),(9,26),(5,22)],fill='#36251f')
d.polygon([(4,10),(32,10),(29,21),(26,24),(10,24),(7,21)],fill='#a46839')
d.ellipse((2,3,34,13),fill='#36251f');d.ellipse((4,4,32,12),fill='#dba472')
d.ellipse((6,6,30,11),fill='#6a422d');d.ellipse((9,8,26,11),fill='#482e23')
for y in range(14,24,3):
    d.line([(7,y),(28,y)],fill='#704829')
    for x in range(8+(y%2)*3,28,6):
        d.line([(x,y),(x+1,y-2)],fill='#d59255')
d.line([(6,10),(12,12),(24,12),(31,10)],fill='#edb77b',width=2)
save(basket,'paper-basket.png')
