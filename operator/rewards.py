"""TestHash settlement rules. No signing, filesystem, or network access."""
import base64, hashlib, re, math
from collections import defaultdict
from solders.transaction import VersionedTransaction
from solders.message import Message

DAY = 86400
FIRST = 20816   # 2026-12-29 UTC, first whole day after archive launch
MIN = 1000000
FEE = 5000
MINT = '2Q8iv73uaYzwYa9zuDtK7KmfSdfdWxyb32AVWx1ppump'
POOL = 'HEcDSL63epBbUX2DC3sQWXxeYA7gTvBXN5vVYyv8AqNN'
INDEX = '2qZr53g6GDBq6LKyaxUdFCKhxvisNjbHmoECzRkBXWTj'
MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
EXCLUDED = {POOL,'6PCcvDQ12eSgeX8uCNj4M62ixNnzSazHCiN5LfDMJ3aN',
            '44hq9KPJzxYF2k1KwKAwvrkdSsCRx5k9mrELTcU7FV5x',
            'FVir6qRv2SMwLzFiMcHh2dRMCyi7FUdWtB3Tt2MUMBFf'}

def consent(day):
    return f'TestHash/claim/1/{day}/{MINT}/{POOL}'

def parse_entry(tx, sig, stamp):
    """Require a successful finalized native, exact, single-signature receipt."""
    if not tx or tx['blockTime']!=stamp or tx['meta']['err'] is not None:
        raise ValueError('Missing transaction or inconsistent block time')
    raw=base64.b64decode(tx['transaction'][0],validate=True)
    t=VersionedTransaction.from_bytes(raw)
    if str(t.signatures[0])!=sig or not all(t.verify_with_results()):
        raise ValueError('Receipt signature does not verify')
    m=t.message
    if not isinstance(m,Message) or len(m.instructions)!=1 or len(m.account_keys)!=3:
        return None
    h=m.header
    if (h.num_required_signatures,h.num_readonly_signed_accounts,h.num_readonly_unsigned_accounts)!=(1,0,2):
        return None
    wallet,program,idx=map(str,m.account_keys)
    ix=m.instructions[0]
    if (program,idx)!=(MEMO,INDEX) or ix.program_id_index!=1 or ix.accounts or not m.account_keys[0].is_on_curve():
        return None
    data=bytes(ix.data).decode('ascii',errors='replace')
    if data==consent(stamp//DAY):
        return (stamp,wallet,[],sig)
    if not data.startswith('TestHash/1/'):
        return None
    ns=data[11:].split(',')
    if not 1<=len(ns)<=12 or len(set(ns))!=len(ns):
        return None
    seed=hashlib.sha256(('TestHash/v1/'+str(m.recent_blockhash)).encode()).digest()
    hashes=[]
    for n in ns:
        if not re.fullmatch(r'0|[1-9][0-9]{0,19}',n) or int(n)>=2**64:
            return None
        msg=seed+bytes(m.account_keys[0])+int(n).to_bytes(8,'little')
        digest=hashlib.sha256(hashlib.sha256(msg).digest()).digest()
        if int.from_bytes(digest[:3],'big')>=8:
            return None
        hashes.append(digest.hex())
    return (stamp,wallet,hashes,sig)

def plan(entries,day,balance,remaining):
    if day<FIRST or min(balance,remaining)<0:
        raise ValueError('Outside authorized window')
    seen=set()
    activity=defaultdict(set)
    rounds=defaultdict(lambda:defaultdict(int))
    approvals={}
    for stamp,wallet,hashes,sig in sorted(entries):
        d=stamp//DAY
        if not day-7<=d<=day or wallet in EXCLUDED:
            continue
        if not hashes:
            if d==day: approvals[wallet]=sig
            continue
        for proof in hashes:
            if proof in seen: continue
            seen.add(proof)
            activity[(wallet,d)].add(stamp//600)
            if d==day: rounds[stamp//600][wallet]+=1
    points=defaultdict(float)
    for group in rounds.values():
        weights={}
        for w,n in sorted(group.items()):
            days=sum(len(activity[w,d])>=6 for d in range(day-7,day))
            weights[w]=n**.25*(1+min(.20,.03*days))
        total=math.fsum(weights.values())
        for w,v in weights.items(): points[w]+=1000*v/total
    budget=min(balance,remaining)//3
    total=math.fsum(points.values())
    payments=[]
    for w,value in sorted(points.items()):
        gross=math.floor(budget*(value/total))
        if w in approvals and gross-FEE>=MIN:
            payments.append({'wallet':w,'amount':gross-FEE,'fee':FEE,'claim':approvals[w]})
    if sum(t['amount']+t['fee'] for t in payments)>budget:
        raise ValueError('Budget overflow')
    return dict(day=day,budget=budget,scored=len(points),approved=len(approvals),payments=payments)

