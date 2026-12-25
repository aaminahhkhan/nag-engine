"""Original Blue Hour glass of water, a 14px sprite exported at 4x."""
from pathlib import Path
from PIL import Image, ImageDraw
img=Image.new("RGBA",(14,14)); d=ImageDraw.Draw(img)
d.polygon([(2,1),(11,1),(12,2),(10,12),(3,12),(1,2)],fill="#382f4c")
d.polygon([(2,2),(11,2),(9,11),(4,11)],fill="#fff0cf")
d.polygon([(3,5),(5,5),(6,6),(10,6),(9,11),(4,11)],fill="#81abc4")
d.rectangle((4,7,4,9),fill="#dceef1")
d.rectangle((8,8,9,10),fill="#54758e")
d.line([(3,2),(10,2)],fill="#fffaf0")
img.resize((56,56),Image.Resampling.NEAREST).save(Path(__file__).resolve().parent.parent/"assets/home/care-water.png")
