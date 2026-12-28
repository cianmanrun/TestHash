import {test} from 'node:test'
import assert from 'node:assert/strict'
import {estimate,asset,pairFor,MIN,POOL,MINT,SOL,read} from '../docs/operations.js'
test('No transfers are permitted by the mainnet reader',async()=>{
 await assert.rejects(read('sendTransaction',[]),/Unsupported/)
})
test('Reserve excludes itself, never distributes dust or more than one third',()=>{
 const users=new Map([['a',{wallet:'a',days:{1:19}}],['b',{wallet:'b',days:{1:1}}],[POOL,{wallet:POOL,days:{1:900}}]])
 const e=estimate(30000002,users,1)
 assert.equal(e.budget,10000000)
 assert.equal(e.allocated,9500000)
 assert.equal(e.rows.length,2);assert.equal(e.rows[1].lamports,0)
 assert.equal(e.carry+e.allocated,e.balance)
 assert.equal(estimate(10000000,users,2).allocated,0)
 assert.equal(estimate(0,users,1).allocated,0)
 assert.throws(()=>estimate(-1,users,1))
 for(let i=0;i<200;i++){
  const v=estimate(i*MIN+1,users,1)
  assert.ok(v.allocated<=v.budget&&v.allocated+v.carry===v.balance)
 }
})
test('Only the exact Solana mint quoted in SOL may drive market data',()=>{
 const p={baseToken:{address:MINT},quoteToken:{address:SOL},chainId:'solana',pairAddress:POOL,priceUsd:'0.0001001'}
 assert.equal(pairFor([{...p,chainId:'wrong'},{...p,baseToken:{address:POOL}},p],MINT),p)
 assert.equal(pairFor([{...p,quoteToken:{address:POOL}}],MINT),undefined)
})
test('Token-2022 supply and fixed-supply delta are integer atomic units',()=>{
 const info={isInitialized:true,supply:'966348753776808',mintAuthority:null,decimals:6}
 const mint={owner:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',data:{parsed:{type:'mint',info}}}
 assert.equal(asset(mint).removed,'33651246223192')
 info.mintAuthority=POOL
 assert.equal(asset(mint).removed,null)
 info.decimals=8
 assert.throws(()=>asset(mint))
})
