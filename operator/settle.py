"""Private operator job. Read-only unless a local funding policy is explicitly installed."""
import base64, json, os, time, sqlite3, sys, tempfile
from pathlib import Path
import requests
from solders.pubkey import Pubkey
from solders.transaction import VersionedTransaction
from solders.message import Message
from solders.hash import Hash
from solders.instruction import Instruction
from solders.system_program import TransferParams, transfer
from rewards import DAY, FIRST, FEE, MIN, POOL, MINT, INDEX, MEMO, EXCLUDED, parse_entry, plan

HOME=Path(os.environ['LOCALAPPDATA'])/'TestHash-Pool'
DIR=HOME/'daily'
DB=DIR/'daily.sqlite'
POLICY=DIR/'authorization.json'
STOP=DIR/'PAUSE'
MAIN='https://api.mainnet-beta.solana.com'
TEST='https://api.testnet.solana.com'
GEN={MAIN:'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',TEST:'4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY'}
ANCHOR='61yy4Cip1vYbhJoLSBj8AeFtS5kXrcbYs833KkuUDayTSog4FGBkbUDmHBzn3oygwtRRr6Et33zo5hJVs2VEYXVB'
DEPOSIT='Hp4idpGCxz5yP7Uiax8MQ9nY7EPPozUbgRdkz1swFbAz2C2dCHELZrJmqTHJypVsDmVCnsqjjiF6tKgejZsXUG2'
session=requests.Session()
def require(v,why):
    if not v:raise RuntimeError(why)

def rpc(net,method,*params):
    for attempt in range(3):
        r=session.post(net,json={'id':1,'jsonrpc':'2.0','method':method,'params':list(params)},timeout=12,allow_redirects=False)
        if r.status_code==429 and method!='sendTransaction':
            time.sleep(3*(attempt+1));continue
        require(r.status_code==200,'RPC HTTP error '+str(r.status_code))
        j=r.json()
        require('result' in j,'RPC unavailable '+method)
        return j['result']
    raise RuntimeError('Rate limited')

def head(net):
    require(rpc(net,'getGenesisHash')==GEN[net],'Wrong network')
    slot=rpc(net,'getSlot',{'commitment':'finalized'})
    ts=rpc(net,'getBlockTime',slot)
    require(abs(int(time.time())-ts)<180,'Clock drift or stale RPC')
    return ts,slot

def storage(file):
    db=sqlite3.connect(file,timeout=4)
    db.execute('pragma synchronous=FULL')
    db.executescript("""
    create table if not exists input(sig text primary key,stamp integer,entry text);
    create table if not exists cursors(name text primary key,value text);
    create table if not exists days(day integer primary key,body text not null);
    create table if not exists sent(day integer,wallet text,amount integer,fee integer,sig text unique,raw text,state text,primary key(day,wallet));
    """)
    return db

def pages(net,account,cursor):
    new=[];before={}
    for _ in range(100):
        rows=rpc(net,'getSignaturesForAddress',account,{'commitment':'finalized','limit':500,**before})
        for r in rows:
            if r['signature']==cursor:return new
            require(r['confirmationStatus']=='finalized','Not final')
            new.append(r)
        if len(rows)<500:break
        before={'before':rows[-1]['signature']}
    raise RuntimeError('Missing ledger anchor')

def inputs(db):
    cur=db.execute("select value from cursors where name='input'").fetchone()
    rows=pages(TEST,INDEX,cur[0] if cur else ANCHOR)
    if not cur:
        t=rpc(TEST,'getTransaction',ANCHOR,{'commitment':'finalized','encoding':'base64','maxSupportedTransactionVersion':0})
        require(t and t['blockTime']==1798472009,'Testnet reset')
        rows.append({'signature':ANCHOR,'blockTime':1798472009,'memo':'TestHash/1/','err':None,'slot':t['slot']})
    for r in reversed(rows):
        if not r['err'] and 'TestHash/' in (r.get('memo') or ''):
            sig=r['signature']
            t=rpc(TEST,'getTransaction',sig,{'commitment':'finalized','encoding':'base64','maxSupportedTransactionVersion':0})
            require(t and t['slot']==r['slot'],'Incomplete proof history')
            v=parse_entry(t,sig,r['blockTime'])
            if v:db.execute('insert or ignore into input values(?,?,?)',(sig,v[0],json.dumps(v)))
            time.sleep(.32)
        db.execute("insert or replace into cursors values('input',?)",(r['signature'],))
        db.commit()

def entries(db,day):
    return [json.loads(q[0]) for q in db.execute('select entry from input where stamp>=? and stamp<?',((day-7)*DAY,(day+1)*DAY))]

def reserve():
    a=rpc(MAIN,'getAccountInfo',POOL,{'encoding':'base64','commitment':'finalized'})['value']
    require(a and a['owner']=='11111111111111111111111111111111' and a['space']==0,'Unexpected reserve account')
    return a['lamports']

def authorize():
    if not POLICY.exists() or STOP.exists():return 0
    a=json.loads(POLICY.read_text('utf8'))
    require(a['pool']==POOL and a['mint']==MINT and a['first']==FIRST and a['fraction']=='1/3' and a['minimum']==MIN,'Wrong policy')
    require(a['scope']=='initial' and a['maxLamports']==149988640,'Invalid authorization')
    return 149988640

def remaining(db,cap):
    spent=db.execute('select coalesce(sum(amount+fee),0) from sent').fetchone()[0]
    require(spent<=cap,'Authorization exhausted')
    return cap-spent

def history(db):
    # A missing DB or an unexpected outgoing signature stops new sends.
    known={s[0] for s in db.execute('select sig from sent')}
    for row in pages(MAIN,POOL,DEPOSIT):
        if row['signature'] in known:continue
        t=rpc(MAIN,'getTransaction',row['signature'],{'commitment':'finalized','encoding':'jsonParsed','maxSupportedTransactionVersion':0})
        require(t,'Unreadable reserve transaction')
        keys=t['transaction']['message']['accountKeys']
        idx=next(i for i,k in enumerate(keys) if k['pubkey']==POOL)
        require(not keys[idx]['signer'] and t['meta']['postBalances'][idx]>=t['meta']['preBalances'][idx],'Unknown outgoing transaction')

def build(day,wallet,amount,blockhash):
    addr=Pubkey.from_string(wallet)
    require(wallet not in EXCLUDED and addr.is_on_curve() and amount>=MIN,'Invalid recipient')
    src=Pubkey.from_string(POOL)
    pay=transfer(TransferParams(from_pubkey=src,to_pubkey=addr,lamports=amount))
    memo=Instruction(Pubkey.from_string(MEMO),f'TestHash/reward/1/{day}'.encode(),[])
    return Message.new_with_blockhash([pay,memo],src,Hash.from_string(blockhash))

def record(db,day,w,amount,sig,encoded):
    db.execute('insert into sent values(?,?,?,?,?,?,?)',(day,w,amount,FEE,sig,encoded,'pending'))
    db.commit()

def dispatch(db,day,item,cap):
    """Internal only. No arbitrary transaction input, no signer endpoint."""
    w=item['wallet'];amount=item['amount']
    require(remaining(db,cap)>=amount+FEE,'Insufficient authorized balance')
    require(reserve()>=amount+FEE+890880,'Insufficient reserve')
    info=rpc(MAIN,'getAccountInfo',w,{'commitment':'finalized','encoding':'base64'})['value']
    require(info is None or (info['owner']=='11111111111111111111111111111111' and info['space']==0 and not info['executable']),'Recipient must be a normal wallet')
    block=rpc(MAIN,'getLatestBlockhash',{'commitment':'finalized'})['value']['blockhash']
    msg=build(day,w,amount,block)
    fee=rpc(MAIN,'getFeeForMessage',base64.b64encode(bytes(msg)).decode(),{'commitment':'confirmed'})['value']
    require(fee==FEE and fee==item['fee'],'Fee changed')
    from solders.keypair import Keypair
    import win32crypt
    require(authorize()==cap and int(time.time())//DAY==day+1,'Authorization paused or expired')
    owner=Keypair.from_bytes(win32crypt.CryptUnprotectData((HOME/'owner.dpapi').read_bytes(),None,None,None,1)[1])
    require(str(owner.pubkey())==POOL,'Wrong wallet')
    signed=VersionedTransaction(msg,[owner])
    del owner
    sig=str(signed.signatures[0])
    encoded=base64.b64encode(bytes(signed)).decode()
    sim=rpc(MAIN,'simulateTransaction',encoded,{'sigVerify':True,'encoding':'base64','commitment':'confirmed'})['value']
    require(sim['err'] is None and sim.get('fee',FEE)==FEE,'Simulation failed')
    require(authorize()==cap,'Authorization changed')
    record(db,day,w,amount,sig,encoded)
    answer=rpc(MAIN,'sendTransaction',encoded,{'encoding':'base64','maxRetries':2,'skipPreflight':False,'preflightCommitment':'confirmed'})
    require(answer==sig,'Check signed transaction')

def settle_pending(db):
    for sig,w,amount,fee in db.execute("select sig,wallet,amount,fee from sent where state='pending'").fetchall():
        t=rpc(MAIN,'getTransaction',sig,{'commitment':'finalized','encoding':'jsonParsed','maxSupportedTransactionVersion':0})
        require(t and t['meta']['err'] is None,'Pending or failed transfer requires reconciliation')
        keys=t['transaction']['message']['accountKeys']
        m=t['meta']
        delta={k['pubkey']:m['postBalances'][i]-m['preBalances'][i] for i,k in enumerate(keys)}
        require(delta.get(w)==amount and delta.get(POOL)==-amount-fee and m['fee']==fee,'Settlement delta mismatch')
        db.execute("update sent set state='finalized',raw=NULL where sig=?",(sig,))
        db.commit()

def run(db,enable):
    test_time,test_slot=head(TEST)
    main_time,main_slot=head(MAIN)
    inputs(db)
    day=min(test_time,main_time)//DAY-1
    bal=reserve()
    cap=authorize() if enable else 0
    settle_pending(db)
    history(db)
    if cap:remaining(db,cap)
    report=dict(at=int(time.time()),testSlot=test_slot,mainSlot=main_slot,balance=bal,enabled=bool(cap),first=FIRST,day=day,
                proofs=sum(len(x[2]) for x in entries(db,day+1) if x[0]//DAY==day+1))
    if cap and remaining(db,cap)<3*(MIN+FEE):
        report['status']='below minimum'
        return report
    if not cap or day<FIRST or min(test_time,main_time)<(day+1)*DAY+300:
        report['status']='waiting' if cap else 'monitor'
        return report
    saved=db.execute('select body from days where day=?',(day,)).fetchone()
    if not saved:
        frozen=plan(entries(db,day),day,bal,remaining(db,cap))
        db.execute('insert into days values(?,?)',(day,json.dumps(frozen)))
        db.commit()
    else:frozen=json.loads(saved[0])
    require(frozen['day']==day and frozen['budget']>=0,'Invalid settlement period')
    expected=plan(entries(db,day),day,frozen['budget']*3,frozen['budget']*3)
    require(expected==frozen,'Frozen daily calculation changed')
    for p in frozen['payments']:
        if not db.execute('select sig from sent where day=? and wallet=?',(day,p['wallet'])).fetchone():
            dispatch(db,day,p,cap)
            report.update(status='pending')
            return report
    report.update(status='closed',count=len(frozen['payments']),budget=frozen['budget'])
    return report

if __name__=='__main__':
    import msvcrt
    DIR.mkdir(exist_ok=True)
    with open(DIR/'run.lock','a+b') as lock:
        lock.seek(0)
        msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        try:
            result=run(storage(DB),sys.argv[1:]==['--scheduled'])
        except Exception as e:
            result={'status':'blocked','at':int(time.time()),'error':str(e)[:150] if isinstance(e,RuntimeError) else type(e).__name__}
        temp=DIR/'status.tmp'
        temp.write_text(json.dumps(result),encoding='utf8')
        temp.replace(DIR/'status.json')
        print(json.dumps(result))
        sys.exit(int(result['status']=='blocked'))
