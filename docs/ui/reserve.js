import {MINT,POOL,DATA,market,chain,read,estimate,sol} from '../operations.js'
import {PROGRAM,DAY,validKey} from '../protocol.js'
import {$,text,show,link,short,mode,fmt,utc,now,table,row,addressLink,copy} from './common.js'
import {user} from './live.js'
const dollars=v=>v==null?'Unavailable':Number(v).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:v<1?10:2})
const units=n=>BigInt(n).toLocaleString('en-US')
const tokenUnits=n=>{
 const whole=BigInt(n)/1000000n,dec=(BigInt(n)%1000000n).toString().padStart(6,'0').replace(/0+$/,'')
 return units(whole)+(dec?'.'+dec:'')
}
let data=null,liveBalance=null,ledger=null,candidate=null,stamp=0,generation=0,timer
const url='https://solscan.io/account/'+POOL
function status(id,msg){for(const tag of document.querySelectorAll('[data-read="'+id+'"]'))tag.textContent=msg}
function update(key,value){for(const tag of document.querySelectorAll('[data-value="'+key+'"]'))tag.textContent=value}
function preview(){
 const day=Math.floor(now()/DAY)
 const ready=ledger&&ledger.complete&&data&&data.started<=(day-1)*DAY&&now()-data.updated<2100&&liveBalance!==null
 const n=liveBalance===null?null:Math.floor(Math.min(remaining,liveBalance)/3)
 text('pays',n===null?'Unavailable':sol(n))
 text('inPot',sol(liveBalance));text('aPot',sol(liveBalance));update('pool',sol(liveBalance))
 text('claimDue',liveBalance===null?'Checking reserve':liveBalance?(day<20816?'First round Dec 29':day===20816?'Registration open':'Daily settlement'):'Awaiting funding')
 candidate=null
 if(ready){
  candidate=estimate(Math.min(liveBalance,149988640),ledger.value.users,day-1)
  text('myWorth',user.key?sol(candidate.rows.find(p=>p.wallet===user.key)?.lamports??0):'Select a wallet')
 }else text('myWorth','Pending daily close')
 const why=!data?'Archive not available yet.':data.started>(day-1)*DAY?'Waiting for the first complete UTC day of receipts.':now()-data.updated>=2100?'Archive delayed. Estimates paused.':'Waiting for a complete network and reserve read.'
 text('estimateInfo',candidate?'Previous UTC day · '+candidate.rows.length+' scored wallets · '+sol(candidate.allocated)+' above threshold · '+sol(candidate.carry)+' retained. Estimates only.':why)
 $('dailyFile').disabled=!candidate
}
$('dailyFile').onclick=()=>{
 if(!candidate)return
 const a=link('Download',URL.createObjectURL(new Blob([JSON.stringify({status:'preview-only',pool:POOL,mint:MINT,slot:ledger.slot,createdAt:now(),...candidate},null,2)],{type:'application/json'})))
 a.download='TestHash-day-'+candidate.day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('poolLink').href=url;$('poolLink').textContent=POOL
$('copyPool').onclick=()=>copy($('copyPool'),POOL)
let sent=[],page=0,remaining=149988640
const transfers=new Map()
function paint(){
 const pages=Math.max(1,Math.ceil(sent.length/8))
 page=Math.min(pages-1,Math.max(0,page))
 $('handedBack').disabled=page===0;$('handedOn').disabled=page===pages-1
 text('handedAt',(page+1)+' / '+pages)
 table('handedRows',sent.slice(page*8,page*8+8).map(p=>row(utc(p.time),addressLink(p.wallet),sol(p.amount),link(short(p.sig),'https://solscan.io/tx/'+p.sig))),'No finalized miner payouts found.')
}
$('handedBack').onclick=()=>{page--;paint()}
$('handedOn').onclick=()=>{page++;paint()}
async function paid(tx,id){
 const list=[]
 for(const e of tx){
  if(e.err||!e.memo?.includes('TestHash/reward/1/'))continue
  if(!transfers.has(e.signature)){
   const t=await read('getTransaction',[e.signature,{commitment:'finalized',encoding:'jsonParsed',maxSupportedTransactionVersion:0}])
   if(!t)throw Error('Not yet indexed')
   const m=t.transaction.message,ix=m.instructions[0],q=ix.parsed?.info
   if(t.meta.err||t.transaction.signatures[0]!==e.signature||m.accountKeys[0].pubkey!==POOL||!m.accountKeys[0].signer||m.instructions.length!==2||ix.program!=='system'||ix.parsed.type!=='transfer'||q.source!==POOL||!Number.isSafeInteger(q.lamports)||q.lamports<1000000||m.instructions[1].programId!==PROGRAM||!/^TestHash\/reward\/1\/\d{5}$/.test(m.instructions[1].parsed))continue
   const n=m.accountKeys.findIndex(a=>a.pubkey===q.destination)
   if(t.meta.postBalances[n]-t.meta.preBalances[n]!==q.lamports)continue
   transfers.set(e.signature,{time:t.blockTime,sig:e.signature,wallet:q.destination,fee:t.meta.fee,amount:q.lamports})
  }
  list.push(transfers.get(e.signature))
 }
 if(id!==generation)return
 sent=list;paint()
 const amount=list.reduce((a,b)=>a+b.amount,0)
 remaining=Math.max(0,149988640-amount-list.reduce((a,b)=>a+b.fee,0))
 text('sPaid',sol(amount));text('aPaid',sol(amount));text('aPaidTo',new Set(list.map(p=>p.wallet)).size)
 preview()
}
async function activity(id){
 try{
  const tx=await read('getSignaturesForAddress',[POOL,{limit:1000,commitment:'finalized'}])
  if(id!==generation)return
  paid(tx,id).catch(()=>table('handedRows',[],'Could not read transfers. Check Solscan.'))
  table('poolActivity',tx.slice(0,20).filter(t=>!t.err).map(t=>row(t.blockTime?utc(t.blockTime):'Unknown time',fmt(t.slot),link(short(t.signature),'https://solscan.io/tx/'+t.signature))),'No successful transactions in the latest 20 entries.')
 }catch{if(id===generation)table('poolActivity',[],'Activity unavailable. Check the reserve on Solscan.')}
}
async function personal(){
 const key=new URLSearchParams(location.search).get('wallet')
 const owner=mode==='profile'&&validKey(key)?key:user.key
 const seq=++stamp
 update('held','Select an address');text('have','Unknown')
 if(!validKey(owner)||!['profile','burn'].includes(mode)||document.documentElement.dataset.publicMint!==MINT)return
 try{
  const P=window.solanaWeb3.PublicKey
  const [ata]=P.findProgramAddressSync([new P(owner).toBytes(),new P('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb').toBytes(),new P(MINT).toBytes()],new P('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'))
  const r=await read('getAccountInfo',[ata.toBase58(),{encoding:'jsonParsed',commitment:'finalized'}])
  const info=r.value?.data.parsed.info
  if(r.value&&(info?.mint!==MINT||info?.owner!==owner))throw Error('Account mismatch')
  const v=BigInt(info?.tokenAmount.amount||'0')
  if(seq===stamp){text('have',tokenUnits(v));update('held',tokenUnits(v))}
 }catch{if(seq===stamp)update('held','Unavailable')}
}
async function recent(name,fn){
 const key='TestHash.v1.'+MINT+'.'+name
 try{
  const entry=JSON.parse(sessionStorage.getItem(key))
  if(entry&&now()>=entry.at&&now()-entry.at<12)return entry.data
 }catch{}
 const data=await fn()
 try{sessionStorage.setItem(key,JSON.stringify({at:now(),data}))}catch{}
 return data
}
async function refresh(){
 clearTimeout(timer)
 const id=++generation
 if(document.hidden)return
 const mint=document.documentElement.dataset.publicMint
 if(mint!==MINT){
  ++stamp;liveBalance=null;candidate=null
  for(const e of document.querySelectorAll('[data-value]'))e.textContent='Unavailable'
  for(const k of ['aGone','aShare','aHold','aSupply','aCap','aFull','aWhere','aHolders','sBurned','have'])text(k,'Unavailable')
  $('mintLink').removeAttribute('href');text('mintLink','No matching mint');status('chain','Awaiting matching TestHash mainnet configuration.');status('market','')
  preview();return
 }
 const pending=personal()
 if(['payouts','analytics'].includes(mode))activity(id)
 const [s,q]=await Promise.allSettled([recent('funds',chain),recent('market',()=>market(MINT))])
 if(id!==generation)return
 const backup=data?.mint===mint&&data?.pool===POOL&&now()-data.updated<2100?data:null
 const f=s.value??backup?.funds, p=q.value??backup?.market
 liveBalance=s.value?.balance??null
 preview()
 const label=live=>live?'Read at '+utc(now()):'Last saved read · '+utc(backup.updated)
 $('gBurned').textContent='Wallet attribution requires individual burn receipts.'; $('gBurns').textContent='The supply delta is cumulative. No daily breakdown is asserted.'
 status('chain',f?'Solana mainnet · finalized slot '+fmt(f.slot)+' · '+label(s.value):'Mainnet unavailable · retrying automatically')
 if(f&&!s.value){text('inPot',sol(f.balance));text('aPot',sol(f.balance));update('pool',sol(f.balance));text('claimDue','Last saved read')}
 const a=f&&f.removed!==null?tokenUnits(f.removed):'Unavailable'
 text('sBurned',a);text('aGone',a);text('aShare',a!=='Unavailable'?(Number(f.removed)/1e13).toLocaleString('en-US',{maximumFractionDigits:6})+'%':'Unavailable')
 text('aSupply',f?tokenUnits(f.supply):'Unavailable')
 text('aHold',p?dollars(p.price*10000):'Unavailable');text('aCap',dollars(p?.cap));text('aHolders',dollars(p?.price));text('aFull',dollars(p?.vol))
 update('price',dollars(p?.price));update('cap',dollars(p?.cap))
 text('aWhere','Unavailable')
 if(p)$('aWhere').replaceChildren(link(p.dex,'https://dexscreener.com/solana/'+p.pair))
 status('market',p?'DEX Screener · SOL pair · '+label(q.value):'No current SOL pair quote · retrying automatically')
 $('mintLink').href='https://solscan.io/token/'+mint
 $('mintLink').textContent=mint
 timer=setTimeout(refresh,30000)
 await pending
}
document.addEventListener('ledger',e=>{ledger=e.detail;data=ledger.archive;preview()})
document.dispatchEvent(new Event('ledger-request'))
document.addEventListener('account',()=>{personal();preview()})
document.addEventListener('mint-ready',refresh)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('online',refresh)
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
refresh()
