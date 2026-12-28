"""Real browser tests. Bounded local CPU run, no transaction submission."""
import sys,threading
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from preview import Pages,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),Pages)
threading.Thread(target=server.serve_forever,daemon=True).start()
root='https://cianmanrun.github.io/TestHash/' if '--remote' in sys.argv else 'http://127.0.0.1:%s/TestHash/'%server.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 failures=[]
 p=b.new_page(viewport={'width':1366,'height':768})
 p.set_default_timeout(12000)
 def until(expr,timeout=12000):
  for _ in range(timeout//150):
   if p.evaluate(expr):return
   p.wait_for_timeout(150)
  raise Exception(expr)
 p.on('pageerror',lambda e:failures.append(str(e)))
 p.on('response',lambda r:failures.append(str(r.status)+' '+r.url) if r.status>=400 else None)
 p.on('console',lambda m:failures.append(m.text[:165]) if m.type=='error' else None)
 try:
  p.goto(root)
  p.wait_for_selector('#machines3D')
  until('document.querySelector("#connection").innerText.includes("finalized slot")')
  print(p.locator('#connection').inner_text(),flush=True)
  assert p.locator('.station').count()==4
  assert not p.evaluate("document.querySelector('#sheet').classList.contains('working')")
  p.hover('.station:nth-of-type(1)');p.wait_for_timeout(350)
  p.click('.quick [data-address]');p.wait_for_selector('#walletInfo[open]')
  p.fill('#walletSearch','invalid');p.click('#manual button')
  assert 'valid' in p.inner_text('#feedback')
  p.keyboard.press('Escape')
  p.click('#welcome a[href="#console"]');p.click('#guest')
  p.wait_for_selector('#console3D')
  p.click('#startStop')
  until("Number(document.querySelector('#myProofs').textContent)>0",timeout=28000)
  if p.inner_text('#startStop')=='Stop mining':p.click('#startStop')
  assert p.locator('#lights .own').count()>0 and p.inner_text('#motor').endswith('Idle')
  print('local worker',p.inner_text('#myProofs'),p.inner_text('#myRate'),flush=True)
  with p.expect_download() as download:p.click('#export')
  f=download.value.path()
  p.goto(root+'how/#verify')
  p.set_input_files('#file',f)
  until("document.querySelector('#verdict').textContent.includes('valid local')")
  print(p.inner_text('#verdict'),flush=True)
  p.click('#bench');until("!document.querySelector('#bench').disabled")
  print('bench',p.inner_text('#ratePlain'),p.inner_text('#rateFast'),flush=True)
  p.goto(root+'market/');p.select_option('#filterKind','Rare')
  p.locator('#machineGrid button:visible').first.click()
  p.wait_for_selector('#detailsBox .prop')
  p.keyboard.press('Escape')
  p.goto(root+'burn/');p.click('#burnGo')
  assert 'weight' in p.inner_text('#burnStatus')
  for width in (1366,390):
   p.set_viewport_size(dict(width=width,height=844))
   for route in ['', 'how/','profile/','payouts/','ranking/','analytics/','market/','nfts/','burn/','whitepaper/']:
    p.goto(root+route)
    p.wait_for_timeout(150)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),route
    assert 'snapshot' not in p.locator('body').inner_text().lower()
    assert p.locator('#startKey').is_visible()
    if route=='ranking/':assert p.locator('#board').is_visible() and not p.locator('#claim').is_visible()
    if width==390 and route=='':
     p.click('.shift');p.wait_for_timeout(550);assert p.evaluate("document.querySelector('.rigscroll').scrollLeft>0")
    if route=='whitepaper/':p.click('#startKey');assert p.locator('#startmenu').is_visible()
   print('10 pages',width,flush=True)
  assert not failures,failures[:4]
 except Exception:
  print('error',failures[:4],p.url,p.locator('body').inner_text()[:1150],flush=True)
  p.screenshot(path='D:/th-testerror.png');raise
 finally:b.close()
server.shutdown()
