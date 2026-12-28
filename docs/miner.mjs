// Shared by the downloadable CLI build. Uses only Node built-ins.
import {createHash,randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const key=process.argv[2]
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function decode(s){
 if(typeof s!=='string'||s.length>44||s.length<32)throw Error('Expected a Solana public address.')
 let n=0n
 for(const c of s){const v=alphabet.indexOf(c);if(v<0)throw Error('Invalid base58');n=n*58n+BigInt(v)}
 if(n>=1n<<256n)throw Error('Address too large')
 const hex=n.toString(16).padStart(64,'0'),buf=Buffer.from(hex,'hex')
 if(buf.findIndex(x=>x!==0)!==s.match(/^1*/)[0].length)throw Error('Check public address.')
 return buf
}
const pk=decode(key)
async function rpc(method,params=[]){
 const r=await fetch('https://api.testnet.solana.com',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(11000)})
 if(!r.ok)throw Error('Testnet HTTP '+r.status)
 const {result,error}=await r.json()
 if(error)throw Error(error.message)
 return result
}
if(await rpc('getGenesisHash')!=='4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY')throw Error('Wrong network')
const {value:{blockhash}}=await rpc('getLatestBlockhash',[{commitment:'finalized'}])
const hash=x=>createHash('sha256').update(x).digest()
const b=Buffer.concat([hash('TestHash/v1/'+blockhash),pk,randomBytes(8)])
const end=Date.now()+20000,results=[]
console.log('TestHash · one local CPU session · maximum 20 seconds · Ctrl+C stops')
while(Date.now()<end&&results.length<12){
 const h=hash(hash(b))
 if(Math.clz32(h.readUInt32BE())>=21){
  results.push({wallet:key,bits:21,blockhash,nonce:b.readBigUInt64LE(64).toString(),hash:h.toString('hex'),time:Math.floor(Date.now()/1000)})
 }
 b.writeBigUInt64LE(BigInt.asUintN(64,b.readBigUInt64LE(64)+1n),64)
}
const file='TestHash-'+Date.now()+'.json'
if(results.length)writeFileSync(file,JSON.stringify(results,null,2),{flag:'wx'})
console.log(results.length?'Saved '+results.length+' local proofs to '+file:'No proof found in this batch.')
