import {$,all,text,show,fmt,copy,mode,speed,explorer} from './common.js'
import {INDEX,PROGRAM,fetchReceipt,check} from '../protocol.js'
const info={burn:'Proposed: a burn would qualify for seven days. The calculator does not destroy tokens.',nft:'The collection is a design catalog. No NFT boost is active.',days:'Six qualifying rounds on a UTC day add 3% during the next week, up to 20%.',hold:'The proposed holding rule is inactive. You do not need any mainnet tokens.'}
for(const b of all('[data-boost]'))b.onclick=()=>{
 const open=b.getAttribute('aria-expanded')!=='true'
 for(const a of all('[data-boost]'))a.setAttribute('aria-expanded',String(a===b&&open))
 show('boostMore',open);text('boostMore',info[b.dataset.boost])
}
for(const id of 'xBurn xBlock myDue myPaid myPower have claimDue inPot pays myWorth sPaid sBurned sBack sBlocks aCap aHold aHolders aSupply aWhere aFull aGone aShare aCounting aBurners aPaid aPaidTo aPot aOwed aSpent '.split(' '))text(id,'Inactive')
for(const a of all('[data-page=analytics] dd'))if(a.textContent.trim()==='–')a.textContent='N/A'
for(const a of all('[data-page=analytics] .curve'))if(!a.children.length)a.textContent='No records available.'
text('yFuel','Testnet');text('yHelped',INDEX);text('yProgram',PROGRAM)
text('claimGo','Review proposed rules');$('claimGo').removeAttribute('data-address')
$('claimGo').onclick=()=>location.assign('/TestHash/whitepaper/#money')
text('many','0 listings');text('noLots','No marketplace contract is active. Explore the catalog below.');show('noLots',true)
text('noOwn','No TestHash machines issued.');show('noOwn',true);show('toMarket',true)
text('mintNote','Planned mint · pricing preview only');text('mintGo','Minting inactive')
for(const id of ['payTokens','paySol'])$(id).onclick=()=>{
 for(const name of ['payTokens','paySol'])$(name).setAttribute('aria-pressed',String(id===name))
 text('payNote',id==='payTokens'?'Proposed cost per mint: 50,000 tokens.':'Proposed SOL route: buy the 50,000 tokens first. Live quotes require a verified market.')
}
$('payTokens').click()
show('get',true);$('get').onclick=()=>location.assign('/TestHash/whitepaper/#burning')
$('burnForm').onsubmit=e=>{
 e.preventDefault();const input=$('amount').value.trim(),n=Number(input.replaceAll(',',''))
 text('burnStatus',/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(input)&&Number.isSafeInteger(n)&&n>0?fmt(n**.75)+' weight units · proposal only. No tokens moved.':'Use a positive whole number of tokens.')
}
text('cmd','node miner.mjs YOUR_PUBLIC_SOLANA_ADDRESS')
text('prompt','Review the TestHash miner.mjs file. Run one short local CPU batch for my public address after I approve. Verify the resulting JSON locally. Do not use wallet keys or sign anything.')
for(const b of all('[data-copies]'))b.onclick=()=>copy(b,$(b.dataset.copies).textContent)
async function verify(){
 text('verdict','Checking Testnet…')
 try{
  const sig=$('signature').value.trim(),rows=await fetchReceipt(sig)
  text('verdict',rows.length+' valid proofs · finalized slot '+rows[0].slot+' · '+rows[0].wallet+' ')
  $('verdict').append(explorer(sig))
 }catch(e){text('verdict',e.message)}
}
$('verifyForm').onsubmit=e=>{e.preventDefault();verify()}
const sig=new URLSearchParams(location.search).get('sig')
if(sig&&mode==='how'){$('signature').value=sig;verify()}
$('upload').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 const f=$('file').files[0];if(!f)return
 try{
  if(f.size>1000000)throw Error('File too large.')
  const ps=JSON.parse(await f.text())
  if(!Array.isArray(ps)||!ps.length||ps.length>500)throw Error('Expected 1–500 proofs.')
  const seen=new Set()
  for(const p of ps){const h=await check(p);if(seen.has(h))throw Error('Duplicate proof.');seen.add(h)}
  text('verdict',ps.length+' valid local proofs. Publication and timestamps not checked.')
 }catch(e){text('verdict','Verification failed. '+e.message)}
 $('file').value=''
}
function bench(id){
 return new Promise(resolve=>{
  const w=new Worker('/TestHash/worker.js',{type:'module'})
  const finish=v=>{clearTimeout(timer);w.terminate();resolve(v)}
  const timer=setTimeout(()=>finish(0),6000)
  w.onmessage=({data})=>{if(data.ready)w.postMessage({bench:id});if(data.bench)finish(data.rate)}
  w.onerror=()=>finish(0)
 })
}
$('bench').onclick=async()=>{
 $('bench').disabled=true;text('bench','Measuring CPU…')
 try{
  const a=await bench('plain'),b=await bench('fast')
  for(const [id,n] of [['Plain',a],['Fast',b]]){
   text('rate'+id,n?speed(n):'Unavailable')
   $('bar'+id).style.width=(100*n/Math.max(a,b,1))+'%'
  }
 }finally{$('bench').disabled=false;text('bench','Test the speed')}
}
text('rateGpu',navigator.gpu?'In miner':'Unavailable')
