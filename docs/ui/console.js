import {Block} from '../block.js'
import {BITS,CAP,ROUND,DAY,bytes,challenge,check,rpc,head,receiptTx,hex} from '../protocol.js'
import {$,text,show,get,save,fmt,short,speed,row,table,utc,now,el,link,explorer} from './common.js'
import {user,setKey,openWallet} from './live.js'
const W=window.solanaWeb3,block=new Block($('sheet'))
let records=get('proofs',[]),limit=8,current=get('challenge',null),session=null,threads=1,useGPU=false,busy=false,failures=0
const mine=()=>records.filter(p=>p.wallet===user.key)
function fresh(p){return p.blockhash===current?.blockhash&&now()-current.started<45&&!p.sig&&!p.pending}
function refreshPublish(){
 const practice=user.key&&user.key===get('practice',null)
 const pending=practice?[]:mine().filter(fresh)
 $('publish').disabled=!!session||busy||!pending.length
 text('publish',pending.length?'Publish '+pending.length+' · '+Math.max(0,45+current.started-now())+'s':practice?'Local practice only':'Publish to Testnet')
}
function render(){
 const ps=mine(),count=ps.length,from=Math.max(0,Math.floor((count-1)/30)*30)
 text('nGood',count);text('myProofs',count);text('nBad',failures);
 block.set(ps.slice(from),failures)
 show('done',from>0);$('doneList').replaceChildren(...Array.from({length:from/30},(_,i)=>el('li','Block '+(i+1)+' · 30 local proofs')))
 table('localRows',ps.slice(-limit).reverse().map(p=>row(utc(p.time),short(p.hash),p.sig?explorer(p.sig):p.pending?'Checking':fresh(p)&&user.key!==get('practice',null)?'Ready':'Local only')),'Start mining to save your first proof on this device.')
 show('older',count>limit);$('export').disabled=!count
 refreshPublish()
}
function controls(){
 text('threads',threads);$('less').disabled=!!session||threads<=1;$('more').disabled=!!session||threads>=Math.min(8,navigator.hardwareConcurrency||2)
 $('gpu').disabled=!!session||!navigator.gpu;$('gpu').setAttribute('aria-pressed',String(useGPU))
 $('guest').disabled=!!session||!!user.connected;$('payout').disabled=!!session||!!user.connected
 text('startStop',session?'Stop mining':'Start mining')
 $('startStop').disabled=busy
 refreshPublish()
}
function stop(message){
 if(!session)return
 const s=session;session=null;clearTimeout(s.timer);clearInterval(s.counter)
 for(const w of s.workers)w.terminate()
 block.spin(false);controls();text('mineStatus',message);text('chance',s.found+' local proofs this session.');$('meter').style.width='0%'
 render()
}
async function start(){
 if(session||busy||document.hidden)return
 const k=$('payout').value.trim()
 if(!k)throw Error('Connect a wallet, enter an address, or choose Practice ID.')
 setKey(k);const s=session={workers:[],found:0,tries:0}
 controls();text('mineStatus','Checking Solana Testnet…');text('chance','')
 const started=now(),h=await head(),seed=await challenge(h.blockhash)
 if(session!==s)return
 current={...h,started};save('challenge',current)
 const time=performance.now()
 block.spin(true);text('mineStatus','Searching for 21 leading zero bits…')
 const counter=()=>{
  const sec=Math.max(.001,(performance.now()-time)/1000)
  text('myRate',speed(s.tries/sec));text('myTries',fmt(s.tries))
  $('meter').style.width=Math.min(100,sec*5)+'%'
  text('chance','Up to '+Math.max(0,Math.ceil(20-sec))+'s left · '+s.found+' / '+CAP+' proofs')
 }
 s.counter=setInterval(counter,240)
 s.timer=setTimeout(()=>stop(s.found?'Batch ready. See Proof notebook.':'No proof this time. Try again.'),20000)
 const job={id:1,challenge:seed,miner:bytes(k),bits:BITS}
 const worker=gpu=>{
  const w=new Worker(gpu?'/gpu.js':'/worker.js',{type:'module'});s.workers.push(w)
  w.onerror=()=>stop('Worker failed. Retry with one CPU thread.')
  w.onmessage=async({data:m})=>{
   if(session!==s)return
   if(m.ready===false){useGPU=false;stop('Graphics card unavailable. Retry with CPU.');return}
   if(m.ready){w.postMessage(job);return}
   s.tries+=m.hashes||0
   if(m.nonce===undefined)return
   const p={bits:BITS,wallet:k,nonce:m.nonce,blockhash:h.blockhash,time:now()}
   try{p.hash=await check(p)}catch{failures++;stop('Invalid result. Stopped for safety.');return}
   if(session!==s)return
   if(!records.some(x=>x.hash===p.hash)){
    records.push(p);records=records.slice(-500);save('proofs',records);s.found++;counter();render()
   }
   if(s.found>=CAP){stop('Batch ready. Open the Proof notebook to publish.');return}
   w.postMessage(job)
  }
 }
 for(let i=0;i<threads;i++)worker(false)
 if(useGPU)worker(true)
}
async function publish(){
 if(!user.connected)return openWallet()
 if(!user.connected.supportsTestnet)return text('publishStatus','Switch to a Solana Testnet account first.')
 const batch=mine().filter(fresh).slice(0,CAP)
 if(!batch.length||busy||session)return
 const {connected:wallet,key:k}=user
 busy=true;controls();text('publishStatus','Checking balance and network fee…')
 try{
  await head()
  await Promise.all(batch.map(check))
  const tx=receiptTx(k,batch[0].blockhash,batch.map(p=>p.nonce))
  const msg=tx.message.serialize(),base64=btoa(String.fromCharCode(...msg))
  const [fee,balance]=await Promise.all([rpc('getFeeForMessage',[base64,{commitment:'confirmed'}]),rpc('getBalance',[k])])
  if(!fee.value||!fresh(batch[0]))throw Error('Challenge expired. Start a new batch.')
  if(balance.value<fee.value)throw Error('Get free Testnet SOL for this wallet before mining a new batch.')
  if(user.connected!==wallet||k!==user.key)throw Error('Wallet changed.')
  if(!confirm('Publish '+batch.length+' proofs on Solana TESTNET?\nFee: '+fee.value+' test lamports\nSigner: '+k+'\nNo token or SOL transfers.'))return text('publishStatus','Publication canceled.')
  const signed=await wallet.sign(tx)
  const out=W.VersionedTransaction.deserialize(signed)
  if(user.connected!==wallet||!fresh(batch[0])||hex(out.message.serialize())!==hex(msg))throw Error('Expired or modified transaction. Nothing sent.')
  const sig=await rpc('sendTransaction',[btoa(String.fromCharCode(...signed)),{encoding:'base64',preflightCommitment:'confirmed',maxRetries:2}])
  for(const p of batch){p.pending=sig;p.submittedAt=now()}
  save('proofs',records);text('publishStatus','Submitted. Waiting for finalization.');$('publishStatus').append(' ',explorer(sig))
 }catch(e){text('publishStatus','Publication not confirmed. '+e.message)}
 finally{busy=false;controls();render()}
}
let walletRead=0
async function eligibility(){
 const id=++walletRead,k=user.key
 if(!user.connected){text('eligibility','Practice IDs cannot publish. Connect a Testnet wallet before starting a public batch.');return}
 if(!user.connected.supportsTestnet){text('eligibility','This wallet does not advertise Solana Testnet. Switch networks or use a compatible wallet before mining.');return}
 try{
  const b=await rpc('getBalance',[k,{commitment:'confirmed'}])
  if(id!==walletRead)return
  text('eligibility',b.value?'Testnet balance '+fmt(b.value)+' lamports. Exact fee checked at publication.':'No test SOL. Request free Testnet SOL before mining. Mainnet SOL cannot pay this fee.')
 }catch{if(id===walletRead)text('eligibility','Testnet balance unavailable. Check the wallet before mining.')}
}
function tick(){
 if(!session&&current&&now()-current.started>=45){current=null;render()}
 const remaining=n=>new Date((n-now()%n)*1000).toISOString().slice(n===ROUND?14:11,19)
 text('left',remaining(ROUND));text('payIn',remaining(DAY));refreshPublish()
}
document.addEventListener('account',eligibility);eligibility()
document.addEventListener('account',()=>{stop('Address changed. Stopped.');controls();render()})
document.addEventListener('verified',e=>{
 const ids=new Map(e.detail.map(p=>[p.hash,p.sig]))
 let changed=false
 for(const p of records){
  if(ids.has(p.hash)&&!p.sig){p.sig=ids.get(p.hash);delete p.pending;changed=true}
  if(p.pending&&now()-(p.submittedAt||p.time)>180){delete p.pending;changed=true}
 }
 if(changed){save('proofs',records);render();text('publishStatus','Notebook updated. Check Explorer for each receipt.')}
})
$('guest').onclick=()=>{const id=get('practice',null)||W.Keypair.generate().publicKey.toString();save('practice',id);setKey(id);text('mineStatus','Practice only. This ID cannot sign.')}
$('mineForm').onsubmit=e=>{e.preventDefault();if(session)stop('Mining stopped.');else start().catch(e=>{stop(e.message);text('mineStatus',e.message)})}
$('less').onclick=()=>{threads--;controls()};$('more').onclick=()=>{threads++;controls()}
$('gpu').onclick=()=>{useGPU=!useGPU;controls()}
$('publish').onclick=publish
$('older').onclick=()=>{limit+=20;render()}
$('export').onclick=()=>{
 const file=URL.createObjectURL(new Blob([JSON.stringify(mine(),null,2)],{type:'application/json'}))
 const a=link('Download',file);a.download='TestHash-proofs.json';a.click();setTimeout(()=>URL.revokeObjectURL(file),5000)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('Mining stopped while hidden.')})
window.addEventListener('pagehide',()=>stop('Mining stopped.'))
controls();tick();render();setInterval(tick,1000)
