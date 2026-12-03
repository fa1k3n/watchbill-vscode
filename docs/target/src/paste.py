"""Lays the sidebar and the status bar of side-42.png and side-36.png over the pictures that have no source yet (#61). Run after build.py
and after taking side-42.html and side-36.html at 1440 x 900, as the other pages. Needs Pillow."""
import pathlib
from PIL import Image
H=pathlib.Path(__file__).parent
BOX=(48,32,410,876)  # the sidebar: right of the activity bar, below the title, above the status bar
BAR=(0,876,1440,900)  # the status bar, with the counts that were the strip of pills
for name,side in [("answer","side-42"),("blocking","side-42"),("resources","side-42"),("start","side-36")]:
    pic=Image.open(H.parent/f"{name}.png").convert("RGB")
    src=Image.open(H/f"{side}.png").convert("RGB")
    for box in (BOX,BAR):
        pic.paste(src.crop(box),box[:2])
    pic.save(H.parent/f"{name}.png")
print("pasted")
