(() => {
const by=id=>document.getElementById(id),desk=by('desktop'),panel=by('welcome'),start=by('startKey'),menu=by('startmenu'),task=by('taskKey'),app=by('consoleKey');
const hideMenu=()=>{menu.hidden=true;start.setAttribute('aria-expanded','false')};
start.onclick=()=>{menu.hidden=!menu.hidden;start.setAttribute('aria-expanded',String(!menu.hidden))};
document.addEventListener('click',e=>{if(!start.contains(e.target))hideMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){hideMenu();start.focus()}});
const clock=()=>{by('tray').querySelector('time').textContent=new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}
clock();setInterval(clock,12000)
let audio,on=false;
by('sounds').onclick=()=>{
 on=!on;
 const e=by('sounds'),title=on?'Mute sounds':'Enable sounds';
 e.title=title;e.setAttribute('aria-label',title);e.setAttribute('aria-pressed',String(on))
 e.querySelector('use').setAttribute('href','/TestHash/ui/icons.svg#'+(on?'sound':'mute'))
};
document.addEventListener('click',e=>{
 if(!on||!e.target.closest('button,a')||!window.AudioContext)return;
 audio??=new AudioContext()
 const osc=audio.createOscillator(),gain=audio.createGain()
 osc.type='triangle';osc.frequency.value=530;gain.gain.value=.035;gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.09)
 osc.connect(gain).connect(audio.destination);osc.start();osc.stop(audio.currentTime+.1)
})
function restore(){if(!desk){location.href='/TestHash/';return}panel.hidden=false;task.hidden=false;window.scrollTo(0,0);flag()}
app.onclick=()=>by('console').scrollIntoView()
task.onclick=restore
function flag(){
 const up=desk&&desk.getBoundingClientRect().bottom>innerHeight*.45;
 task.classList.toggle('chosen',!!up&& !panel?.hidden);app.classList.toggle('chosen',!up)
}
window.addEventListener('scroll',flag,{passive:true});flag()
if(desk){
 const bar=by('dragbar')
 let dx=0,dy=0,drag
 function reset(){dx=dy=0;panel.style.removeProperty('--x');panel.style.removeProperty('--y')}
 function max(){
  reset()
  const full=panel.classList.toggle('maxed'),name=full?'restore':'maximize',btn=bar.querySelector('[data-win=maximize]')
  btn.setAttribute('aria-label',full?'Restore':'Maximize');btn.title=btn.getAttribute('aria-label')
  btn.querySelector('use').setAttribute('href','/TestHash/ui/icons.svg#'+name)
 }
 bar.ondblclick=e=>{if(!e.target.closest('button'))max()}
 bar.onpointerdown=e=>{
  if(e.button||e.target.closest('button')||panel.classList.contains('maxed'))return;
  const box=panel.getBoundingClientRect()
  drag={x:e.clientX,y:e.clientY,left:box.left,top:box.top,dx,dy};bar.setPointerCapture(e.pointerId)
 }
 bar.onpointermove=e=>{
  if(!drag)return;
  const limit=(v,min,mx)=>Math.min(mx,Math.max(min,v))
  dx=drag.dx+limit(e.clientX-drag.x,-drag.left,document.documentElement.clientWidth-panel.offsetWidth-drag.left)
  dy=drag.dy+limit(e.clientY-drag.y,-drag.top,innerHeight-80-drag.top)
  panel.style.setProperty('--x',dx+'px');panel.style.setProperty('--y',dy+'px')
 }
 bar.onlostpointercapture=()=>drag=null
 window.addEventListener('resize',reset)
 for(const btn of bar.querySelectorAll('button'))btn.onclick=()=>{
  if(btn.dataset.win==='maximize')return max()
  panel.hidden=true;task.hidden=btn.dataset.win==='close';flag()
 }
 if(window.matchMedia('(max-width: 760px)').matches)app.hidden=false
 by('desktop').querySelector('.shift').onclick=()=>{
  const strip=desk.querySelector('.rigscroll')
  strip.scrollTo({left:strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2?0:strip.scrollLeft+strip.scrollWidth/4,behavior:'smooth'})
 }
 panel.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{if(panel.classList.contains('maxed'))max()}))
}
const address=by('walletInfo')
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-address],#join,#wallets button,#startStop,#bench,[data-demo]')
 if(!button)return
 e.preventDefault();e.stopImmediatePropagation()
 if(button.matches('#startStop,#bench,[data-demo]'))window.archiveNotice()
 else address.showModal()
},true)
by('mineForm')?.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();window.archiveNotice()},true)
address.querySelector('[data-shut]').onclick=()=>address.close()
window.archiveNotice=()=>{
 by('readonlyMessage')?.remove()
 const msg=document.createElement('div')
 msg.id='readonlyMessage';msg.setAttribute('role','status')
 msg.textContent='Read-only snapshot. Mining, benchmarking and transactions are offline.'
 document.body.append(msg);setTimeout(()=>msg.remove(),4200)
}
const lookup=by('lookupForm')
if(lookup){
 const result=by('historyResult')
 lookup.onsubmit=async e=>{
  e.preventDefault()
  const address=lookup.elements.address.value.trim()
  result.textContent='Reading public records...'
  try{
   const page=await window.archiveRead('/api/board?find='+address)
   const rank=page.list.find(row=>row[1]===address)
   const payments=await fetch('/TestHash/data/claims.json').then(r=>r.json())
   const rows=payments.filter(r=>r[1]===address)
   const total=rows.reduce((sum,r)=>sum+BigInt(r[2]),0n)
   result.textContent=(rank?'Rank #'+rank[0]:'Not in the ranking')+' / '+rows.length+' saved payouts / '+(Number(total)/1e9).toFixed(9)+' SOL'
   for(const [when,,lamports,signature] of rows){
    const item=document.createElement('a')
    item.href='https://explorer.solana.com/tx/'+signature;item.target='_blank';item.rel='noopener'
    item.textContent=new Date(when*1000).toISOString().slice(0,16).replace('T',' ')+' UTC / '+(Number(lamports)/1e9).toFixed(9)+' SOL'
    result.append(item)
   }
  }catch{result.textContent='Could not read the saved records. Please retry.'}
 }
}
address.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const term=by('walletSearch').value.trim()
 address.close()
 if(document.documentElement.dataset.at==='ranking'){
   by('find').value=term
   by('find').dispatchEvent(new Event('input',{bubbles:true}))
   by('find').scrollIntoView({block:'center'})
 }else location.assign('/TestHash/ranking/#find='+encodeURIComponent(term))
}
const term=new URLSearchParams(location.hash.slice(1)).get('find')
if(term&&by('find'))window.addEventListener('load',()=>{
 by('find').value=term.slice(0,44)
 by('find').dispatchEvent(new Event('input',{bubbles:true}))
})
if(by('machineGrid')){
 const all=[...by('machineGrid').children],filter=by('filterKind')
 const modal=document.createElement('dialog')
 modal.className='shell win';modal.id='detailsBox'
 modal.innerHTML='<div class="winbar"><b></b><button aria-label="Close">×</button></div><div class="inside"><img alt=""><div class="props"></div><div class="keys"><button class="key">Previous</button><button class="key">Next</button></div></div>'
 document.body.append(modal)
 const keys=modal.querySelectorAll('button')
 keys[0].onclick=()=>modal.close()
 let selected=0,pool=all
 filter.onchange=()=>{
  all.forEach(el=>el.hidden=!!filter.value&&el.dataset.rarity!==filter.value)
  pool=all.filter(el=>!el.hidden);by('emptyGrid').hidden=pool.length!==0
 }
 async function show(item){
  selected=pool.indexOf(item)
  const id=item.dataset.model,image=modal.querySelector('img'),props=modal.querySelector('.props')
  image.src=item.querySelector('img').src;image.alt='Machine #'+id
  modal.querySelector('b').textContent='TestHash · Machine #'+id
  props.textContent='Reading parts…'
  if(!modal.open)modal.showModal()
  try{
   const data=await window.archiveRead('/nft/'+id+'.json')
   if(pool[selected]!==item)return
   props.replaceChildren(...data.attributes.map(a=>{
    const line=document.createElement('div'),value=document.createElement('b')
    line.className='prop';line.textContent=a.trait_type;value.textContent=a.value;line.append(value);return line
   }))
  }catch{props.textContent='Could not read this record. Try again.'}
 }
 all.forEach(item=>item.onclick=()=>show(item))
 keys[1].onclick=()=>show(pool[(selected+pool.length-1)%pool.length])
 keys[2].onclick=()=>show(pool[(selected+1)%pool.length])
}
})()

