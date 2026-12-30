import pathlib,base64
from playwright.sync_api import sync_playwright
S={'Vault centers, simple':('Vault door, simpler centers',[('vault-simple-plate','Plain, no center'),('vault-simple-dot','One gold dot'),('vault-simple-ring','One ring'),('vault-simple-bar','One bar'),('vault-simple-hole','Open middle')]),
'Map table':("The captain's map table",[('maptable-screen','Screen, sci-fi'),('maptable-holo','Hologram, sci-fi'),('maptable-map','Wood and paper map, any game'),('maptable-flags','Plain gray, flags, any game')]),
'House plain':('House, plain and clean',[('house-plain-outline','Outline with a door'),('house-plain-solid','Solid white'),('house-plain-simple','Outline, no door'),('house-plain-green','Solid green')])}
u=lambda f:'data:image/png;base64,'+base64.b64encode(pathlib.Path(f+'.png').read_bytes()).decode()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':750,'height':400})
    for name,(title,rows) in S.items():
        h=''.join(f'<div class=c><div class=b><img src="{u(f)}"></div><div class=r><div class=s><img src="{u(f)}"></div><div><b>{"ABCDE"[i]}</b><br>{t}</div></div></div>' for i,(f,t) in enumerate(rows))
        g.set_content(f'<style>body{{margin:0;background:#050a07;color:#2ee67f;font:22px "DejaVu Sans Mono",monospace;padding:30px 26px}}h1{{color:#fff;font-size:34px;margin:0 0 24px}}.g{{display:grid;grid-template-columns:1fr 1fr;gap:28px 18px}}.b{{width:256px;height:256px;margin:0 auto 10px;border:2px solid #2ee67f;border-radius:24px}}.b img{{width:100%}}.r{{display:flex;gap:14px;align-items:center}}.s{{flex:none;width:104px;height:104px;border:2px solid #2ee67f;border-radius:22px}}.s img{{width:100%}}b{{color:#fff;font-size:30px}}</style><h1>{title}</h1><div class=g>{h}</div>')
        g.screenshot(path=name+'.jpg',type='jpeg',quality=88,full_page=True)
    b.close()
