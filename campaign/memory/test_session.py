"""Exercise a disposable prepared campaign, including fresh interpreter restarts."""
from contextlib import closing
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from .local import Local, digest
from .session import Story, commit, entry, roll
from .store import Journal

OPEN = {
    'inputs':'Walk in.\n', 'narration':'“Tea for two,” she says.\n\n*Splash.*',
    'source':{'source':'synthetic','sheetFields':{'languages':['Common']}},
    'memories':[
        dict(id='line',kind='quote',audience=['pc','npc.host'],speaker='npc.host',
             text='Tea for two,',tags=['place.pier']),
        dict(id='favor',kind='promise',audience=['pc','npc.host'],text='Return the bell.',due=30),
        dict(id='watch',kind='secret',audience=[],text='GM-SENTINEL'),
        dict(id='echo',kind='callback',audience=['npc.host'],text='A long-ago joke.',tags=['npc.host']),
    ]
}


def set_up(root):
    folder = root/'plays'/'test'/'chat'
    folder.mkdir(parents=True,mode=0o700)
    def write(path, data):
        path.write_text(json.dumps(data),encoding='utf-8')
        return digest(path)
    seal = write(folder.parent/'reading.json',{'hidden':'SEALED-SENTINEL'})
    common = dict(campaign='example',play='test',revision='one',sourceRevision='base',bindingDigest=seal)
    pre = write(folder.parent/'initial.json',dict(common,seq=1,tick=0))
    write(root/'active.json', dict(common,initial='plays/test/initial.json',reading='plays/test/reading.json',
                                  gmOnly=True,parentRevision='base',initialSha256=pre,sha256=seal))
    write(root/'checkpoint.json',dict(campaign='example',revision='base',chatTest={'folder':'plays/test/chat'}))
    state = dict(pc=dict(hp=8,maxHp=8,private='PC-SENTINEL'),pending='What next?',
                 scene=dict(location='place.pier',present=['npc.host'],party=['pc']),
                 places={'place.pier':{'door':'shut'}},clocks={'tide':{'due':30}})
    write(folder/'turn-000002.json',dict(common,actor='gm',event='scene.open',seq=2,request='start',
                                        tick=0,draws=[],changes=state))
    db = Local(root)
    db.initialize(OPEN)
    return db


def move():
    return dict(request='one',inputs='I go south.\n',tick=12,narration='Wind ripples the grass.',
                changes={'scene':{'location':'place.field','present':[]},
                         'places':{'place.pier':{'door':'open'}},'pc':{'hp':7}},
                memories=[dict(id='favor-done',audience=['pc'],kind='promise',text='Bell returned.',
                               status='kept',supersedes='favor')])


class ProcessTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.db = set_up(self.root)

    def cli(self,*args,data=None,fail=False):
        proc = subprocess.run([sys.executable,'-B','-m','campaign.memory','--root',str(self.root),*args],
                              cwd=Path(__file__).resolve().parents[2],text=True,input=json.dumps(data),
                              capture_output=True)
        self.assertEqual(proc.returncode, int(fail),proc.stderr)
        if not fail:
            return json.loads(proc.stdout)
        self.assertEqual(proc.stdout,'')

    def test_exact_resume(self):
        self.db.initialize(OPEN)
        self.assertEqual(self.cli('resume')['last']['narration'],OPEN['narration'])
        self.cli('compare','2',data={k:OPEN[k] for k in ('inputs','narration')})
        self.cli('compare','2',data=dict(inputs='',narration=''),fail=True)
        self.cli('commit','--head','2',data=move())
        self.cli('commit','--head','2',data=move())
        self.cli('commit','--head','2',data=dict(move(),inputs='different'),fail=True)
        self.cli('commit','--head','2',data=dict(move(),request='stale'),fail=True)
        self.assertEqual(self.cli('status')['head'],3)
        self.assertEqual(self.cli('find','Splash')['transcript'][0]['narration'],OPEN['narration'])
        self.assertEqual(self.cli('turn','3')['inputs'],move()['inputs'])
        self.assertEqual(self.cli('resume')['pc']['hp'],7)
        self.assertEqual(self.cli('resume','--viewer','pc')['open'],[])
        self.assertEqual(len(self.cli('resume','--viewer','npc.host')['open']),1)
        self.assertEqual(self.cli('state')['places']['place.pier']['door'],'open')
        self.assertIn('7 / 8',self.db.player.read_text())

    def test_views_and_silent_adjustment(self):
        self.cli('commit','--head','2',data=dict(kind='note',request='adj',inputs='Private correction',
                 tick=0,changes={'npcs':{'npc.host':{'mood':'NPC-SENTINEL'}}}))
        public = [self.cli('resume','--viewer','pc'),self.cli('resume','--viewer','npc.host'),
                  self.cli('find','sentinel','--viewer','pc'),self.db.player.read_text()]
        for forbidden in ['SENTINEL','place.pier','npc.host','Private correction']:
            self.assertNotIn(forbidden,json.dumps(public))
        self.assertEqual(self.cli('find','tea','--viewer','npc.absent'),{'memories':[]})
        self.assertNotIn('SEALED-SENTINEL',json.dumps(self.cli('resume')))
        self.assertEqual(self.cli('resume')['last']['seq'],2)

    def test_roll_receipt_and_pending(self):
        cmd = ['roll','--head','2','r1','Look','--modifier','3']
        first = self.cli(*cmd)
        self.assertEqual(first,self.cli(*cmd))
        self.cli(*cmd[:-1],'4',fail=True)
        self.assertEqual(len(self.cli('resume')['pendingRolls']),1)
        self.cli('commit','--head','3',data=move(),fail=True)
        self.cli('commit','--head','3',data=dict(move(),rolls=['r1']))
        self.assertEqual(self.cli('resume')['pendingRolls'],[])
        self.assertEqual(first['draw'],self.cli(*cmd)['draw'])
        self.cli('commit','--head','4',data=dict(move(),request='again',rolls=['r1']),fail=True)

    def test_practice_turn_survives_restart_and_retry(self):
        # Each CLI call starts a new interpreter. The fixture supplies the
        # outcome so this exercises the journal independently of combat rules.
        encounter = dict(round=2, active='pc', order=['pc','npc.host'],
                         positions={'pc':[0,0], 'npc.host':[0,1]},
                         steps=2, action=True, effects=['guard'],
                         intent='PRIVATE-TACTIC')
        start = dict(request='practice', inputs='Start practice.', tick=5,
                     narration='The practice round begins.',
                     changes={'combat':encounter})
        self.cli('commit','--head','2',data=start)
        self.assertEqual(self.cli('resume')['combat'], encounter)
        self.assertIn('Your turn.',self.db.player.read_text())
        check = ['roll','--head','3','balance','Keep balance']
        receipt = self.cli(*check)
        resumed = self.cli('resume')
        self.assertEqual(resumed['combat'], encounter)
        self.assertNotIn('combat',resumed['otherStateKeys'])
        pending = resumed['pendingRolls']
        self.assertEqual([r['request'] for r in pending], ['balance'])
        self.assertEqual(pending[0]['draws'],[receipt['draw']])
        self.assertEqual(self.cli(*check), receipt)
        self.assertEqual(self.cli('state')['combat'], encounter)

        turn = dict(request='step', inputs='Step back.', tick=8,
                    narration='You step back.', rolls=['balance'],
                    changes={'pc':{'hp':7}, 'combat':{
                        'positions':{'pc':[0,-1]}, 'action':False,
                        'steps':1, 'effects':[], 'active':'npc.host'}},
                    memories=[dict(id='saw-step',kind='observation',
                                   audience=['pc','npc.host'],text='One step back.')])
        saved = self.cli('commit','--head','4',data=turn)
        self.assertEqual(self.cli('commit','--head','4',data=turn), saved)
        self.assertEqual(self.cli('verify')['head'], 5)
        self.assertEqual(self.cli('resume')['pendingRolls'], [])
        state = self.cli('state')
        self.assertEqual(state['pc']['hp'], 7)
        self.assertEqual(state['combat'], dict(encounter, steps=1, action=False,
                         active='npc.host', effects=[], positions={'pc':[0,-1], 'npc.host':[0,1]}))
        self.assertEqual(self.cli('resume')['combat'],state['combat'])
        self.assertEqual(self.cli(*check)['draw'], receipt['draw'])
        witness = self.cli('resume','--viewer','npc.host')
        absent = self.cli('resume','--viewer','npc.absent')
        self.assertEqual(witness['combat'],dict(round=2,position=[0,1],yourTurn=True,steps=1,action=False))
        self.assertNotIn('combat',absent)
        self.assertEqual([m['text'] for m in witness['memories']].count('One step back.'), 1)
        self.assertNotIn('One step back.', json.dumps(absent))
        player = self.cli('resume','--viewer','pc')
        self.assertEqual(player['combat'],dict(round=2,position=[0,-1],yourTurn=False))
        self.assertIn('Waiting for your turn.',self.db.player.read_text())
        views = [witness, absent, player, self.db.player.read_text()]
        for token in ['PRIVATE-TACTIC', 'Keep balance', 'npc.host']:
            self.assertNotIn(token,json.dumps(views))

    def test_backup_recovery_and_rollback(self):
        self.cli('backup','checkpoint')
        old = self.db.folder/'snapshots'/'checkpoint.sqlite'
        self.cli('backup','checkpoint',fail=True)
        self.cli('backup','../escape',fail=True)
        self.cli('commit','--head','2',data=move())
        self.cli('recover',fail=True)
        self.db.db.rename(self.db.folder/'original')
        old.rename(self.db.db)
        self.cli('status',fail=True)
        self.db.db.rename(old)
        self.cli('recover')
        self.assertEqual(self.cli('turn','3')['inputs'],move()['inputs'])
        self.assertEqual(self.db.load(old).head,2)

    def test_crash_after_commit_before_publication(self):
        with patch.object(self.db,'publish',side_effect=OSError('interrupted')):
            with self.assertRaises(OSError):
                self.db.operate(lambda j:commit(j,move(),2))
        self.assertEqual(self.db.load(self.db.mirror).head,2)
        self.assertEqual(self.cli('resume')['head'],3)
        self.assertEqual(self.db.load(self.db.mirror).head,3)
        self.assertEqual(self.cli('commit','--head','2',data=move())['head'],3)

    def test_wrong_binding(self):
        (self.db.folder.parent/'reading.json').write_text('{}')
        self.cli('resume',fail=True)

    def test_bad_turn_never_reaches_log(self):
        for data in [dict(move(),narration=' '),dict(move(),changes={'pc':{'hp':-1}}),
                     dict(move(),changes={'scene':{'present':['gm']}}),dict(move(),memories=OPEN['memories']),
                     dict(move(),draws=[dict(dice=[2],sides=20,modifier=0,total=19)])]:
            with self.assertRaises(ValueError):
                self.db.operate(lambda j:commit(j,data,2))
        self.assertEqual(self.cli('status')['head'],2)

    def test_long_absence_and_cold_focus(self):
        # Bulk fixture avoids repeating the full CLI audit for every synthetic turn.
        with closing(Journal(self.db.db,self.db.binding)) as journal:
            commit(journal,move(),2)
            for n in range(1500):
                ev = entry(request='t'+str(n),actor='pc',inputs='wait',tick=12+n*3600,
                           narration=f'The grass moves {n}.',changes={},
                           memories=[dict(id=f'leaf{n}',kind='observation',audience=['pc'],
                                          text='Leaves stirring.',tags=['place.field'])])
                journal.append(ev,n+3)
            back = entry(request='back',actor='pc',inputs='go north',tick=180*86400,
                         narration='The pier.',changes={'scene':{'location':'place.pier','present':['npc.host']}})
            journal.append(back,1503)
        now = self.cli('resume')
        self.assertEqual(now['head'],1504)
        self.assertIn('echo',[r['id'] for r in now['recall']])
        self.assertEqual(now['places']['place.pier']['door'],'open')
        self.assertEqual(now['clocks'][0]['phase'],'overdue')
        self.assertIn('Return the bell.',json.dumps(now['actors']['npc.host']['commitments']))
        self.assertLess(len(json.dumps(now)),12000)
        self.assertEqual(self.cli('find','tea')['transcript'][0]['narration'], OPEN['narration'])
        self.assertEqual(self.db.load(self.db.mirror).events,self.db.load(self.db.db).events)
