"""Generate the static TestHash site. No network or secrets required."""
import re,shutil
from pathlib import Path
from desktop import names,icons,icon,base,desk,shell,library
def read(p):return Path(p).read_text(encoding='utf-8-sig')
for f in ['three.core.min.js','three.module.min.js']:
    shutil.copyfile('node_modules/three/build/'+f,'docs/ui/three/'+f)
shutil.copyfile('node_modules/three/LICENSE','docs/ui/three/LICENSE')
shutil.copyfile('node_modules/@solana/web3.js/lib/index.iife.min.js','docs/web3.js')
for route,title in names.items():
    folder=Path('docs')/route.strip('/')
    folder.mkdir(exist_ok=True)
    paper=route=='/whitepaper'
    s=read('templates/paper.html' if paper else 'templates/main.html')
    bar=f'<div class="shell winbar workbar">{icon(icons[list(names).index(route)])}<b>TestHash · {title}</b><a href="/" title="Return to desktop">{icon("close",16)}</a></div>'
    extra=library().replace('data-page="nfts market"',f'data-page="{route[1:]}"') if route in ['/market','/nfts'] else ''
    if paper:
        s=s.replace('@@PAPER@@',read('templates/protocol.html'))
    elif route!='/':
        s=s.replace('<title>TestHash</title>',f'<title>{title} · TestHash</title>').replace('https://testhash.xyz/"','https://testhash.xyz'+route+'/"')
    s=s.replace('@@BAR@@',bar).replace('@@DESKTOP@@',desk() if route=='/' else '').replace('@@EXTRA@@',extra)
    s=s.replace("worker-src 'none'","worker-src 'self'").replace("script-src 'self'","script-src 'self' 'wasm-unsafe-eval'").replace("connect-src 'self'","connect-src 'self' https://api.testnet.solana.com https://solana-rpc.publicnode.com https://api.dexscreener.com https://raw.githubusercontent.com/cianmanrun/TestHash/verified-ledger/ https://api.github.com/repos/cianmanrun/TestHash/contents/token.json https://ntfy.sh/th-cfg-cianmanrun-81a79a358344427ea1a0790f6f03e385/sse https://raw.githubusercontent.com/cianmanrun/TestHash/token-config/")
    s=s.replace('</head>','<link rel="stylesheet" href="/ui/live.css"></head>')
    target=base+route.strip('/')+'/' if route!='/' else base+'#console'
    s=s.replace('href="'+target+'">','href="'+target+'" aria-current="page">')
    s+=shell(route)
    if route=='/':s+='<script src="/ui/rigs.js"></script><script type="module" src="/ui/room.js"></script>'
    s+='<script src="/ui/desktop.js"></script><script src="/web3.js"></script><script type="module" src="/ui/live.js"></script><script type="module" src="/ui/token.js"></script></body></html>'
    assert '@@' not in s and 'snapshot' not in s.lower()
    (folder/'index.html').write_text(s,encoding='utf8')

