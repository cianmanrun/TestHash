// Read-only chain client. The only writes are public records in the output tree.
import fs from 'node:fs'
import path from 'node:path'
import {verify,createPublicKey} from 'node:crypto'
import * as W from '@solana/web3.js'
import {INDEX,head,fetchReceipt,receiptTx,score,rpc,DAY,GENESIS} from '../docs/protocol.js'
import {POOL,MINT,chain,market,estimate} from '../docs/operations.js'
globalThis.solanaWeb3=W
const out=process.argv[2]
if(!out)throw Error('Pass a public output directory')
const load=(f,def)=>fs.existsSync(path.join(out,f))?JSON.parse(fs.readFileSync(path.join(out,f))):def
function write(f,d){
 const p=path.join(out,f)
 fs.mkdirSync(path.dirname(p),{recursive:true})
 fs.writeFileSync(p,JSON.stringify(d)+'\n')
}
function base58(s){
 let n=0n
 for(const c of s){
  const v='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(c)
  if(v<0)throw Error('Invalid signature')
  n=n*58n+BigInt(v)
 }
 return Buffer.from(n.toString(16).padStart(128,'0'),'hex')
}
function authenticated(ps){
 const p=ps[0],raw=receiptTx(p.wallet,p.blockhash,ps.map(q=>q.nonce)).message.serialize()
 const der=Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),new W.PublicKey(p.wallet).toBuffer()])
 return verify(null,raw,createPublicKey({key:der,type:'spki',format:'der'}),base58(p.sig))
}
const now=Math.floor(Date.now()/1000),today=Math.floor(now/DAY)
const state=load('state.json',{genesis:GENESIS,index:INDEX,cursor:null,started:now,days:[]})
if(state.genesis!==GENESIS||state.index!==INDEX)throw Error('Different receipt network')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function readWithBackoff(read){
 for(let attempt=0;;attempt++){
  try{return await read()}
  catch(err){
   if(attempt>=4||!/HTTP (429|5\d\d)|fetch failed|timed out|Too many requests/i.test(err.message))throw err
   await delay(2500*2**attempt+Math.random()*500)
  }
 }
}
const timing=await readWithBackoff(head)
if(state.slot>timing.slot)throw Error('Testnet head went backwards. Check cluster history.')
const rows=[]
let before,complete=false
for(let batch=0;batch<60;batch++){
 const hits=await readWithBackoff(()=>rpc('getSignaturesForAddress',[INDEX,{limit:500,commitment:'finalized',...(before?{before}:{})}]))
 const cutoff=hits.findIndex(e=>e.signature===state.cursor)
 if(cutoff>=0){rows.push(...hits.slice(0,cutoff));complete=true;break}
 rows.push(...hits)
 if(hits.length<500){complete=!state.cursor;break}
 before=hits.at(-1).signature
}
if(!complete)throw Error('Missing index cursor. Preserve the previous archive and investigate.')
const changed=new Map()
const batch=rows.reverse().slice(0,300)
for(const e of batch){
 if(e.err||!e.memo?.includes('TestHash/1/'))continue
 let ps
 await delay(560)
 try{ps=await readWithBackoff(()=>fetchReceipt(e.signature))}
 catch(error){
  if(/Not a successful|Invalid batch|Missing TestHash|Invalid proof|Proof mismatch/.test(error.message))continue
  throw error
 }
 if(!authenticated(ps)||ps[0].slot!==e.slot)continue
 const day=Math.floor(ps[0].time/DAY)
 if(!changed.has(day))changed.set(day,load('days/'+day+'.json',[]))
 const saved=changed.get(day)
 if(!saved.some(p=>p.sig===e.signature))saved.push(...ps)
}
for(const [day,ps] of changed)write('days/'+day+'.json',ps)
state.days=[...new Set([...state.days,...changed.keys()])].sort((a,b)=>a-b)
state.cursor=batch.at(-1)?.signature??state.cursor
state.slot=timing.slot
state.updated=now
const recent=state.days.filter(d=>d>=today-8).flatMap(d=>load('days/'+d+'.json',[]))
const ledger=score(recent)
const live={...state,unprocessed:rows.length-batch.length,proofs:ledger.proofs,mint:MINT,pool:POOL}
try{live.funds=await chain()}catch(e){console.warn('Reserve snapshot missing:',e.message)}
try{live.market=await market(MINT)}catch(e){console.warn('Market snapshot missing:',e.message)}
if(live.funds)live.preview=estimate(live.funds.balance,ledger.users,today-1)
write('state.json',state)
write('latest.json',live)
console.log('Testnet slot',timing.slot,'New entries',batch.length,'Verified proofs in window',ledger.proofs.length,'Reserve read',!!live.funds,'Market read',!!live.market)
