import {proofHash,zeroBits} from './pow.js'
export const INDEX='2qZr53g6GDBq6LKyaxUdFCKhxvisNjbHmoECzRkBXWTj'
export const PROGRAM='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
export const GENESIS='4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY'
export const ENDPOINT='https://api.testnet.solana.com'
export const BITS=21, CAP=12, ROUND=600, DAY=86400
const enc=new TextEncoder()
export const hex=arr=>Array.from(arr,b=>b.toString(16).padStart(2,'0')).join('')
export const bytes=k=>new globalThis.solanaWeb3.PublicKey(k).toBytes()
export async function challenge(blockhash){
 if(typeof blockhash!=='string'||bytes(blockhash).length!==32)throw Error('Bad blockhash')
 return new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('TestHash/v1/'+blockhash)))
}
export function validKey(s){
 try{return typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)&&globalThis.solanaWeb3.PublicKey.isOnCurve(bytes(s))}catch{return false}
}
export async function check(p){
 if(!validKey(p?.wallet)||p.bits!==BITS||typeof p.nonce!=='string'||!/^(0|[1-9]\d{0,19})$/.test(p.nonce)||BigInt(p.nonce)>18446744073709551615n)throw Error('Invalid proof fields')
 const h=proofHash(await challenge(p.blockhash),bytes(p.wallet),BigInt(p.nonce))
 if(zeroBits(h)<BITS||(p.hash!==undefined&&p.hash!==hex(h)))throw Error('Proof mismatch')
 return hex(h)
}
export function receiptTx(wallet,blockhash,nonces,registration=null){
 if(registration!==null&&(!/^TestHash\/claim\/1\/[0-9]{5}\/[1-9A-HJ-NP-Za-km-z]{32,44}\/[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(registration)||nonces.length))throw Error('Invalid registration')
 const W=globalThis.solanaWeb3
 const tx=new W.Transaction({feePayer:new W.PublicKey(wallet),recentBlockhash:blockhash})
 tx.add(new W.TransactionInstruction({programId:new W.PublicKey(PROGRAM),keys:[],data:enc.encode(registration??('TestHash/1/'+nonces.join(',')))}))
 const msg=tx.compileMessage()
 // The read-only index is deliberately not passed to Memo, which requires every
 // instruction account to sign. It never receives money or write privileges.
 msg.header.numReadonlyUnsignedAccounts++
 msg.accountKeys.push(new W.PublicKey(INDEX))
 return new W.VersionedTransaction(msg)
}
export async function decode(tx,sig){
 const t=tx?.transaction, m=t?.message, keys=m?.accountKeys
 if(tx?.meta?.err!==null||t.signatures.length!==1||t.signatures[0]!==sig||keys?.length!==3||keys[1].pubkey!==PROGRAM||keys[2].pubkey!==INDEX||!keys[0].signer||keys[2].writable||m.instructions.length!==1||!Number.isSafeInteger(tx.blockTime))throw Error('Not a successful TestHash receipt')
 const ix=m.instructions[0]
 if(ix.programId!==PROGRAM||typeof ix.parsed!=='string'||!ix.parsed.startsWith('TestHash/1/'))throw Error('Missing TestHash memo')
 const ns=ix.parsed.slice(11).split(',')
 if(ns.length>CAP||new Set(ns).size!==ns.length)throw Error('Invalid batch')
 const proofs=[]
 for(const nonce of ns){
  const p={wallet:keys[0].pubkey,nonce,bits:BITS,blockhash:m.recentBlockhash}
  proofs.push({...p,hash:await check(p),sig,time:tx.blockTime,slot:tx.slot})
 }
 return proofs
}
export async function rpc(method,params=[]){
 const r=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(11000)})
 if(!r.ok)throw Error('Testnet RPC HTTP '+r.status)
 const {result,error}=await r.json()
 if(error)throw Error(String(error.message).slice(0,150))
 return result
}
export async function head(){
 const [genesis,latest]=await Promise.all([rpc('getGenesisHash'),rpc('getLatestBlockhash',[{commitment:'finalized'}])])
 if(genesis!==GENESIS)throw Error('Wrong network. Testnet required.')
 return {...latest.value,slot:latest.context.slot}
}
export async function fetchReceipt(sig){
 if(!/^[1-9A-HJ-NP-Za-km-z]{80,88}$/.test(sig))throw Error('Check the transaction signature')
 const t=await rpc('getTransaction',[sig,{maxSupportedTransactionVersion:0,encoding:'jsonParsed',commitment:'finalized'}])
 if(!t)throw Error('Receipt not finalized or unavailable')
 return decode(t,sig)
}
export function score(input){
 const proofs=[],seen=new Set(),rounds=new Map(),users=new Map()
 for(const p of [...input].sort((a,b)=>a.slot-b.slot||a.sig.localeCompare(b.sig))){
  if(seen.has(p.hash))continue
  proofs.push(p);seen.add(p.hash)
  const round=Math.floor(p.time/ROUND),day=Math.floor(p.time/DAY)
  if(!rounds.has(round))rounds.set(round,new Map())
  const group=rounds.get(round)
  group.set(p.wallet,(group.get(p.wallet)||0)+1)
  if(!users.has(p.wallet))users.set(p.wallet,{wallet:p.wallet,rounds:{},days:{},counts:{},total:0,count:0})
  const u=users.get(p.wallet);u.count++
  if(!u.counts[day])u.counts[day]=new Set()
  u.counts[day].add(round)
 }
 for(const [r,g] of rounds){
  const day=Math.floor(r*ROUND/DAY)
  const weights=Array.from(g,([w,n])=>[users.get(w),n**.25*bonus(users.get(w),day)])
  const sum=weights.reduce((s,[,v])=>s+v,0)
  for(const [u,v] of weights){
   const points=1000*v/sum
   u.total+=points;u.rounds[r]=points;u.days[day]=(u.days[day]||0)+points
  }
 }
 return {proofs,rounds,users}
}
export function bonus(u,day){
 let n=0
 for(let d=day-7;d<day;d++)if(u?.counts[d]?.size>=6)n++
 return 1+Math.min(.2,n*.03)
}
