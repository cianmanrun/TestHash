// One public record. This module never receives GitHub credentials or trusts a remote URL.
import {short,text} from './common.js'
const endpoint='https://raw.githubusercontent.com/cianmanrun/TestHash/token-config/token.json'
let revision=0,running=false,timer,delay=30000,mint=null
const labels=document.querySelectorAll('[data-ca]')
function render(config){
 if(config?.project!=='TestHash'||!Number.isSafeInteger(config.revision)||config.revision<=revision)return
 if(config.mint!==null){
  if(typeof config.mint!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(config.mint))throw Error('Invalid address')
  if(new window.solanaWeb3.PublicKey(config.mint).toBase58()!==config.mint)throw Error('Invalid mint')
 }
 revision=config.revision;mint=config.mint
 document.documentElement.dataset.tokenRevision=revision
 for(const b of labels){
  b.disabled=!mint
  b.textContent=mint?'CA '+short(mint)+' ⧉':'CA  TBA'
  b.title=mint?'Click to copy '+mint:'Contract address not announced'
  b.setAttribute('aria-label',b.title)
  b.onclick=async()=>{
   const value=mint
   if(!value)return
   try{
    await navigator.clipboard.writeText(value)
    if(mint!==value)return
    b.textContent='CA copied'
    setTimeout(()=>{if(mint===value)b.textContent='CA '+short(value)+' ⧉'},1200)
   }catch{window.prompt('Copy the contract address',value)}
  }
 }
 for(const a of document.querySelectorAll('[data-pump]'))a.href=mint?'https://pump.fun/coin/'+mint:'https://pump.fun/'
 for(const n of document.querySelectorAll('[data-mint]'))n.textContent=mint||'TBA'
 for(const n of document.querySelectorAll('[data-launch-note]'))n.textContent=mint?'Scores are on Testnet. See Payouts for daily registration and reserve limits.':'No mainnet token, NFT sale or funded payout pool is active.'
 text('yMint',mint||'TBA')
 document.documentElement.dataset.publicMint=mint||''
 document.dispatchEvent(new Event('mint-ready'))
}

const source='https://api.github.com/repos/cianmanrun/TestHash/contents/token.json?ref=token-config'
const topic='https://ntfy.sh/th-cfg-cianmanrun-81a79a358344427ea1a0790f6f03e385'
let stream,lastHint=0,rerun=false,queued,lastDirect=0
const key='TestHash.ca.v1'
function cached(){
 try{
  const rec=JSON.parse(sessionStorage.getItem(key))
  if(rec&&Date.now()>=rec.at&&Date.now()-rec.at<60000){render(rec.data);return revision>0}
 }catch{}
 return false
}
async function read(fast=false){
 clearTimeout(timer)
 if(document.hidden)return
 if(running){rerun=rerun||fast;return}
 running=true
 const controller=AbortSignal.timeout(6000)
 try{
  if(fast)lastDirect=Date.now()
  const url=fast?source+'&t='+Date.now():endpoint
  const headers=fast?{Accept:'application/vnd.github.raw+json'}:{}
  const r=await fetch(url,{headers,credentials:'omit',cache:'no-store',signal:controller})
  if(!r.ok)throw Error('Configuration unavailable')
  const data=await r.json()
  render(data)
  if(fast&&data.revision===revision){
   try{sessionStorage.setItem(key,JSON.stringify({data,at:Date.now()}))}catch{}
  }
  delay=30000
 }catch{delay=revision?30000:6000;if(!revision&&fast)setTimeout(()=>read(false),150)}
 finally{
  running=false
  if(rerun){rerun=false;return read(true)}
  if(!document.hidden)timer=setTimeout(()=>read(Date.now()-lastDirect>=80000),delay)
 }
}
let retryStream,backoff=15000
function subscribe(){
 if(!labels.length||document.hidden)return
 // Public, untrusted invalidation signal. Neither mint nor URL is taken from it.
 stream=new EventSource(topic+'/sse')
 stream.onopen=()=>{backoff=15000}
 stream.onerror=()=>{
  stream.close()
  clearTimeout(retryStream)
  retryStream=setTimeout(subscribe,backoff)
  backoff=Math.min(300000,backoff*2)
 }
 stream.onmessage=evt=>{
  try{
   const hint=JSON.parse(evt.data)
   if(hint.message!=='invalidate-v1')return
   if(Date.now()-lastHint<4000){
    clearTimeout(queued)
    queued=setTimeout(()=>{lastHint=Date.now();read(true)},4100)
    return
   }
   lastHint=Date.now()
   read(true)
  }catch{}
 }
}
function suspend(){
 stream?.close()
 clearTimeout(queued);clearTimeout(timer);clearTimeout(retryStream)
}
function activate(event){
 suspend()
 if(document.hidden)return
 // Only the desktop shows the CA and trading link. Other routes poll without opening a stream.
 if(labels.length)retryStream=setTimeout(subscribe,650)
 if(!event&&cached()){lastDirect=Date.now();read(false)}
 else read(true)
}
window.addEventListener('online',activate)
window.addEventListener('pagehide',suspend)
window.addEventListener('pageshow',e=>{if(e.persisted)activate(e)})
document.addEventListener('visibilitychange',activate)
activate()
