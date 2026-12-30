import math,re
from playwright.sync_api import sync_playwright
from PIL import Image
import io
I={'House':'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
'Map':'<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
'Safe':'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="7.5" cy="7.5" r=".5"/><path d="m7.9 7.9 2.7 2.7"/><circle cx="16.5" cy="7.5" r=".5"/><path d="m13.4 10.6 2.7-2.7"/><circle cx="7.5" cy="16.5" r=".5"/><path d="m7.9 16.1 2.7-2.7"/><circle cx="16.5" cy="16.5" r=".5"/><path d="m13.4 13.4 2.7 2.7"/><circle cx="12" cy="12" r="2"/>',
'Camera':'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
'Gear':'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
'Folder':'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
'Chat':'<path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3"/>'}
n=10;P=[]
for i in range(n):
    c=-math.pi/2+i*2*math.pi/n
    for d,r in((-.21,8),(-.13,10),(.13,10),(.21,8)): P.append(f'{12+r*math.cos(c+d):.2f} {12+r*math.sin(c+d):.2f}')
I['Cog']='<path d="M'+'L'.join(P)+'Z"/><circle cx="12" cy="12" r="4"/>'
I['MapTable']='<path d="M6 5h12l4 8H2z"/><path d="M4 13v7M20 13v7"/><path d="M8.5 10.5 11 8l2.500 1.800L16 7.500"/>'
G='#2ee66b'
C={'House':'#ffffff','Map':'#5ed07a','MapTable':'#e0a060','Safe':'#b9c6cf','Cog':'#b9c6cf','Camera':'#c79bff','Gear':'#ff9d4d','Folder':'#ffd60a','Chat':'#4da3ff'}
A=['House','Map','Safe','Camera','Gear','Folder','Chat'];B=['House','MapTable','Cog','Camera','Gear','Folder','Chat']
N=['House','Table','Vault','Camera','Gear','Folder','Chat']
def ic(k,c,s):
    if k=='Cog': return f'<div style="text-align:center;line-height:1;color:{c};font:900 17px DejaVu Sans"><svg width=48 height=48 viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="2.2" stroke-linejoin="round">{I[k]}</svg><br>VAULT</div>'
    return f'<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{I[k]}</svg>'
def row(L,t,keys,col): return f'<h2><b>{L}</b> {t}</h2><div class=w>'+''.join(f'<div><div class=k>{ic(k,col(k),52)}</div>{nm}</div>' for k,nm in zip(keys,N))+'</div>'
css='<style>body{margin:0;background:#050a07;color:#2ee66b;font:19px "DejaVu Sans Mono",monospace;padding:28px 22px}h1{color:#fff;font-size:33px;margin:0 0 14px}h2{font-weight:400;font-size:22px;margin:30px 0 12px}h2 b{color:#fff;font-size:30px}.w{display:flex;justify-content:space-between;text-align:center;font-size:17px}.k{width:88px;height:88px;border:2px solid #2ee66b;border-radius:22px;display:flex;align-items:center;justify-content:center;margin-bottom:8px}.y{border:1px solid #234;border-radius:14px;padding:16px;margin-bottom:16px;font-family:"DejaVu Sans Mono"}.m{height:34px;border:2px solid;border-radius:5px;margin-top:12px}.m div{height:100%;width:50%}.f{font-weight:700;font-size:23px;border-radius:12px;padding:20px 18px;margin:10px 0 26px;line-height:1.35}</style>'
Y=[('A','Taxi yellow','#ffcc00'),('B','Bright yellow','#ffe600'),('C','Lemon','#fff36b'),('D','Gold','#ffbf1f'),('','What you have now','#e3cf72')]
def flash(on):
    y='#ffcc00';t='❗ FRESH CHAT: this chat is getting long. Say "make a waypoint", then start a new chat'
    return css+f'<h1>Flashing FRESH CHAT line</h1><h2><b>A</b> The words flash</h2><div class=f style="color:{y if on else "#4d3d00"}">{t}</div><h2><b>B</b> The whole box flashes</h2><div class=f style="background:{y if on else "transparent"};color:{"#000" if on else y};border:3px solid {y}">{t}</div>'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':750,'height':300})
    def snap(h,f=None):
        g.set_content(h); return g.screenshot(type='jpeg',quality=90,full_page=True,**({'path':f} if f else {}))
    import base64
    u=lambda f,m:'data:'+m+';base64,'+base64.b64encode(open(f,'rb').read()).decode()
    K=['house','map','lock','camera','gear','folder'];E=['🏠','🗺️','🔐','📷','⚙️','📁'];wave=f'<img src="{u("wave.png","image/png")}" width=66>'
    def er(L,t,cells): return f'<h2><b>{L}</b> {t}</h2><div class=w>'+''.join(f'<div><div class=k>{c}</div>{nm}</div>' for c,nm in zip(cells+[wave],N))+'</div>'
    im=lambda s,x,m:[f'<img src="{u(f"/tmp/em/{s}-{k}.{x}",m)}" width=64 height=64>' for k in K]
    v='image/svg+xml'
    col=[C['House'],C['MapTable'],C['Cog'],C['Camera'],C['Gear'],C['Folder']]
    def duo(L,t,pre):
        cs=[re.sub(r'<svg ',f'<svg style="width:60px;height:60px;color:{c};fill:{c}" ',re.sub(r' (width|height)="24"','',open(f'/tmp/duo/{pre}-{k}.svg').read()),count=1) for k,c in zip(K,col)]
        h=er(L,t,cs)
        return h.replace(wave,re.sub(r'<svg ',f'<svg style="width:60px;height:60px;color:{C["Chat"]};fill:{C["Chat"]}" ',open('/tmp/duo/ph-wave.svg').read(),count=1)) if pre=='ph' else h
    def soft():
        r=row('I','F with a soft fill, ours',B,C.get)
        for c in C.values(): r=r.replace(f'fill="none" stroke="{c}"',f'fill="{c}" fill-opacity=".28" stroke="{c}"')
        return r
    snap(css+'<h1>Every button, one artist each</h1>'+er('A','Microsoft, 3D',im('ms3d','png','image/png'))+er('B','Microsoft, flat',im('msflat','svg',v))+er('C','Google',[f'<span style="font:54px Noto Color Emoji">{e}</span>' for e in E])+er('D','Twemoji, from Twitter',im('tw','svg',v))+er('E','OpenMoji',im('om','svg',v))+row('F','The line set, in color',B,C.get)+duo('G','Phosphor, line with a soft fill','ph')+duo('H','Google, two-tone','md')+soft(),'Emoji sets.jpg')
    snap(css+'<h1>One matching set</h1>'+row('A','Straight from the set, green',A,lambda k:G)+row('B','Same style, your cog and a map table',B,lambda k:G)+row('C','Same as B, each its own color',B,C.get),'Matching set.jpg')
    snap(css+'<h1>Better yellows</h1>'+''.join(f'<div class=y style="color:{c}"><b style="color:#fff">{l}</b> {t}<br>❗ PICK: the new symbols, on the Workbench<div class=m style="border-color:{c}"><div style="background:{c}"></div></div></div>' for l,t,c in Y),'Yellows.jpg')
    fr=[Image.open(io.BytesIO(snap(flash(o)))).convert('RGB') for o in(1,0)]
    q=[f.quantize(64) for f in fr]; q[0].save('Fresh chat flash.gif',save_all=True,append_images=q[1:],duration=[600,400],loop=0)
    s=Image.new('RGB',(2250,2000)); x=0
    for im in(Image.open('Emoji sets.jpg'),Image.open('Yellows.jpg'),fr[0]): s.paste(im,(x,0));x+=750
    s.paste(fr[1],(1500,500)); s.save('all.png'); b.close()
