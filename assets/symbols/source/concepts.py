# More of our own symbols, like C (shaded steel) and D (iPhone app style). Darren, Dec 30, 2026: "more grown up", not cartoonish.
import random,sys
from game import G,lum
DEEP={'House':'#2f5d7c','Table':'#7a5533','Vault':'#4b555d','Camera':'#5b4a7d','Gear':'#9a5a24','Folder':'#93741f','Chat':'#2b6a58'}
LIT={'House':'#7cc7f2','Table':'#e8ad6b','Vault':'#c4d2dc','Camera':'#b9a0f0','Gear':'#f5a04a','Folder':'#f0cd55','Chat':'#5aa9ff'}
n=0
def pic(k,style,size):
    global n; n+=1; i=f'c{n}'; D=DEEP[k]; L=LIT[k]
    lg=lambda id,a,b,x2=0,mid='':f'<linearGradient id="{i}{id}" x1="0" y1="0" x2="{x2}" y2="1"><stop offset="0" stop-color="{a}"/>{mid}<stop offset="1" stop-color="{b}"/></linearGradient>'
    bevel=f'<filter id="{i}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation=".8" result="b"/><feSpecularLighting in="b" surfaceScale="2.500" specularConstant=".75" specularExponent="14" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feComposite in="SourceGraphic" in2="s" operator="arithmetic" k1="0" k2="1" k3=".55" k4="0"/></filter>'
    drop=f'<filter id="{i}s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.300" stdDeviation="1.100" flood-color="#000" flood-opacity=".55"/></filter>'
    glow=f'<filter id="{i}g" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.200" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
    cutf=f'<filter id="{i}c" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1" stdDeviation=".25" flood-color="#fff" flood-opacity=".75"/></filter>'
    defs=bevel+drop+glow+cutf; tile=over=''; box='x="1" y="1" width="52" height="52" rx="12"'
    # the ground
    if style in('deep','steeltile'):
        a,b=(lum(D,1.28),lum(D,.68)) if style=='deep' else (lum(D,.95),lum(D,.42))
        defs+=lg('t',a,b)+lg('e','#ffffff','#000000'); tile=f'<rect {box} fill="url(#{i}t)"/>'; over=f'<rect x="1.500" y="1.500" width="51" height="51" rx="11.500" fill="none" stroke="url(#{i}e)" stroke-opacity=".32"/>'
    if style=='glass':
        defs+=lg('t','#2a343c','#070a0c')+lg('h','#ffffff','#ffffff')+f'<radialGradient id="{i}r" cx=".5" cy="1" r=".75"><stop offset="0" stop-color="{L}" stop-opacity=".42"/><stop offset="1" stop-color="{L}" stop-opacity="0"/></radialGradient>'
        tile=f'<rect {box} fill="url(#{i}t)"/><rect {box} fill="url(#{i}r)"/>'; over=f'<path d="M1 13A12 12 0 0 1 13 1H41A12 12 0 0 1 53 13V20Q27 27 1 20Z" fill="#fff" opacity=".10"/><rect x="1.600" y="1.600" width="50.800" height="50.800" rx="11.400" fill="none" stroke="{L}" stroke-opacity=".55" stroke-width="1.100"/>'
    if style=='metal':
        r=random.Random(7); tint=lum(D,1.0); defs+=lg('t','#e3e8eb','#8b959c',.25,'<stop offset=".45" stop-color="#b4bdc3"/>')+f'<clipPath id="{i}p"><rect {box}/></clipPath>'
        ln=''.join(f'<path d="M0 {r.uniform(1,53):.1f}h54" stroke="{"#fff" if r.random()<.5 else "#000"}" stroke-width=".35" opacity="{r.uniform(.05,.17):.2f}"/>' for _ in range(60))
        tile=f'<rect {box} fill="url(#{i}t)"/><g clip-path="url(#{i}p)">{ln}</g>'; over='<rect x="1.600" y="1.600" width="50.800" height="50.800" rx="11.400" fill="none" stroke="#fff" stroke-opacity=".7"/><rect x="1" y="1" width="52" height="52" rx="12" fill="none" stroke="#4d565c" stroke-width=".8"/>'
    if style=='black':
        defs+=lg('t','#22272b','#0c0e10')+lg('e','#cfd7dc','#59636a'); tile=f'<rect {box} fill="url(#{i}t)"/>'; over=f'<rect x="2" y="2" width="50" height="50" rx="11" fill="none" stroke="url(#{i}e)" stroke-width="2"/>'
    if style=='round':
        defs+=lg('e','#eef2f4','#59636a',.4)+f'<radialGradient id="{i}t" cx=".42" cy=".3" r=".85"><stop offset="0" stop-color="{lum(D,1.35)}"/><stop offset="1" stop-color="{lum(D,.5)}"/></radialGradient>'
        tile=f'<circle cx="27" cy="27" r="26" fill="url(#{i}e)"/><circle cx="27" cy="27" r="22.800" fill="#0b0e10"/><circle cx="27" cy="27" r="21.900" fill="url(#{i}t)"/>'
    # the symbol
    steel=style in('black','steeltile'); base='#aab6be'
    if steel: defs+=lg('l',lum(base,1.4),lum(base,1.1),.35)+lg('m',lum(base,1.2),lum(base,.78),.35)+lg('d',lum(base,.88),lum(base,.55),.35)
    body=''
    # one color reads as one shape, so the layers are told apart by strength
    for t,d in G[k]:
        if steel: body+=f'<path d="{d}" fill="{D if style=="steeltile" else "#0b0d0f"}"/>' if t=='k' else f'<path fill-rule="evenodd" d="{d}" fill="url(#{i}{t})" filter="url(#{i}f)"/>'
        elif style=='metal': body+=f'<path d="{d}" fill="#cdd4d8"/>' if t=='k' else f'<path fill-rule="evenodd" d="{d}" fill="{dict(l=lum(D,.72),m=lum(D,.95),d=lum(D,.5))[t]}"/>'
        elif style=='glass': body+=f'<path d="{d}" fill="#0b0f12"/>' if t=='k' else f'<path fill-rule="evenodd" d="{d}" fill="{dict(l=lum(L,1.18),m=L,d=lum(L,.68))[t]}"/>'
        else: body+=f'<path d="{d}" fill="{lum(D,.8)}"/>' if t=='k' else f'<path fill-rule="evenodd" d="{d}" fill="{dict(l="#ffffff",m="#e4e9ec",d="#aeb9c0")[t]}"/>'
    fx=dict(glass='g',metal='c').get(style,'s'); q=.66 if style!='round' else .56
    word={'glass':L,'metal':lum(D,.6)}.get(style,'#f2f5f7')
    if k=='Vault':
        q*=.86; y=(4.800 if style!='round' else 8.500); ty,fs=(45.500,9.800) if style!='round' else (41.200,8.300)
        g=f'<g transform="translate({27-24*q:.2f} {y})"><g transform="scale({q:.3f})">{body}</g></g><text x="27" y="{ty}" text-anchor="middle" font-family="DejaVu Sans" font-weight="900" font-size="{fs}" fill="{word}">VAULT</text>'
    else: g=f'<g transform="translate({27-24*q:.2f} {27-24*q:.2f}) scale({q:.3f})">{body}</g>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 54 54"><defs>{defs}</defs>{tile}<g filter="url(#{i}{fx})">{g}</g>{over}</svg>'
ROWS=[('E','Deep colors','deep'),('F','Dark glass, lit up','glass'),('G','Brushed metal, cut in','metal'),('H','Black with steel','black'),('I','Steel on deep color','steeltile'),('J','Round, metal rim','round')]
N={'House':'house','Table':'map','Vault':'lock','Camera':'camera','Gear':'gear','Folder':'folder','Chat':'wave'}
if __name__=='__main__':
    from playwright.sync_api import sync_playwright
    css='<style>body{margin:0;background:#050a07;color:#2ee66b;font:17px "DejaVu Sans Mono",monospace;padding:28px 22px}h1{color:#fff;font-size:32px;margin:0}h2{font-weight:400;font-size:22px;margin:28px 0 12px}h2 b{color:#fff;font-size:30px}.w{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;text-align:center}.k{height:132px;border:2px solid #2ee66b;border-radius:24px;display:flex;align-items:center;justify-content:center;margin-bottom:6px}.s{display:flex;gap:10px;margin-top:12px}.s div{width:62px;height:62px;border:2px solid #2ee66b;border-radius:16px;display:flex;align-items:center;justify-content:center}</style>'
    h=css+'<h1>More symbols, like C and D</h1>'
    for L,t,st in ROWS:
        h+=f'<h2><b>{L}</b> {t}</h2><div class=w>'+''.join(f'<div><div class=k>{pic(k,st,104)}</div>{k}</div>' for k in G)+'<div style="align-self:center;font-size:15px">button size<br>below</div></div><div class=s>'+''.join(f'<div>{pic(k,st,46)}</div>' for k in G)+'</div>'
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':750,'height':300});g.set_content(h);g.screenshot(path='More symbols.jpg',type='jpeg',quality=90,full_page=True)
        g.set_viewport_size({'width':144,'height':144})
        for _,_,st in ROWS:
            for k,m in N.items(): g.set_content(f'<body style="margin:0;overflow:hidden">{pic(k,st,144)}</body>');g.screenshot(path=f'sets/{st}-{m}.png',omit_background=True)
        b.close()
