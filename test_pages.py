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
 for path in Path('pages.txt').read_text('utf-8-sig').splitlines():
  url=root+(path.strip('/')+'/' if path!='/' else '')
  p.goto(url,wait_until='load',timeout=22000)
  check(path)
  if path in ['/ranking','/payouts']:
   box='#board' if path=='/ranking' else '#handed'
   nxt=p.locator(box+' .pager button').last
   if nxt.is_visible() and nxt.is_enabled():
    nxt.click(timeout=2000)
    p.wait_for_timeout(320)
    print('NEXT',p.locator(box+'At').inner_text())
   else:failures.add('pagination '+path)
 p.set_viewport_size({'width':390,'height':844})
 p.goto(root,wait_until='load')
 check('mobile')
 print('mobile links',p.locator('nav a').evaluate_all('aa=>aa.map(a=>a.pathname)'))
 p.evaluate("document.querySelector('a[href=\"/TestHash/ranking/\"]').click()")
 check('navigation')
 p.go_back()
 check('back')
 p.set_default_timeout(10000)
 p.locator('#startKey').click()
 assert p.locator('#startmenu a').count()==12
 p.keyboard.press('Escape')
 assert not p.locator('#startmenu').is_visible()
 p.locator('#welcome [data-win=minimize]').click()
 assert not p.locator('#welcome').is_visible()
 p.locator('#taskKey').click()
 p.locator('#welcome [data-win=maximize]').click()
 assert p.locator('#welcome.maxed').count()==1
 p.locator('#welcome [data-win=maximize]').click()
 p.locator('.quick button').click()
 p.locator('#walletSearch').fill('9hMpdDLz')
 p.locator('#walletInfo form button').click()
 p.locator('#boardRows tr').first.wait_for()
 p.wait_for_timeout(450)
 print('lookup',p.locator('#boardAt').text_content())
 assert p.locator('#boardRows tr').count()==1
 assert p.locator('#boardRows span[title]').first.get_attribute('title').startswith('9hMpdDLz')
 p.goto(root+'market/')
 assert p.locator('[data-model]').count()==28
 assert p.locator('#catalog').is_visible()
 p.locator('#filterKind').select_option('Normal')
 p.locator('[data-model]:visible').first.click()
 p.locator('#detailsBox .prop').first.wait_for()
 title=p.locator('#detailsBox b').first.inner_text()
 p.locator('#detailsBox .keys button').last.click()
 assert title!=p.locator('#detailsBox b').first.inner_text()
 p.keyboard.press('Escape')
 p.goto(root+'profile/')
 p.locator('#lookupForm input').fill('6uq76Apf3wF5THr9UjCzAAxLVYU8JkXHZg7g8n1a4Jt8')
 p.locator('#lookupForm button').click()
 p.locator('#historyResult a').first.wait_for()
 print('Wallet history, rankings, start menu, window controls and machine catalog passed')
 print('failures',failures)
 b.close()
 if failures:sys.exit(1)
