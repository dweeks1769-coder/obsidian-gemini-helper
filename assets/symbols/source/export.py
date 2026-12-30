"""Makes the 144-dot picture of each button for every company, into assets/symbols/sets. Run from this folder, after sets.py's pieces are here."""
import base64,re,sys
from playwright.sync_api import sync_playwright
src=open('sets.py').read(); ns={}
exec(src[:src.index('with sync_playwright')].split("css=")[0],ns)
out=sys.argv[1]; K=['house','map','lock','camera','gear','folder']; E=['🏠','🗺️','🔐','📷','⚙️','📁']; L=['House','MapTable','Cog','Camera','Gear','Folder']
uri=lambda f,m:'data:'+m+';base64,'+base64.b64encode(open(f,'rb').read()).decode()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':144,'height':144})
    def shot(inner,name):
        g.set_content(f'<body style="margin:0;width:144px;height:144px;display:flex;align-items:center;justify-content:center;overflow:hidden">{inner}</body>');g.screenshot(path=f'{out}/{name}.png',omit_background=True)
    for i,k in enumerate(K):
        for s,x,m in(('ms3d','png','image/png'),('msflat','svg','image/svg+xml'),('tw','svg','image/svg+xml'),('om','svg','image/svg+xml')): shot(f'<img width=144 height=144 src="{uri(f"/tmp/em/{s}-{k}.{x}",m)}">',f'{s}-{k}')
        shot(f'<span style="font:120px/1 Noto Color Emoji">{E[i]}</span>',f'google-{k}')
        cl=ns['C'][L[i]]
        for pre in('ph','md'): shot(re.sub(r'<svg ',f'<svg style="width:144px;height:144px;color:{cl};fill:{cl}" ',re.sub(r' (width|height)="24"','',open(f'/tmp/duo/{pre}-{k}.svg').read()),count=1),f'{pre}-{k}')
        soft=ns['ic'](L[i],cl,136).replace('width=48 height=48','width=104 height=104').replace('900 17px','900 36px').replace(f'fill="none" stroke="{cl}"',f'fill="{cl}" fill-opacity=".28" stroke="{cl}"'); shot(soft,f'soft-{k}')
        c=ns['ic'](L[i],ns['C'][L[i]],136).replace('width=48 height=48','width=104 height=104').replace('900 17px','900 36px'); shot(c,f'line-{k}')
    b.close()
