from playwright.sync_api import sync_playwright
# Plain house signs, drawn by us. Not Apple's own artwork.
D={'outline':'<path d="M14 50 50 18l36 32M24 43v41h18V60h16v24h18V43" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>',
'solid':'<path d="M50 14 10 49q-2 4 3 4h9v29q0 5 5 5h15V62h16v25h15q5 0 5-5V53h9q5 0 3-4z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>',
'simple':'<path d="M18 46 50 18l32 28v33q0 5-5 5H23q-5 0-5-5z" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
'green':'<path d="M50 14 10 49q-2 4 3 4h9v29q0 5 5 5h15V62h16v25h15q5 0 5-5V53h9q5 0 3-4z" fill="#2ee66b" stroke="#2ee66b" stroke-width="3" stroke-linejoin="round"/>'}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':640,'height':640})
    for k,v in D.items():
        g.set_content(f'<body style="margin:0;background:transparent"><svg width=640 height=640 viewBox="0 0 100 100">{v}</svg>');g.screenshot(path=f'house-plain-{k}.png',omit_background=True)
    b.close()
