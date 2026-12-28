import {$,text,show,fmt,short,speed,row,table,utc,now,el,copy,graph,addressLink,receiptRow,mode} from './common.js'
import {user} from './live.js'
import {BITS,ROUND,DAY,INDEX,PROGRAM,validKey,rpc,head,fetchReceipt,score,bonus} from '../protocol.js'
let ledger=score([]),page=0,days=1,seen=false
const search=new URLSearchParams(location.search)
const profile=()=>validKey(search.get('wallet'))?search.get('wallet'):user.key
function ranking(){
 const day=Math.floor(now()/DAY),find=$('find').value.toLowerCase()
 const users=[...ledger.users.values()].filter(u=>u.days[day]).sort((a,b)=>b.days[day]-a.days[day]||a.wallet.localeCompare(b.wallet))
 const filtered=users.map((u,i)=>[u,i+1]).filter(([u])=>u.wallet.toLowerCase().includes(find))
 const pages=Math.max(1,Math.ceil(filtered.length/20));page=Math.min(pages-1,Math.max(0,page))
 table('boardRows',filtered.slice(20*page,20*page+20).map(([u,i])=>row(i,addressLink(u.wallet),fmt(u.days[day]),ledger.proofs.filter(p=>p.wallet===u.wallet&&Math.floor(p.time/DAY)===day).length)),find?'No matching address today.':seen?'No confirmed Testnet proofs today.':'Reading Testnet…')
 text('boardAt',page+1+' / '+pages);$('boardBack').disabled=!page;$('boardOn').disabled=page===pages-1
 return users
}
function personal(){
 const wallet=profile(),u=ledger.users.get(wallet),day=Math.floor(now()/DAY),round=Math.floor(now()/ROUND)
 const rank=ranking().findIndex(v=>v.wallet===wallet)
 show('card',!!wallet);show('nobody',!wallet);show('copy',!!wallet)
 text('who',wallet?short(wallet):'');$('copy').onclick=()=>copy($('copy'),wallet)
 for(const [id,v] of Object.entries({pToday:u?.days[day],pProofs:u?.count,pTotal:u?.total,myToday:ledger.users.get(user.key)?.days[day],myPoints:ledger.users.get(user.key)?.rounds[round]}))text(id,seen?fmt(v||0):'Reading…')
 text('pPlace',rank<0?'Unranked':rank+1)
 text('bonus','Current multiplier ×'+fmt(bonus(u,day))+' · Six distinct rounds qualify a day.')
 document.querySelector('[data-boost=days] b').textContent=fmt(bonus(ledger.users.get(user.key),day))+'×'
 text('xDays','×'+fmt(bonus(ledger.users.get(user.key),day)))
 $('week').replaceChildren(...Array.from({length:7},(_,i)=>{let n=el('i','');n.title=utc((day-7+i)*DAY);if(u?.counts[day-7+i]?.size>=6)n.className='full';return n}))
 graph('roundsChart',Object.entries(u?.rounds||{}).slice(-48).map(([r,n])=>[utc(r*ROUND),n]))
 graph('daysChart',Object.entries(u?.days||{}).slice(-30).map(([d,n])=>[utc(d*DAY),n]))
 table('log',ledger.proofs.filter(p=>p.wallet===wallet).reverse().slice(0,100).map(receiptRow),'No indexed Testnet receipts for this address.')
 const pts=ledger.users.get(user.key)?.total||0
 text('nextText','Proposed threshold');text('nextPoints',fmt(pts)+' / 1,440 points')
 $('nextBar').style.width=Math.min(100,pts/14.4)+'%'
}
function renderNetwork(){
 const {proofs,rounds,users}=ledger
 const n=now(),round=Math.floor(n/ROUND),series=[...rounds].filter(([r])=>r*ROUND>=n-days*DAY)
 const count=g=>[...g.values()].reduce((a,b)=>a+b,0),attempts=2**BITS
 const rate=speed(proofs.filter(p=>p.time>n-600).length*attempts/600)
 for(const id of ['nRate','aRate'])text(id,rate)
 for(const id of ['nDiff','aDiff'])text(id,fmt(attempts))
 text('aMiners',rounds.get(round)?.size||0);text('aProofs',proofs.length);text('aWallets',users.size)
 text('roundNow','Testnet · Round '+round+' · public points require a signed receipt')
 const perDay=[...new Set([...rounds.keys()].map(r=>Math.floor(r*ROUND/DAY)))].map(d=>[utc(d*DAY).slice(0,5),[...users.values()].filter(u=>u.days[d]).length,[...users.values()].reduce((sum,u)=>sum+(u.days[d]||0),0),d])
 table('dayRows',perDay.slice(-30).reverse().map(([d,u,p])=>row(d+' UTC',u+' wallets',fmt(p)+' points')),'No indexed rounds yet.')
 for(const [id,fn] of Object.entries({gRate:g=>count(g)*attempts/ROUND,gDiff:()=>attempts,gMiners:g=>g.size,gProofs:count,cRate:g=>count(g)*attempts/ROUND,cDiff:()=>attempts})){
  graph(id,series.slice(-72).map(([r,g])=>[utc(r*ROUND),fn(g)]))
 }
 const recent=perDay.filter(a=>a[3]>=Math.floor(n/DAY)-days+1)
 graph('gPoints',recent.map(([d,w,p])=>[d,p]));graph('gWallets',recent.map(([d,w])=>[d,w]))
 table('latest',proofs.slice(-25).reverse().map(receiptRow),'No verified TestHash receipts found in the current window.')
}
const cache=new Map()
let archive=null,checked=0,lastReport
async function archiveRead(){
 if(now()-checked<120)return
 checked=now()
 try{
  const {DATA,MINT,POOL}=await import('../operations.js')
  const {GENESIS}=await import('../protocol.js')
  const r=await fetch(DATA+'latest.json',{cache:'no-store',signal:AbortSignal.timeout(7500)})
  if(!r.ok)return
  const v=await r.json()
  if(v.genesis!==GENESIS||v.index!==INDEX||v.mint!==MINT||v.pool!==POOL||!Array.isArray(v.proofs)||!Number.isSafeInteger(v.updated)||v.updated>now()+90||v.updated<(archive?.updated||0))return
  archive=v
 }catch{}
}
function announce(complete,slot){
 const state=archive?'Archive updated '+utc(archive.updated)+(now()-archive.updated>2100?' (delayed)':''):'No archive available'
 text('archiveState',state+(complete?' · finalized receipts through slot '+fmt(slot):' · partial view'))
 $('scoreFile').disabled=!seen
 $('scoreFile').onclick=()=>{
  const report={source:'Solana Testnet',readAt:now(),slot,complete,archiveAt:archive?.updated,proofs:ledger.proofs,scores:Array.from(ledger.users.values(),u=>({wallet:u.wallet,points:u.days[Math.floor(now()/DAY)]||0,rounds:u.rounds}))}
  const a=el('a','Export');a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}))
  a.download='TestHash-scores-'+now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 lastReport={archive,value:ledger,complete,slot}
 document.dispatchEvent(new CustomEvent('ledger',{detail:lastReport}))
}
document.addEventListener('ledger-request',()=>{if(lastReport)document.dispatchEvent(new CustomEvent('ledger',{detail:lastReport}))})

let syncing=false
async function recent(name,reader){
 let entry
 try{entry=JSON.parse(sessionStorage.getItem('th-rpc-1-'+name))}catch{}
 if(entry&&Date.now()>=entry.at&&Date.now()-entry.at<15000)return entry.value
 const value=await reader()
 try{sessionStorage.setItem('th-rpc-1-'+name,JSON.stringify({value,at:Date.now()}))}catch{}
 return value
}
async function sync(){
 if(syncing||document.hidden)return
 syncing=true
 try{
  const [h]=await Promise.all([recent('head',head),archiveRead()])
  const sigs=await recent('index',()=>rpc('getSignaturesForAddress',[INDEX,{limit:250,commitment:'finalized'}]))
  const valid=sigs.filter(q=>!q.err&&q.memo?.includes('TestHash/1/'))
  if(archive?.slot>h.slot+200)throw Error('Network behind archive')
  const stored=new Set(archive?.proofs.map(q=>q.sig))
  const missing=valid.filter(q=>!cache.has(q.signature)&&!stored.has(q.signature))
  for(const q of missing.slice(0,4)){
   try{cache.set(q.signature,await recent('tx-'+q.signature,()=>fetchReceipt(q.signature)))}
   catch(e){if(e.message.includes('429'))break;if(/Not a successful|Invalid|mismatch|Missing/.test(e.message))cache.set(q.signature,[])}
  }
  const loaded=valid.filter(q=>cache.has(q.signature)||stored.has(q.signature))
  const contiguous=archive&&(archive.cursor?sigs.some(q=>q.signature===archive.cursor):sigs.length<250)
  const complete=!!contiguous&&loaded.length===valid.length&&now()-archive.updated<2100
  const keep=new Set(valid.map(q=>q.signature))
  for(const k of cache.keys())if(!keep.has(k))cache.delete(k)
  ledger=score([...(archive?.proofs||[]),...loaded.flatMap(q=>cache.get(q.signature)||[])]);seen=true
  announce(complete,h.slot)
  document.dispatchEvent(new CustomEvent('verified',{detail:ledger.proofs}))
  text('connection','Solana Testnet · finalized slot '+fmt(h.slot)+' · '+ledger.proofs.length+' verified proofs · '+(complete?'archive + live':'partial read'))
  text('ySlotNow',fmt(h.slot));text('yUp',utc(now()).slice(6));text('yPages',new Set(ledger.proofs.map(q=>q.sig)).size)
  text('yCounted',Math.floor(now()/ROUND));text('yKeeper','Browser verification')
  renderNetwork();personal()
  if(mode==='analytics'){
   const sample=(await recent('samples',()=>rpc('getRecentPerformanceSamples',[1])))[0]
   if(sample){text('yTps',fmt(sample.numTransactions/sample.samplePeriodSecs));text('ySlot',fmt(sample.samplePeriodSecs*1000/sample.numSlots)+' ms')}
  }
 }catch(e){
  if(!seen&&archive){ledger=score(archive.proofs);seen=true;renderNetwork();personal()}
  announce(false,archive?.slot)
  text('connection','Testnet read interrupted · '+(seen?'last read only':'no data')+' · '+e.message+' · retry in 20s')
 }
 finally{syncing=false}
}
$('seek').onsubmit=e=>e.preventDefault()
$('find').oninput=()=>{page=0;ranking()};$('boardBack').onclick=()=>{page--;ranking()};$('boardOn').onclick=()=>{page++;ranking()}
for(const b of document.querySelectorAll('[data-days]'))b.onclick=()=>{days=+b.dataset.days;for(const v of document.querySelectorAll('[data-days]'))v.setAttribute('aria-pressed',String(v===b));renderNetwork()}
document.addEventListener('account',personal)
document.addEventListener('visibilitychange',sync)
window.addEventListener('online',sync)
personal();sync();setInterval(sync,20000)
