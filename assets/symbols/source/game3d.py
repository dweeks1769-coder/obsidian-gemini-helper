# Our own solid symbols with shading, like a game menu. Not lines, not cartoons (Darren, Dec 30, 2026).
import math,colorsys
from playwright.sync_api import sync_playwright
def cog(n,ro,ri,cx=24,cy=24,w=.30):
    P=[]
    for i in range(n):
        c=-math.pi/2+i*2*math.pi/n; s=2*math.pi/n
        for d,r in((-s*w*1.25,ri),(-s*w*.8,ro),(s*w*.8,ro),(s*w*1.25,ri)): P.append(f'{cx+r*math.cos(c+d):.2f} {cy+r*math.sin(c+d):.2f}')
    return 'M'+'L'.join(P)+'Z'
circ=lambda x,y,r:f'M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0Z'
rr=lambda x,y,w,h,r:f'M{x+r} {y}h{w-2*r}a{r} {r} 0 0 1 {r} {r}v{h-2*r}a{r} {r} 0 0 1 {-r} {r}h{-(w-2*r)}a{r} {r} 0 0 1 {-r} {-r}v{-(h-2*r)}a{r} {r} 0 0 1 {r} {-r}Z'
# l light, m middle, d dark, k cut-out
G={'House':[('d','M33 8h6v12h-6z'),('m','M10 24 24 12v31H10z'),('d','M24 12 38 24v19H24z'),('l','M24 4 46 23l-3.500 4L24 10.500 4.500 27 1 23z'),('k','M19.500 43V30h9v13z')],
'Table':[('d','M5 30h7v14H5zM36 30h7v14h-7z'),('l','M10 13h28l8 13H2z'),('m','M2 26h44v7H2z'),('k','M12.500 23.500l6-6 7 4.500 7-6 3 5.500-1.600 1.200-2-3.500-6.400 5.500-6.800-4.300-4.700 4.600z')],
'Vault':[('m',cog(10,22,17.500)),('d',circ(24,24,14)),('l',circ(24,24,11.500)),('k',circ(24,24,4.500))],
'Camera':[('m','M5 13h8l4-6h14l4 6h8a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3z'),('l','M2 19h44v3H2z'),('d',circ(24,27,11.500)),('k',circ(24,27,8)),('l',circ(21,24,2.300))],
'Gear':[('m',cog(8,22,16)+' '+circ(24,24,7)),('l',circ(24,24,12.500)+' '+circ(24,24,8))],
'Folder':[('d','M4 8h14l4 5h20a2 2 0 0 1 2 2v8H2V10a2 2 0 0 1 2-2z'),('l','M8 16h32v10H8z'),('m','M2 21h44l-3 20a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z')],
'Chat':[('m',' '.join(rr(x,24-h/2,5,h,2.500) for x,h in((1.500,10),(9.500,24),(17.500,42),(25.500,28),(33.500,20),(41.500,10))))]}
COL={'House':'#a9b4bb','Table':'#a8713d','Vault':'#7f8e98','Camera':'#7a6fa3','Gear':'#c07a34','Folder':'#bf962c','Chat':'#2f84dc'}
TILE={'House':('#5ac8fa','#0a84ff'),'Table':('#c9965d','#8a5a2b'),'Vault':('#a0a7ad','#5b6268'),'Camera':('#bf8cff','#7d3ce0'),'Gear':('#ffb340','#f07800'),'Folder':('#ffe04a','#f0b400'),'Chat':('#5ee07a','#1fa845')}
def lum(c,f):
    r,g,b=[int(c[i:i+2],16)/255 for i in(1,3,5)]; h,l,s=colorsys.rgb_to_hls(r,g,b); r,g,b=colorsys.hls_to_rgb(h,max(0,min(1,l*f)),s); return '#%02x%02x%02x'%(round(r*255),round(g*255),round(b*255))
n=0
def pic(k,style,size):
    global n; n+=1; i=f'q{n}'; base={'steel':'#94a1aa','color':COL[k],'dark':'#2b343a'}.get(style,'#ffffff')
    if style=='steel' and k=='Chat': base='#2f84dc'
    def grad(id,a,b): return f'<linearGradient id="{i}{id}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
    defs=grad('l',lum(base,1.55),lum(base,1.1))+grad('m',lum(base,1.15),lum(base,.7))+grad('d',lum(base,.75),lum(base,.42))
    defs+=f'<filter id="{i}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation=".8" result="b"/><feSpecularLighting in="b" surfaceScale="2.500" specularConstant=".75" specularExponent="14" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s"/><feComposite in="SourceGraphic" in2="s" operator="arithmetic" k1="0" k2="1" k3=".55" k4="0"/></filter>'
    acc=lum(COL[k],1.45); body=''
    for t,d in G[k]:
        if style=='ios':
            if t=='k': continue
            body+=f'<path fill-rule="evenodd" d="{d}" fill="#fff" opacity="{dict(l=1,m=.93,d=.72)[t]}"/>'
        elif t=='k': body+=f'<path d="{d}" fill="{acc if style=="dark" else "#0b1012"}"/>'
        else: body+=f'<path fill-rule="evenodd" d="{d}" fill="url(#{i}{t})" filter="url(#{i}f)"'+(f' stroke="{acc}" stroke-width="1.300"' if style=='dark' else '')+'/>'
    if style=='ios':
        cut=''.join(f'<path d="{d}" fill="{TILE[k][1]}"/>' for t,d in G[k] if t=='k')
        a,b=TILE[k]; sc='translate(12 12) scale(.62)' if k!='Vault' else 'translate(13.500 7) scale(.55)'
        w='<text x="27" y="44.500" text-anchor="middle" font-family="DejaVu Sans" font-weight="900" font-size="8.500" fill="#fff">VAULT</text>' if k=='Vault' else ''
        return f'<svg width={size} height={size} viewBox="0 0 54 54"><defs><linearGradient id="{i}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient></defs><rect width="54" height="54" rx="12.500" fill="url(#{i}t)"/><g transform="{sc}">{body}{cut}</g>{w}</svg>'
    if k=='Vault':
        tc=acc if style=='dark' else lum(base,1.5)
        body=f'<g transform="translate(5.500 -1) scale(.77)">{body}</g><text x="24" y="47" text-anchor="middle" font-family="DejaVu Sans" font-weight="900" font-size="11.500" fill="{tc}">VAULT</text>'
    return f'<svg width={size} height={size} viewBox="0 0 48 48"><defs>{defs}</defs>{body}</svg>'
import base64
ROWS=[('A','Real 3D, in color','mix'),('B','Real 3D, steel','gun'),('C','Shaded steel','steel'),('D','iPhone app style','ios')]
def im(k,st,s):
    if st in('mix','gun'): return f'<img width={int(s*1.18)} height={int(s*1.18)} src="data:image/png;base64,{base64.b64encode(open(f"real-{st}-{k}.png","rb").read()).decode()}">'
    return pic(k,st,s)
if __name__=='__main__':
    css='<style>body{margin:0;background:#050a07;color:#2ee66b;font:17px "DejaVu Sans Mono",monospace;padding:28px 22px}h1{color:#fff;font-size:32px;margin:0}h2{font-weight:400;font-size:22px;margin:28px 0 12px}h2 b{color:#fff;font-size:30px}.w{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;text-align:center}.k{height:132px;border:2px solid #2ee66b;border-radius:24px;display:flex;align-items:center;justify-content:center;margin-bottom:6px}.s{display:flex;gap:10px;margin-top:12px}.s div{width:62px;height:62px;border:2px solid #2ee66b;border-radius:16px;display:flex;align-items:center;justify-content:center}</style>'
    h=css+'<h1>Solid symbols, our own</h1>'
    for L,t,st in ROWS:
        h+=f'<h2><b>{L}</b> {t}</h2><div class=w>'+''.join(f'<div><div class=k>{im(k,st,100)}</div>{k}</div>' for k in G)+'<div style="align-self:center;font-size:15px">button size<br>below</div></div><div class=s>'+''.join(f'<div>{im(k,st,46)}</div>' for k in G)+'</div>'
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':750,'height':300});g.set_content(h);g.screenshot(path='Solid symbols.jpg',type='jpeg',quality=90,full_page=True);b.close()
