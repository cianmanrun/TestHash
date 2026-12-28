import {findWallets,connect} from '../wallets.js'
import {validKey} from '../protocol.js'
import {$,text,el,get,save,short,all} from './common.js'
const dialog=$('walletInfo')
export const user={key:get('wallet',''),connected:null}
let choices=[]
export function openWallet(){text('feedback','');$('walletSearch').value=user.key;walletList();dialog.showModal()}
function updateKeys(){
 const label=user.connected?short(user.key):'Connect wallet'
 text('join',label)
 for(const b of all('[data-address]')){
  if(b.closest('#tray'))continue
  const last=b.lastChild
  if(last?.nodeType===3)last.nodeValue=' '+label
 }
 if($('payout'))$('payout').value=user.key
 walletList();document.dispatchEvent(new Event('account'))
}
export function setKey(w){
 if(w&&!validKey(w))throw Error('Use a valid Solana wallet address.')
 if(user.connected&&user.connected.key.toString()!==w){user.connected.leave();user.connected=null}
 user.key=w;save('wallet',w);updateKeys()
}
function walletList(){
 const list=$('choices')
 list.replaceChildren()
 if(user.connected){
  const out=el('button','Disconnect '+user.connected.name+' · '+short(user.key));out.className='key'
  out.onclick=async()=>{const previous=user.connected;user.connected=null;setKey('');await previous.close().catch(()=>{});text('feedback','Disconnected.')}
  list.append(out)
 }else if(!choices.length)list.append(el('p','No Solana wallet detected. Use a Wallet Standard extension, or paste a public address below.'))
 else for(const wallet of choices){
  const b=el('button',wallet.name);b.className='key'
  if(/^data:image\/(png|svg\+xml|webp|jpeg)[;,]/i.test(wallet.icon)){
   const icon=new Image(24,24);icon.alt='';icon.src=wallet.icon;b.prepend(icon)
  }
  b.onclick=async()=>{
   b.disabled=true;text('feedback','Approve connection in '+wallet.name+'.')
   try{
    let c;c=await connect(window.solanaWeb3,wallet,{onChange:w=>{if(user.connected===c&&w!==user.key){c.leave();user.connected=null;setKey('')}}})
    if(!c)throw Error('No account selected.')
    if(!dialog.open){c.leave();return}
    user.connected=c;setKey(c.key.toString());dialog.close()
   }catch(e){text('feedback','Connection canceled or failed. '+e.message)}finally{b.disabled=false}
  }
  list.append(b)
 }
}
findWallets(items=>{choices=items;walletList()})
document.addEventListener('click',e=>{if(e.target.closest('[data-address],#join'))openWallet()})
dialog.querySelector('[data-shut]').onclick=()=>dialog.close()
$('manual').onsubmit=e=>{e.preventDefault();try{setKey($('walletSearch').value.trim());dialog.close()}catch(e){text('feedback',e.message)}}
updateKeys()
if($('sheet')){
 Promise.all([import('./console.js'),import('./network.js'),import('./panels.js'),import('./reserve.js')]).catch(e=>{
  text('connection','Could not initialize console. Reload to retry.');console.error(e)
 })
}
