import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as W from '@solana/web3.js'
import {GENESIS,INDEX,PROGRAM,receiptTx,score,bonus,check,decode,BITS,challenge} from '../docs/protocol.js'
import {Worker} from 'node:worker_threads'
globalThis.solanaWeb3=W

test('score by round, deduplicate work, preserve one pool',()=>{
 const r=(wallet,hash)=>({time:86400,hash,slot:1,sig:'s',wallet})
 const z=score([r('A','a'),r('A','a'),...Array.from({length:16},(_,i)=>r('B',String(i)))])
 assert.equal(z.proofs.length,17)
 assert.equal(z.users.get('B').total,1000*2/3)
 assert.equal(z.users.get('A').total,1000/3)
})
test('only earlier UTC days with six rounds qualify, capped at 20%',()=>{
 const u={counts:{}}
 for(let i=0;i<8;i++)u.counts[i]=new Set([1,2,3,4,5,6])
 assert.equal(bonus(u,0),1);assert.equal(bonus(u,1),1.03);assert.equal(bonus(u,7),1.2)
 assert.equal(bonus(u,16),1)
})
test('validate a real worker proof independently and roundtrip an isolated signed memo',async()=>{
 const pair=W.Keypair.generate(),wallet=pair.publicKey.toString()
 const w=new Worker(new URL('../docs/worker.js',import.meta.url))
 const seed=await challenge(GENESIS)
 const nonce=await new Promise((resolve,reject)=>{
  const t=setTimeout(()=>{w.terminate();reject(Error('timeout'))},45000)
  w.on('error',reject)
  w.on('message',data=>{
   if(data.ready)w.postMessage({id:1,challenge:seed,miner:pair.publicKey.toBytes(),bits:BITS})
   if(data.nonce){clearTimeout(t);w.terminate();resolve(data.nonce)}
  })
 })
 const buf=Buffer.alloc(8);buf.writeBigUInt64LE(BigInt(nonce))
 const sha=b=>createHash('sha256').update(b).digest()
 const expected=sha(sha(Buffer.concat([sha('TestHash/v1/'+GENESIS),pair.publicKey.toBuffer(),buf])))
 const p={nonce,wallet,blockhash:GENESIS,bits:BITS}
 assert.equal(await check(p),expected.toString('hex'))
 assert.ok(Math.clz32(expected.readUInt32BE())>=BITS)
 await assert.rejects(check({...p,hash:'altered'}))
 await assert.rejects(check({...p,nonce:'18446744073709551616'}))
 const tx=receiptTx(wallet,GENESIS,[nonce]);tx.sign([pair])
 const raw=W.VersionedTransaction.deserialize(tx.serialize())
 assert.equal(raw.message.instructions.length,1)
 const keys=raw.message.accountKeys.map((k,i)=>({pubkey:k.toString(),signer:i===0,writable:i===0}))
 assert.deepEqual(keys.map(k=>k.pubkey),[wallet,PROGRAM,INDEX])
 const memo=Buffer.from(raw.message.compiledInstructions[0].data).toString()
 const sample={slot:1,blockTime:1,meta:{err:null},transaction:{signatures:['fixture'],message:{recentBlockhash:GENESIS,accountKeys:keys,instructions:[{programId:PROGRAM,parsed:memo}]}}}
 assert.equal((await decode(sample,'fixture'))[0].hash,expected.toString('hex'))
 await assert.rejects(decode(sample,'other'))
 sample.transaction.message.instructions[0].parsed+=','+nonce
 await assert.rejects(decode(sample,'fixture'))
})
