# Six more of our own sets, all in the steel family. Darren, Dec 30, 2026: "Do you have any more inspirations?"
import math,random
from game import G,lum
n=0
FREE=('gunmetal','brass','blued','amber')
BASE={'gunmetal':'#46545f','brass':'#b28a45','blued':'#4a6fb0','amber':'#a3aeb5','blackround':'#aab6be','hexplate':'#a9b3b9'}
AMB='#ffab2e'
def hexa(r,cx=27,cy=27): return [(cx+r*math.cos(math.radians(a)),cy+r*math.sin(math.radians(a))) for a in range(-90,270,60)]
P=lambda pts:' '.join(f'{x:.2f},{y:.2f}' for x,y in pts)
circ=lambda x,y,r:f'M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0Z'
def pic(k,style,size):
    global n; n+=1; i=f'z{n}'; b=BASE[style]
    lg=lambda id,stops,x2=.35:f'<linearGradient id="{i}{id}" x1="0" y1="0" x2="{x2}" y2="1">'+''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o,c in stops)+'</linearGradient>'
    defs=f'<filter id="{i}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation=".8" result="b"/><feSpecularLighting in="b" surfaceScale="2.500" specularConstant=".75" specularExponent="14" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feComposite in="SourceGraphic" in2="s" operator="arithmetic" k1="0" k2="1" k3="{.22 if style=="gunmetal" else .55}" k4="0"/></filter><filter id="{i}g" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="1.700" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="{i}c" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy=".9" stdDeviation=".2" flood-color="#fff" flood-opacity=".8"/></filter>'
    if style=='blued':
        defs+=lg('l',[(0,'#d5dfef'),(.5,'#8fb0e4'),(1,'#5a78c4')])+lg('m',[(0,'#6fa0e0'),(.45,'#3f5fae'),(.75,'#5d4a9c'),(1,'#8a6a3e')])+lg('d',[(0,'#40599a'),(1,'#2c2656')])
    elif style=='brass':
        defs+=lg('l',[(0,'#ecd6a0'),(1,'#bf9650')])+lg('m',[(0,'#c9a35c'),(.5,'#98713a'),(1,'#6d4c22')])+lg('d',[(0,'#83602f'),(1,'#4a3115')])
    else:
        k1=1.5 if style=='gunmetal' else 1.35
        defs+=lg('l',[(0,lum(b,k1)),(1,lum(b,1.05))])+lg('m',[(0,lum(b,1.15)),(1,lum(b,.68))])+lg('d',[(0,lum(b,.78)),(1,lum(b,.45))])
    layers=list(G[k]); body=''; lit=''
    if style=='amber':
        if k=='Gear': layers.append(('k',circ(24,24,10)+' '+circ(24,24,8)))
        if k=='Folder': layers.append(('k','M18 29h12v4H18z'))
        if k=='Chat': layers=[('m',layers[0][1])]
    for t,d in layers:
        if style=='hexplate': body+=f'<path fill-rule="evenodd" d="{d}" fill="{dict(l="#3d474e",m="#2a3238",d="#171c20",k="#c3cbd0")[t]}"/>'; continue
        if t=='k':
            if style=='amber': lit+=f'<path fill-rule="evenodd" d="{d}" fill="{AMB}" filter="url(#{i}g)"/>'
            else: body+=f'<path d="{d}" fill="#090c0e"/>'
        else: body+=f'<path fill-rule="evenodd" d="{d}" fill="url(#{i}{t})" filter="url(#{i}f)"'+(' stroke="#a9bac6" stroke-width=".9"' if style=='gunmetal' else '')+'/>'
    if style=='amber' and k=='Chat': lit=f'<path d="M19 9h2v30h-2z" fill="{AMB}" filter="url(#{i}g)"/>'
    body+=lit
    word={'gunmetal':'#c4d0d8','brass':'#dcbd7c','blued':'#a9c4f0','amber':AMB,'hexplate':'#1f262b'}.get(style,'#eef2f4')
    if style in FREE:
        if k=='Vault': body=f'<g transform="translate(5.500 -1) scale(.77)">{body}</g><text x="24" y="47" text-anchor="middle" font-family="DejaVu Sans" font-weight="900" font-size="11.500" fill="{word}">VAULT</text>'
        return f'<svg width="{size}" height="{size}" viewBox="-1 -1 50 50"><defs>{defs}</defs>{body}</svg>'
    if style=='blackround':
        defs+=lg('e',[(0,'#f2f5f6'),(.5,'#87929a'),(1,'#4e585f')],.4)+f'<radialGradient id="{i}t" cx=".45" cy=".25" r=".9"><stop offset="0" stop-color="#2b3237"/><stop offset="1" stop-color="#07090a"/></radialGradient>'
        tile=f'<circle cx="27" cy="27" r="26" fill="url(#{i}e)"/><circle cx="27" cy="27" r="22.700" fill="url(#{i}t)" stroke="#000" stroke-width=".8"/>'; q=.61
    else:
        r=random.Random(3); defs+=lg('t',[(0,'#dde3e6'),(.5,'#a7b1b7'),(1,'#7b868d')],.25)+f'<clipPath id="{i}p"><polygon points="{P(hexa(26))}"/></clipPath>'+lg('o',[(0,'#fafcfc'),(1,'#5a646b')])
        ln=''.join(f'<path d="M0 {r.uniform(1,53):.1f}h54" stroke="{"#fff" if r.random()<.5 else "#000"}" stroke-width=".35" opacity="{r.uniform(.05,.15):.2f}"/>' for _ in range(60))
        tile=f'<polygon points="{P(hexa(26))}" fill="url(#{i}t)" stroke="#4a545b" stroke-linejoin="round"/><g clip-path="url(#{i}p)">{ln}</g><polygon points="{P(hexa(24.600))}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".7"/>'+''.join(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="1.900" fill="url(#{i}o)" stroke="#3b444a" stroke-width=".5"/>' for x,y in hexa(21.600)); q=.58
    if k=='Vault':
        q*=.84; g=f'<g transform="translate({27-24*q:.2f} {8 if style=="blackround" else 8.500}) scale({q:.3f})">{body}</g><text x="27" y="{42 if style=="blackround" else 41}" text-anchor="middle" font-family="DejaVu Sans" font-weight="900" font-size="{8.800 if style=="blackround" else 8.400}" fill="{word}">VAULT</text>'
    else: g=f'<g transform="translate({27-24*q:.2f} {27-24*q:.2f}) scale({q:.3f})">{body}</g>'
    if style=='hexplate': g=f'<g filter="url(#{i}c)">{g}</g>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 54 54"><defs>{defs}</defs>{tile}{g}</svg>'
ROWS=[('K','Gunmetal','gunmetal'),('L','Old brass','brass'),('M','Blued steel','blued'),('N','Steel, amber light','amber'),('O','Black, round steel rim','blackround'),('P','Steel plate with bolts','hexplate')]
N={'House':'house','Table':'map','Vault':'lock','Camera':'camera','Gear':'gear','Folder':'folder','Chat':'wave'}
Y=[('E','Canary','#ffef00'),('F','Soft butter','#ffe98a'),('G','Sunflower','#ffd84d'),('H','Lime yellow','#e8f531'),('I','Pale cream yellow','#fff7bd'),('J','Deep daffodil','#f2dc00')]
if __name__=='__main__':
    from playwright.sync_api import sync_playwright
    css='<style>*{box-sizing:border-box}body{margin:0;background:#050a07;color:#2ee66b;font:16px "DejaVu Sans Mono",monospace;padding:28px 18px}h1{color:#fff;font-size:32px;margin:0 0 18px}.set{border:3px solid #5b6a62;border-radius:22px;background:#0b120e;padding:14px;margin-bottom:26px}.t{display:flex;align-items:center;gap:16px;margin-bottom:12px;font-size:23px}.t b{background:#fff;color:#000;font-size:44px;line-height:1;padding:8px 16px;border-radius:12px}.w{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;text-align:center}.k{height:122px;border:2px solid #2ee66b;border-radius:24px;display:flex;align-items:center;justify-content:center;margin-bottom:4px;background:#050a07}.s{display:flex;gap:10px;margin-top:10px}.s div{width:62px;height:62px;border:2px solid #2ee66b;border-radius:16px;display:flex;align-items:center;justify-content:center;background:#050a07}.m{height:30px;border:2px solid;border-radius:5px;margin:10px 0 14px}.m div{height:100%;width:50%}.two{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:15px;font-weight:700;line-height:1.35}.two div{padding:10px;border:2px solid;border-radius:10px}</style>'
    h=css+'<h1>More steel symbols</h1>'+''.join(f'<div class=set><div class=t><b>{L}</b>{t}</div><div class=w>'+''.join(f'<div><div class=k>{pic(k,st,100)}</div>{k}</div>' for k in G)+'<div style="align-self:center;font-size:14px">button size<br>below</div></div><div class=s>'+''.join(f'<div>{pic(k,st,46)}</div>' for k in G)+'</div></div>' for L,t,st in ROWS)
    w='❗ FRESH CHAT: this chat is getting long'
    y=css+'<h1>More yellows</h1>'+''.join(f'<div class=set style="color:{c}"><div class=t><b>{L}</b>{t}</div>❗ PICK: the new symbols, on the Workbench<div class=m style="border-color:{c}"><div style="background:{c}"></div></div><div class=two><div style="background:{c};color:#000;border-color:{c}">{w}</div><div style="border-color:{c};background:#0a0d0b">{w}</div></div></div>' for L,t,c in Y)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':750,'height':300})
        for f,x in(('Steel symbols',h),('More yellows',y)): g.set_content(x);g.screenshot(path=f+'.jpg',type='jpeg',quality=90,full_page=True)
        g.set_viewport_size({'width':144,'height':144})
        for _,_,st in ROWS:
            for k,m in N.items(): g.set_content(f'<body style="margin:0;overflow:hidden">{pic(k,st,144)}</body>');g.screenshot(path=f'sets/{st}-{m}.png',omit_background=True)
        b.close()
