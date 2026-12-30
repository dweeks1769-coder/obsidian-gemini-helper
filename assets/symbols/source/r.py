import base64,http.server,threading,functools
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/tmp/r3'); H.log_message=lambda *a:None
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),http.server.SimpleHTTPRequestHandler); threading.Thread(target=sv.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
J={'vault-a':"vault(1,'#8b959b','#7a3f1c','#59646a')",'vault-b':"vault(1,'#c98d45','#5a2c10','#8a5626')",'vault-c':"vault(1,'#7f915a','#6b3a18','#55653b')",'vault-d':"vault(0,'#8b959b','#7a3f1c','#59646a')",'bench':"bench()",'wave-a':"wave('#8fdcff','#1f4fd0')",'wave-b':"wave('#38e6ff','#7a5cff')"}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); g=b.new_page(); g.on('console',lambda m:print(m.text[:200]) if m.type=='error' else None); g.on('pageerror',lambda e:print('ERR',e))
    g.goto('http://127.0.0.1:8123/r.html'); g.wait_for_function('window.ready==1',timeout=60000)
    for k,v in J.items(): open(k+'.png','wb').write(base64.b64decode(g.evaluate('window.'+v).split(',')[1]))
    b.close()
