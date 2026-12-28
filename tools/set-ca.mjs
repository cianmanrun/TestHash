// Maintainer only. Authentication stays in GitHub CLI or the local git credential helper.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,rmSync} from 'node:fs'
import {PublicKey} from '@solana/web3.js'
const arg=process.argv[2],branch='token-config',repo='cianmanrun/TestHash'
if(!arg||!(arg==='TBA'||(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(arg)&&new PublicKey(arg).toBase58()===arg))){
 throw Error('Usage: node tools/set-ca.mjs PUBLIC_MINT_OR_TBA')
}
const run=(name,args,input)=>execFileSync(name,args,{encoding:'utf8',input}).trim()
const git=(...args)=>run('git',args)
const origin='https://github.com/'+repo+'.git'
const api='repos/'+repo+'/contents/token.json'
const state=git('rev-parse','--git-path','testhash-token-state.json')
let current=null
if(!process.argv.includes('--init')){
 try{current=JSON.parse(readFileSync(state,'utf8'))}
 catch{current=JSON.parse(run('gh',['api',api+'?ref='+branch]))}
}
const previous=current?JSON.parse(Buffer.from(current.content,'base64').toString()):null
const config={project:'TestHash',mint:arg==='TBA'?null:arg,revision:(previous?.revision||0)+1}
const data=JSON.stringify(config)+'\n'
if(!current){
 if(arg!=='TBA'||git('ls-remote','--heads',origin,branch))throw Error('Initialization requires an empty branch and TBA.')
 const blob=run('git',['hash-object','-w','--stdin'],data)
 const tree=run('git',['mktree'],'100644 blob '+blob+'\ttoken.json\n')
 const commit=git('commit-tree',tree,'-m','Initialize the TestHash public token configuration')
 git('push',origin,commit+':refs/heads/'+branch)
}else{
 const request={message:'Update TestHash public mint, revision '+config.revision,branch,sha:current.sha,content:Buffer.from(data).toString('base64')}
 let result
 try{
  result=JSON.parse(run('gh',['api',api,'--method','PUT','--input','-'],JSON.stringify(request)))
 }catch(e){
  rmSync(state,{force:true})
  throw Error('Write not confirmed. Check the current remote revision before retrying.')
 }
 writeFileSync(state,JSON.stringify({sha:result.content.sha,content:request.content}))
 console.log('Config commit',result.commit.sha)
}
console.log('Published',data)
// Announce invalidation only. No data, address, credential or wallet is sent to the event relay.
const start=Date.now()
async function invalidate(){
 for(let i=0;i<3;i++){
  try{
   const r=await fetch('https://ntfy.sh/th-cfg-cianmanrun-81a79a358344427ea1a0790f6f03e385',{
    method:'POST',body:'invalidate-v1',headers:{Cache:'no',Firebase:'no'},signal:AbortSignal.timeout(5500)
   })
   if(r.ok)return true
   console.warn('Status relay HTTP',r.status,(await r.text()).slice(0,165))
   if(r.status<500&&r.status!==408)break
  }catch(e){console.warn('Signal interrupted',e.message)}
  await new Promise(r=>setTimeout(r,850*(i+1)))
 }
 return false
}
const notify=invalidate()
const url='https://api.github.com/repos/'+repo+'/contents/token.json?ref='+branch
let verified=false
for(let n=0;n<6;n++){
 const r=await fetch(url+'&t='+Date.now(),{headers:{accept:'application/vnd.github.raw+json'},signal:AbortSignal.timeout(6000)})
 if(r.ok&&await r.text()===data){verified=true;console.log('Origin confirmed after',Date.now()-start,'ms');break}
 await new Promise(r=>setTimeout(r,600))
}
const accepted=await notify
console.log('Refresh signal accepted:',accepted)
if(!accepted){console.error('The public write may have succeeded. Wait for automatic readback instead of rewriting.');process.exitCode=2}
if(!verified)throw Error('Configuration is committed, but the public origin is not verified yet.')
