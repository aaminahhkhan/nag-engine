"""Repose one sleeve of the original standing X; preserve head/body/feet pixels."""
from pathlib import Path
from PIL import Image, ImageDraw

assets=Path(__file__).resolve().parents[2]/'assets'/'room-props'
source=Image.open(assets/'x-attic-idle.png').convert('RGBA')
ink='#302820'
for action in ('hold','release'):
    art=source.copy()
    d=ImageDraw.Draw(art)
    d.polygon([(59,46),(79,46),(79,77),(60,77),(60,65),(59,59)],fill=(0,0,0,0))
    if action=='hold':
        d.polygon([(57,43),(61,43),(66,53),(72,53),(76,55),(75,61),(70,63),(61,61),(57,54)],fill=ink)
        d.polygon([(58,45),(61,46),(65,54),(70,55),(70,60),(63,59),(59,53)],fill='#706038')
        d.line([(60,48),(63,54),(67,55)],fill='#9a8650',width=2)
        d.polygon([(70,54),(74,54),(75,56),(74,60),(71,60)],fill='#d29661')
        d.line([(72,55),(74,56)],fill='#efbb84')
    else:
        d.polygon([(57,43),(61,42),(66,46),(71,42),(74,39),(77,40),(79,44),(75,48),(67,55),(61,54),(57,49)],fill=ink)
        d.polygon([(58,44),(61,44),(66,48),(71,44),(74,47),(66,53),(61,52),(58,47)],fill='#776640')
        d.line([(61,45),(66,49),(70,46)],fill='#a08b55')
        d.polygon([(71,42),(75,40),(77,41),(78,43),(75,46),(73,45)], fill='#db9e65')
        d.line([(74,41),(76,41)],fill='#f0c18d')
    art.save(assets/f'x-attic-plane-{action}.png')
