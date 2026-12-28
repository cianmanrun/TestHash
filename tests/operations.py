"""Read public network data in Chrome. Never request a wallet signature."""
import sys,threading,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from preview import Pages,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),Pages)
threading.Thread(target=server.serve_forever,daemon=True).start()
root='https://testhash.xyz/' if '--remote' in sys.argv else 'http://127.0.0.1:%s/'%server.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 p=b.new_page(viewport={'width':1366,'height':860})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:155]) if m.type=='error' else None)
 def visit(page):
  p.goto(root+page+'/',wait_until='domcontentloaded')
  p.locator('#archiveState').filter(has_text='Archive updated').wait_for(state='attached',timeout=15000)
  p.locator('[data-read=chain]').first.filter(has_text='finalized slot').wait_for(state='attached',timeout=15000)
  print(page,p.inner_text('#archiveState'),p.inner_text('#aHolders'),p.inner_text('#aSupply'),p.inner_text('#inPot'),flush=True)
  assert p.inner_text('#aSupply') not in ['Unavailable','Inactive','N/A','–']
  assert p.inner_text('#aHolders').startswith('$')
  assert p.inner_text('#inPot').endswith(' SOL')
  if not p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'):
   print(p.evaluate('''[...document.querySelectorAll('*')].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2).map(x=>[x.tagName,x.id,x.className,x.scrollWidth,x.clientWidth]).slice(-16)'''))
   raise AssertionError('overflow')
  if '--shots' in sys.argv:
   if page=='analytics':p.locator('#token').evaluate('e=>e.scrollIntoView()')
   p.wait_for_timeout(400)
   p.screenshot(path='D:/TestHash-Film-c4fdd0db/'+page+str(p.viewport_size['width'])+'.jpg')
 try:
  visit('analytics')
  visit('payouts')
  assert p.locator('#poolLink').get_attribute('href').endswith(p.inner_text('#poolLink'))
  visit('ranking')
  with p.expect_download() as download:p.click('#scoreFile')
  report=json.loads(download.value.path().read_text())
  assert report['source']=='Solana Testnet' and isinstance(report['proofs'],list)
  p.set_viewport_size({'width':390,'height':844})
  visit('payouts')
  visit('analytics')
  assert not errors,errors
 finally:
  print('Errors:',errors)
  b.close()
  server.shutdown()
