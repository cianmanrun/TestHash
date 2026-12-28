export const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s))
export const text=(id,value)=>{if($(id))$(id).textContent=value}
export const show=(id,yes)=>{if($(id))$(id).hidden=!yes}
export const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
export const short=s=>s.slice(0,5)+'…'+s.slice(-5)
export const utc=t=>new Date(t*1000).toISOString().slice(5,19).replace('T',' ')+' UTC'
export const now=()=>Math.floor(Date.now()/1000)
export const speed=n=>n>=1e6?fmt(n/1e6)+' MH/s':n>=1e3?fmt(n/1e3)+' kH/s':fmt(n)+' H/s'
export const el=(tag,s)=>{const n=document.createElement(tag);n.textContent=s;return n}
export function link(s,url){const a=el('a',s);a.href=url;return a}
export function row(...cells){
 const tr=el('tr','')
 for(const c of cells){const td=el('td','');td.append(c);tr.append(td)}
 return tr
}
export function table(id,rows,empty){
 if(!$(id))return
 if(!rows.length){const tr=row(empty);tr.firstChild.colSpan=5;rows.push(tr)}
 $(id).replaceChildren(...rows)
}
export const get=(k,empty)=>{try{return JSON.parse(localStorage.getItem('testhash.1.'+k))??empty}catch{return empty}}
export const save=(k,v)=>{try{localStorage.setItem('testhash.1.'+k,JSON.stringify(v))}catch{text('mineStatus','Storage blocked. Export before leaving.')}}
export const explorer=s=>link('Explorer ↗','https://explorer.solana.com/tx/'+s+'?cluster=testnet')
export const addressLink=w=>link(short(w),'/TestHash/profile/?wallet='+w)
export const mode=document.documentElement.dataset.at
export async function copy(b,s){const old=b.textContent;try{await navigator.clipboard.writeText(s);b.textContent='Copied'}catch{b.textContent='Select text to copy'}setTimeout(()=>b.textContent=old,1600)}
export const receiptRow=p=>row(utc(p.time),addressLink(p.wallet),link(short(p.hash),'/TestHash/how/?sig='+p.sig+'#verify'),explorer(p.sig))
export function graph(id,list){
 const d=$(id);if(!d)return
 if(!list.length){d.textContent='No verified activity in this period.';return}
 const max=Math.max(...list.map(x=>x[1]),.001)
 const bars=el('div','');bars.className='timeline'
 const desc=el('small','')
 for(const [s,v] of list){
  const a=el('button','');a.style.height=Math.max(v?3:1,v/max*100)+'%'
  a.title=s+' · '+fmt(v);a.setAttribute('aria-label',a.title)
  a.onpointerenter=a.onfocus=a.onclick=()=>desc.textContent=a.title
  desc.textContent=a.title;bars.append(a)
 }
 d.replaceChildren(bars,desc)
}
