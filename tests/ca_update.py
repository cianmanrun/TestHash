"""Run token rendering against local fixtures or observe the public TBA configuration."""
from pathlib import Path
import threading,time,sys
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from preview import Pages,ThreadingHTTPServer
server=ThreadingHTTPServer(('127.0.0.1',0),Pages)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 p=b.new_page(viewport={'width':360,'height':800},permissions=['clipboard-read','clipboard-write'])
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda msg:errors.append(msg.text[:160]) if msg.type=='error' else None)
 root='http://127.0.0.1:%s/TestHash/'%server.server_port
 if '--remote' in sys.argv:root='https://cianmanrun.github.io/TestHash/'
 p.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s,readText:async()=>window.copied}})")
 p.goto(root)
 p.wait_for_selector('html[data-token-revision]',timeout=9000)
 print('Public config',p.locator('html').get_attribute('data-token-revision'),p.inner_text('[data-ca]'),flush=True)
 data={'mint':None,'revision':1000000,'project':'TestHash'}
 p.route('https://api.github.com/**',lambda r:r.fulfill(json=data))
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_selector('html[data-token-revision="1000000"]',timeout=7000)
 assert p.locator('[data-ca]').is_disabled()
 assert p.get_attribute('[data-pump]','href')=='https://pump.fun/'
 local=p.evaluate('window.solanaWeb3.Keypair.generate().publicKey.toString()')
 started=time.monotonic()
 data.update(mint=local,revision=1000001)
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_selector('html[data-token-revision="1000001"]',timeout=6000)
 print('Isolated update %.3fs'%(time.monotonic()-started))
 assert p.get_attribute('[data-pump]','href')=='https://pump.fun/coin/'+local
 assert p.evaluate('document.querySelector(".links").scrollWidth')<=p.evaluate('document.querySelector(".links").clientWidth')+1
 p.click('[data-ca]')
 assert p.evaluate('navigator.clipboard.readText()')==local
 data.update(mint='bad',revision=1000002)
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_timeout(500)
 assert p.get_attribute('[data-pump]','href')=='https://pump.fun/coin/'+local
 data.update(mint=None,revision=1000003)
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_selector('html[data-token-revision="1000003"]',timeout=7000)
 assert p.locator('[data-ca]').is_disabled()
 assert p.get_attribute('[data-pump]','href')=='https://pump.fun/'
 assert not errors,errors
 print('PASS: hot update, copy, destination, invalid input, TBA reset')
 b.close()
server.shutdown()

