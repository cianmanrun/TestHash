import sys,threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
class Pages(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  return super().translate_path('/docs/'+path[len('/TestHash/'):]) if path.startswith('/TestHash/') else 'unavailable'
 def log_message(self,*args):pass
if '--remote' in sys.argv:
 root='https://cianmanrun.github.io/TestHash/'
else:
 server=ThreadingHTTPServer(('127.0.0.1',0),Pages)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 root='http://127.0.0.1:%s/TestHash/'%server.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 failures=set()
 p=b.new_page(viewport={'width':1360,'height':850})
 p.on('pageerror',lambda e:failures.add(str(e)[:145]))
 p.on('response',lambda r:failures.add(str(r.status)+' '+r.url[:135]) if r.status>=400 else None)
 p.on('console',lambda m:failures.add(m.text[:125]) if m.type=='error' else None)
 def check(name):
  p.wait_for_timeout(350)
  print(name,p.title(),p.evaluate('''[document.documentElement.dataset.at,document.body.innerText.length,document.documentElement.scrollWidth,document.getElementById('boardAt')?.innerText, document.getElementById('handedAt')?.innerText]'''),flush=True)
  if failures:print('ERR',list(failures)[:6],flush=True)

 import sys

 p.set_viewport_size(dict(width=1200,height=630))
 p.goto(root,wait_until='load')
 p.add_style_tag(content="#desktop{height:630px;min-height:630px;--benchW:925px}.bench{min-width:925px}#dock{display:none}#welcome{width:408px;top:14px}.intro{padding:6px;gap:7px}.splash{aspect-ratio:3.6}.shell .splash strong{font-size:43px}")
 p.evaluate("document.fonts.ready")
 p.wait_for_selector("#machines3D")
 p.screenshot(path="docs/ui/share.png")
 Path("docs/share.png").write_bytes(Path("docs/ui/share.png").read_bytes())
 for width,height,name in [(1440,900,'preview'),(390,844,'mobile')]:
  p.set_viewport_size(dict(width=width,height=height))
  p.goto(root);p.wait_for_selector('#machines3D');p.wait_for_timeout(500)
  p.screenshot(path=name+'.png')
 p.goto(root+'whitepaper/');p.evaluate('document.fonts.ready')
 p.pdf(path='docs/whitepaper.pdf',format='A4',margin=dict(top="15mm",bottom="15mm",left="15mm",right="15mm"))
 assert not failures,failures
 b.close()
