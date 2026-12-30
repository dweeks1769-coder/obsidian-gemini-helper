"""The 144-dot button pictures for the four solid sets: real 3D in color, real 3D steel, shaded steel, iPhone style. Run after render-real.py."""
import sys
from PIL import Image
from playwright.sync_api import sync_playwright
import game
N={'House':'house','Table':'map','Vault':'lock','Camera':'camera','Gear':'gear','Folder':'folder','Chat':'wave'}; out=sys.argv[1]
for st,name in(('mix','real'),('gun','realsteel')):
    for k,n in N.items(): Image.open(f'real-{st}-{k}.png').convert('RGBA').resize((144,144),Image.LANCZOS).save(f'{out}/{name}-{n}.png',optimize=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':144,'height':144})
    for st,name in(('steel','shaded'),('ios','iphone')):
        for k,n in N.items(): g.set_content(f'<body style="margin:0;overflow:hidden">{game.pic(k,st,144)}</body>');g.screenshot(path=f'{out}/{name}-{n}.png',omit_background=True)
    b.close()
