"""Transfer a public test play through two local copies of the actual SQLite journal."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from campaign.memory.local import Local
from campaign.memory.session import commit
from campaign.memory.test_session import set_up

DRIVER = """
const x=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const {AreaPlay:P,AreaStore:S,area:a,disk}=require('./tests/area-lib.cjs');
const {offer,transfer}=require('./campaign/dm-host.cjs');
const {load,save}=require('./campaign/dm-scene.cjs');
const {record,prepare}=require('./campaign/dm-bridge.cjs');
const out=o=>process.stdout.write(JSON.stringify(o));
const d=disk(),v=S.open(d);
if(x.op==='prepare'){
 v.commit(S.add(v.data,S.fresh(a)));
 v.send(P.request(a,v.current.play,{verb:'consult',text:'I promise Tess the last green ribbon.'}));
 const old=P.request(a,v.current.play,{verb:'confirm'});
 const q=offer(v,'chat');
 out({...prepare(q,a.digest),q,old,rows:d.rows});
}else if(x.op==='activate'){
 d.rows.splice(0,2,...x.rows);
 const src=S.open(d);transfer(src,x.q,x.ack);
 const b=x.q.snapshot;
 const cmd=P.request(a,b.play,{verb:'handoff',writer:'chat'},'ownership-'+x.q.prior);
 const rec=record(x.checkpoint,cmd,true);
 require('node:assert/strict').deepEqual(src.current,load(rec.checkpoint).state);
 require('node:assert/strict').throws(()=>src.send(x.old));
 out(rec);
}else{
 const b=load(x.checkpoint).state;
 if(x.op==='step'){
   const cmd=P.request(a,b.play,x.action);
   out(record(x.checkpoint,cmd));
 }else{
   require('node:assert/strict').equal(b.play.writer,'app');
   v.commit(S.add(v.data,b));
   require('node:assert/strict').throws(()=>v.send(x.old));
   const cmd=P.request(a,b.play,{verb:'confirm'});
   v.send(cmd);S.open(d).send(cmd);
   out({at:v.current.play.at.hero,epoch:b.play.epoch,turn:v.current.play.revision,memories:v.current.play.memory});
 }
}
"""


def run(**body):
    raw = subprocess.run(['node', '-e', DRIVER], input=json.dumps(body), cwd=ROOT,
                         text=True, capture_output=True, check=True, timeout=30)
    return json.loads(raw.stdout)


class AreaBridgeTest(unittest.TestCase):
    def test_copied_play(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name)
            db=set_up(root)
            def attach(entry):
                head=Local(root).load(db.db).head
                saved=db.operate(lambda j: commit(j,entry,head))[1]
                self.assertEqual(saved,Local(root).operate(lambda j:commit(j,entry,head))[1])
                self.assertEqual(Local(root).load(db.mirror).head,head+1)
                return Local(root).load(db.db)
            q=run(op='prepare')
            note=dict(kind='note',request='receipt',inputs='Receive a verified play copy.',tick=0,
                      changes={'staging':[q['checkpoint'],q['ack']]})
            staged=attach(note)
            self.assertNotIn('staging',staged.packet('pc'))
            self.assertNotIn('green ribbon',json.dumps(staged.packet('area.npc.tess')))
            original,ack=Local(root).load(db.mirror).state['staging']
            self.assertEqual(original,q['checkpoint'])
            event=run(op='activate',**{**q,'ack':ack})
            for action in [dict(verb='confirm'),dict(verb='converse',text='What did I promise Tess?'),
                           dict(verb='consult',text='I climb'),dict(verb='handoff',writer='app'),None]:
                entry=event['entry']
                entry['changes']['areaSlot']=[event['checkpoint']]
                if 'staging' in staged.state:
                    entry['changes']['staging']={'$delete':True}
                staged=attach(entry)
                if action:
                    event=run(op='step',action=action,checkpoint=staged.state['areaSlot'][0])
            self.assertEqual(staged.state['pending'],'Climb the ladder')
            for who in ['area.npc.tess','area.ally','npc.host']:
                view=json.dumps(staged.packet(who))
                self.assertEqual('green ribbon' in view,who=='area.npc.tess')
                self.assertNotIn('areaSlot',view)
                self.assertNotIn('history',view)
            self.assertIn('green ribbon',staged.search('ribbon')['transcript'][0]['narration'])
            result=run(op='resume',checkpoint=Local(root).load(db.mirror).state['areaSlot'][0],old=q['old'])
            self.assertEqual((result['at'],result['epoch'],result['turn']),('place.loft',2,7))
            self.assertEqual(len(result['memories']),1)
            print('PASS copied public play. Staging, interrupted acknowledgment, epoch 2, stale request refused, pending climb, exact witness recall, two databases and duplicate delivery.')


if __name__=='__main__':
    unittest.main()
