"""Isolated wallet and RPC rejection paths. No broadcast."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import threading,sys,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from preview import Pages,ThreadingHTTPServer
server=ThreadingHTTPServer(('127.0.0.1',0),Pages)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--disable-webgl'])
 p=b.new_page()
 p.set_default_timeout(10000)
 p.add_init_script("""window.addEventListener('wallet-standard:app-ready',e=>{
 const W=window.solanaWeb3,k=W.Keypair.generate(),chains=['solana:testnet']
 window.testKey=k.publicKey.toString()
 window.signCount=0
 e.detail.register({name:'Isolated test account',chains,features:{
 'standard:connect':{connect:async()=>({accounts:[{address:testKey,chains}]})},
 'solana:signTransaction':{signTransaction:async({transaction,chain})=>{
 if(chain!=='solana:testnet')throw Error('Wrong network')
 window.signCount++;throw Error('Decline')
 }}
 }})
})""")
 sent=[];funded=False
 def rpc(route):
  body=route.request.post_data_json
  m=body['method']
  if m=='sendTransaction':sent.append(m)
  result={'getGenesisHash':'4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY',
          'getLatestBlockhash':{'context':{'slot':1},'value':{'blockhash':'4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY'}},
          'getSignaturesForAddress':[],'getBalance':{'value':10000 if funded else 0},'getFeeForMessage':{'value':5000}}.get(m)
  route.fulfill(json={'id':1,'jsonrpc':'2.0','result':result})
 p.route('https://api.testnet.solana.com/**',rpc)
 p.on('dialog',lambda d:d.accept())
 p.goto('http://127.0.0.1:%s/TestHash/'%server.server_port)
 assert p.locator('#benchArt').is_visible()
 assert not p.locator('#machines3D').count()
 p.click('.quick [data-address]');p.click('#choices button')
 assert p.input_value('#payout')==p.evaluate('testKey')
 p.click('#startStop')
 p.locator('#nGood').filter(has_text='1').first.wait_for(timeout=26000)
 if p.inner_text('#startStop')=='Stop mining':p.click('#startStop')
 p.click('#publish');p.locator('#publishStatus').filter(has_text='free Testnet SOL').wait_for()
 assert not p.evaluate('window.signCount')
 funded=True
 p.click('#publish');p.locator('#publishStatus').filter(has_text='not signed').wait_for()
 assert p.evaluate('window.signCount')==1 and not sent
 p.click('#join');p.click('#choices button')
 assert p.input_value('#payout')==''
 print('PASS: WebGL fallback, wallet connect, insufficient balance, rejection, zero sends, disconnect')
 b.close()
server.shutdown()
