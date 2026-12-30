import base64,http.server,threading,functools
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/tmp/r3'); H.log_message=lambda *a:None
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),http.server.SimpleHTTPRequestHandler); threading.Thread(target=sv.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
J={'c-'+v:"center({word:1,v:'%s'})"%v for v in('hub','steps','beams','light')}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); g=b.new_page(); g.on('console',lambda m:print(m.text[:200]) if m.type=='error' else None); g.on('pageerror',lambda e:print('ERR',e))
    g.goto('http://127.0.0.1:8123/r.html'); g.wait_for_function('window.ready==1',timeout=60000)
    for k,v in J.items(): open(k+'.png','wb').write(base64.b64decode(g.evaluate('window.'+v).split(',')[1]))
    b.close()
