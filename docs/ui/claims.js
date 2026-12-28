import {head, rpc, receiptTx, DAY, hex, INDEX,PROGRAM} from '../protocol.js'
import {user,openWallet} from './live.js'
import {$,text,now,explorer} from './common.js'
import {MINT,POOL,EXCLUDED} from '../operations.js'
const FIRST=20816
const W=window.solanaWeb3
const day=()=>Math.floor(now()/DAY)
const memo=d=>'TestHash/claim/1/'+d+'/'+MINT+'/'+POOL
const button=$('claimGo')
let busy=false
function label(){
 if(busy)return
 const eligible=day()>=FIRST
 button.disabled=!eligible||EXCLUDED.has(user.key)||document.documentElement.dataset.publicMint!==MINT
 text('claimGo',!eligible?'Opens Dec 29 · 00:00 UTC':EXCLUDED.has(user.key)?'Excluded address':user.connected?'Confirm payout address':'Connect wallet')
}
function progress(msg,sig){
 text('claimSays',msg)
 if(sig)$('claimSays').append(' ',explorer(sig))
}
async function register(){
 if(busy||button.disabled)return
 if(!user.connected)return openWallet()
 const {connected:wallet,key}=user,d=day()
 if(!wallet.supportsTestnet)return progress('Select a Testnet-compatible account.')
 if(!key||EXCLUDED.has(key)||d<FIRST||document.documentElement.dataset.publicMint!==MINT)return
 busy=true;button.disabled=true
 try{
  progress('Checking Testnet and wallet…')
  const h=await head()
  const stamp=await rpc('getBlockTime',[h.slot])
  if(Math.floor(stamp/DAY)!==d||now()%DAY>DAY-60)throw Error('UTC rollover. Wait for the next day.')
  const tx=receiptTx(key,h.blockhash,[],memo(d))
  const msg=tx.message.serialize()
  const b64=bytes=>btoa(String.fromCharCode(...bytes))
  const [fee,balance]=await Promise.all([rpc('getFeeForMessage',[b64(msg),{commitment:'confirmed'}]),rpc('getBalance',[key])])
  if(!fee.value||balance.value<fee.value)throw Error('Free Testnet SOL is required to sign a memo. No mainnet deposit is needed.')
  if(user.connected!==wallet||user.key!==key)throw Error('Wallet changed.')
  if(!confirm(['Register for '+new Date(d*DAY*1000).toISOString().slice(0,10)+' UTC?', 'Any eligible SOL goes to this SAME address on mainnet:',key,'Confirm you control this key on mainnet.','Only a public Testnet memo will be signed.','Fee: '+fee.value+' test lamports. No mainnet spending.'].join('\n')))return progress('Canceled. Nothing sent.')
  const raw=await wallet.sign(tx)
  const signed=W.VersionedTransaction.deserialize(raw)
  if(hex(signed.message.serialize())!==hex(msg)||user.connected!==wallet||key!==user.key||day()!==d||document.documentElement.dataset.publicMint!==MINT)throw Error('Changed or expired. Nothing sent.')
  const sig=await rpc('sendTransaction',[b64(raw),{encoding:'base64',preflightCommitment:'confirmed',maxRetries:2}])
  progress('Submitted. Waiting for Testnet finality.',sig)
  for(let i=0;i<18;i++){
   await new Promise(r=>setTimeout(r,2600))
   if(user.key!==key)return
   const tx=await rpc('getTransaction',[sig,{commitment:'finalized',encoding:'jsonParsed',maxSupportedTransactionVersion:0}])
   if(!tx)continue
   const m=tx.transaction.message
   if(tx.meta.err||m.accountKeys[0].pubkey!==key||m.accountKeys[2]?.pubkey!==INDEX||m.instructions[0]?.programId!==PROGRAM||m.instructions[0]?.parsed!==memo(d)||Math.floor(tx.blockTime/DAY)!==d)throw Error('Registration failed. Check the transaction and UTC day.')
   progress('Address confirmed for this UTC day. Publish mining proofs with the same wallet.',sig)
   return
  }
  progress('Finality pending. Check Explorer before retrying.',sig)
 }catch(e){progress(e.message)}
 finally{busy=false;label()}
}
button.removeAttribute('data-address')
button.onclick=register
document.addEventListener('account',()=>{progress('');label()})
document.addEventListener('mint-ready',label)
setInterval(label,15000)
label()
