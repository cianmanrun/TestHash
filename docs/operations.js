// All values are public. No wallet signing or fund transfers in this module.
export const POOL='HEcDSL63epBbUX2DC3sQWXxeYA7gTvBXN5vVYyv8AqNN'
export const MINT='2Q8iv73uaYzwYa9zuDtK7KmfSdfdWxyb32AVWx1ppump'
export const MAIN=typeof window==='undefined'?'https://api.mainnet-beta.solana.com':'https://solana-rpc.publicnode.com'
export const DATA='https://raw.githubusercontent.com/cianmanrun/TestHash/verified-ledger/'
export const SOL='So11111111111111111111111111111111111111112'
export const MIN=1000000
export const EXCLUDED=new Set([POOL,'6PCcvDQ12eSgeX8uCNj4M62ixNnzSazHCiN5LfDMJ3aN','44hq9KPJzxYF2k1KwKAwvrkdSsCRx5k9mrELTcU7FV5x','FVir6qRv2SMwLzFiMcHh2dRMCyi7FUdWtB3Tt2MUMBFf'])
export const sol=n=>Number.isSafeInteger(n)?(n/1e9).toLocaleString('en-US',{maximumFractionDigits:9})+' SOL':'Unavailable'
export async function read(method,params){
 if(!['getTransaction','getAccountInfo','getMultipleAccounts','getTokenAccountsByOwner','getBalance','getSignaturesForAddress'].includes(method))throw Error('Unsupported read')
 const r=await fetch(MAIN,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('Mainnet HTTP '+r.status)
 const j=await r.json()
 if(j.error||!j.result)throw Error('Mainnet read failed')
 return j.result
}
export function asset(v){
 if(v?.owner!=='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'||v.data?.parsed?.type!=='mint')throw Error('Unexpected token program')
 const m=v.data.parsed.info
 if(m.decimals!==6||!m.isInitialized||!/^\d+$/.test(m.supply))throw Error('Bad mint')
 const balance=BigInt(m.supply),initial=1000000000000000n
 return {supply:m.supply,decimals:m.decimals,removed:m.mintAuthority===null&&balance<=initial?String(initial-balance):null}
}
export function pairFor(rows,mint){
 return rows.filter(p=>p.chainId==='solana'&&p.baseToken?.address===mint&&p.quoteToken?.address===SOL&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.pairAddress)&&Number(p.priceUsd)>0)
 .sort((a,b)=>(b.liquidity?.usd??0)-(a.liquidity?.usd??0)||(b.volume?.h24??0)-(a.volume?.h24??0))[0]
}
export async function market(mint){
 const r=await fetch('https://api.dexscreener.com/token-pairs/v1/solana/'+mint,{signal:AbortSignal.timeout(7500)})
 if(!r.ok)throw Error('Market unavailable')
 const p=pairFor(await r.json(),mint)
 if(!p)throw Error('No SOL pair')
 return {pair:p.pairAddress,price:Number(p.priceUsd),cap:p.marketCap??null,vol:p.volume?.h24??null,dex:p.dexId,change:p.priceChange?.h24??null}
}
export async function chain(){
 const result=await read('getMultipleAccounts',[[MINT,POOL],{commitment:'finalized',encoding:'jsonParsed'}])
 const [m,p]=result.value
 if(p&&(p.owner!=='11111111111111111111111111111111'||p.executable||p.space!==0))throw Error('Unexpected reserve account')
 return {balance:p?.lamports??0,slot:result.context.slot,...asset(m)}
}
// A non-binding preview from an already allocated miner reserve. Never count
// the proposed upstream 80% fee split a second time or spend rounding dust.
export function estimate(balance,users,day){
 if(!Number.isSafeInteger(balance)||balance<0)throw Error('Invalid reserve')
 const budget=Math.floor(balance/3)
 const rows=[...users.values()].filter(u=>!EXCLUDED.has(u.wallet)&&u.days[day]>0).map(u=>({wallet:u.wallet,points:u.days[day]}))
 const total=rows.reduce((sum,u)=>sum+u.points,0)
 let allocated=0
 for(const u of rows){
  const share=Math.floor(budget*(u.points/total))
  u.lamports=share>=MIN?share:0
  allocated+=u.lamports
 }
 if(!Number.isSafeInteger(allocated)||allocated>budget)throw Error('Budget exceeded')
 return {day,balance,budget,allocated,carry:balance-allocated,rows:rows.sort((a,b)=>b.points-a.points||a.wallet.localeCompare(b.wallet))}
}
