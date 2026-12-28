"""Offline settlement checks with disposable identities and in-memory storage."""
import unittest,base64,sqlite3
from unittest.mock import patch
from solders.keypair import Keypair
from solders.instruction import CompiledInstruction
from solders.hash import Hash
from solders.message import Message
from solders.pubkey import Pubkey
from solders.transaction import VersionedTransaction
import settle
from rewards import *

class TestPayments(unittest.TestCase):
    def test_consent(self):
        k=Keypair()
        m=Message.new_with_compiled_instructions(1,0,2,[k.pubkey(),Pubkey.from_string(MEMO),Pubkey.from_string(INDEX)],Hash.new_unique(),[CompiledInstruction(1,consent(FIRST).encode(),bytes())])
        t=VersionedTransaction(m,[k])
        raw=base64.b64encode(bytes(t)).decode()
        v={'blockTime':FIRST*DAY,'transaction':[raw,'base64'],'meta':{'err':None}}
        self.assertEqual(parse_entry(v,str(t.signatures[0]),FIRST*DAY)[1],str(k.pubkey()))
        v['blockTime']+=DAY
        self.assertIsNone(parse_entry(v,str(t.signatures[0]),v['blockTime']))
        with self.assertRaises(ValueError):parse_entry(v,'wrong',v['blockTime'])
    def test_exclusions_approvals_fee(self):
        s=FIRST*DAY
        p=[(s,'A',['x'],'1'),(s,'B',['y'],'2'),(s,'A',['x'],'3'),(s,'A',[],'4'),(s,POOL,['z'],'5'),(s,POOL,[],'6')]
        d=plan(p,FIRST,149988640,149988640)
        self.assertEqual(d['budget'],49996213)
        self.assertEqual(d['payments'],[dict(wallet='A',amount=24993106,claim='4',fee=5000)])
        self.assertEqual(plan(p,FIRST,5000000,5000000)['payments'],[])
        self.assertEqual(plan(p,FIRST,149988640,999999)['payments'],[])
        self.assertEqual(plan(p,FIRST+1,149988640,149988640)['payments'],[])
        with self.assertRaises(ValueError):plan(p,FIRST-1,1,1)
    def test_pending_blocks_reissue(self):
        db=settle.storage(':memory:')
        settle.record(db,FIRST,'A',5000000,'S','test')
        with self.assertRaises(sqlite3.IntegrityError):settle.record(db,FIRST,'A',5000000,'S2','test')
        self.assertEqual(settle.remaining(db,149988640),144983640)
        with patch.object(settle,'rpc',return_value=None):
            with self.assertRaises(RuntimeError):settle.settle_pending(db)
        receipt={'transaction':{'message':{'accountKeys':[{'pubkey':POOL},{'pubkey':'A'}]}},'meta':{'err':None,'preBalances':[10000000,0],'postBalances':[4995000,5000000],'fee':5000}}
        with patch.object(settle,'rpc',return_value=receipt):settle.settle_pending(db)
        self.assertEqual(db.execute('select state from sent').fetchone()[0],'finalized')
    def test_instruction(self):
        w=str(Keypair().pubkey())
        msg=settle.build(FIRST,w,2000000,str(Hash.new_unique()))
        self.assertEqual(str(msg.account_keys[0]),POOL)
        self.assertEqual(len(msg.instructions),2)
        self.assertEqual(int.from_bytes(msg.instructions[0].data[4:],'little'),2000000)
        self.assertEqual(str(msg.account_keys[msg.instructions[0].accounts[1]]),w)
        with self.assertRaises(RuntimeError):settle.build(FIRST,POOL,2000000,str(Hash.new_unique()))
if __name__=='__main__':unittest.main()
