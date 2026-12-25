"""Focused offline adversarial checks for handoff boundaries."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading
from unittest import TestCase, main
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parents[1] / 'tools'
sys.path.insert(0, str(TOOLS))
from handoff import run, parser
from handoffs.store import Store, digest, encode
from handoffs.files import Files

CLI = TOOLS / 'handoff.py'


def proof(name, *paths, passed=True, **extra):
    return json.dumps(dict(name=name, paths=paths, command="compare",
                           expected="ready", observed="ready" if passed else "wrong",
                           passed=passed, environment="offline", version="1", **extra))


def auth(r):
    return '--claim', r['claim'], '--head', r['head']


class Cases(TestCase):
    def setUp(self):
        directory = TemporaryDirectory(prefix='handoff-offline-')
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        self.store = self.root / 'private' / 'work-handoffs'
        self.db = self.store / 'ledger.db'
        self.parser = parser()
        self.call('lead', 'init')

    def call(self, actor, *args):
        return run(self.parser.parse_args(
            ['--root', str(self.root), '--agent', actor, *map(str,args)]))

    def deny(self, reason, *args):
        with self.assertRaisesRegex(ValueError, reason):
            self.call(*args)

    def add(self, key, path, *args):
        return self.call('lead', 'add', key, '--title', key, '--write', path,
                         '--next', 'edit', *args)

    def alter(self, key, fn):
        with closing(sqlite3.connect(self.db)) as db, db:
            obj = json.loads(db.execute('SELECT data FROM units WHERE key=?',(key,)).fetchone()[0])
            fn(obj)
            db.execute('UPDATE units SET data=? WHERE key=?',(encode(obj),key))

    def expire(self,key):
        self.alter(key,lambda t:t['lease'].update(until=0))

    def test_schema_and_interrupted_transaction(self):
        self.add('kept','src/k')
        script = """import sqlite3,os,sys
db=sqlite3.connect(sys.argv[1])
db.execute("BEGIN IMMEDIATE")
db.execute("DELETE FROM units")
os._exit(7)"""
        self.assertEqual(subprocess.run([sys.executable,'-B','-c',script,str(self.db)]).returncode,7)
        self.assertEqual(self.call('b','status','kept')['state'],'available')
        self.assertEqual(self.call('b','integrity')['integrity'],'ok')
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE meta SET value='\"elsewhere\"' WHERE name='root'")
        self.deny('different workspace','b','report')
        with closing(sqlite3.connect(self.db)) as db:
            db.execute("PRAGMA user_version=70")
        self.deny('schema','b','report')

    def test_four_processes_overlap_and_retry(self):
        self.add('one','game/', '--resource','shared')
        self.add('two','game/./file.txt')
        self.add('three','other','--resource','shared')
        self.add('four','disjoint')
        barrier=threading.Barrier(4, timeout=10)
        def race(agent):
            barrier.wait()
            p=subprocess.run([sys.executable,'-B',str(CLI),'--root',str(self.root),
                              '--agent',agent,'--op',agent,'claim','one'],
                             capture_output=True,text=True,timeout=20)
            return agent,json.loads(p.stdout)
        with ThreadPoolExecutor(max_workers=4) as pool:
            race_results=list(pool.map(race,'abcd'))
        winners=[(a,r) for a,r in race_results if 'claim' in r]
        self.assertEqual(len(winners),1)
        who,receipt=winners[0]
        self.assertEqual(self.call(who,'--op',who,'claim','one'),receipt)
        self.deny('different inputs',who,'--op',who,'claim','four')
        for unit in ('two','three'):
            self.deny('Overlaps one','worker','claim',unit)
        self.assertEqual(self.call('worker','claim-next')['key'],'four')

    def test_gate_order_holds_legacy_and_stale_mutations(self):
        self.add('branch','branch.txt','--priority',1,'--role','@maker')
        self.add('leaf','leaf.txt','--priority',1,'--dual','--parent','branch',
                 '--role','world','--publisher','@b','--restriction','Only approved data')
        self.add('free','free.txt','--priority',3)
        self.add('cycle','cycle','--priority',1)
        self.alter('cycle',lambda t:t['spec'].update(needs=['cycle']))
        self.call('lead','grant','a','--role','world')
        self.call('lead','grant','b','--role','world')
        self.call('a','hold','branch','--reason','user pause')
        self.deny('Coordinator','a','release-hold','branch','--reason','no')
        queue=self.call('a','next')
        self.assertEqual([x['key'] for x in queue['items']],['free'])
        self.assertIn('Dependency cycle through cycle',queue['excluded'])
        self.call('lead','release-hold','branch','--reason','fixture resumption')
        self.deny('role','other','claim','leaf')
        a=self.call('a','claim-next')
        self.assertEqual(a['key'],'leaf')
        self.deny('designated publisher','a','publish',*auth(a),'--partial','--next','bad')
        self.deny('changed','a','checkpoint',*auth(a),'--head',0,'--next','bad')
        self.call('a','hold','branch','--reason','stop')
        self.deny('Held','a','renew',*auth(a))
        hand=self.call('a','--op','first','pause',*auth(a),'--offer','--to','b','--next','review patch')
        self.deny('Held','b','claim','leaf','--ack','first','--head',hand['head'],
                  '--version',hand['brief']['version'])
        self.call('lead','release-hold','branch','--reason','resume fixture')
        self.deny('Named','a','claim','leaf')
        self.deny('Acknowledge','b','claim','leaf')
        ack=['--ack','first','--head',hand['head']]
        self.deny('Acknowledge','b','claim','leaf',*ack,'--version','old')
        b=self.call('b','claim','leaf',*ack,'--version',hand['brief']['version'])
        self.assertEqual(b['accepted_offer'],hand['offer'])
        self.assertEqual(b['brief']['restrictions'],['Only approved data'])
        for cmd in [('checkpoint','--next','bad'),('renew',),('pause','--offer','--next','bad')]:
            self.deny('Stale','a',*cmd,*auth(a))
        send=self.call('b','pause',*auth(b),'--offer','--next','review')
        self.call('b','revoke','leaf','--head',send['head'],'--reason','wrong revision')
        self.deny('wrong revision','a','claim','leaf','--ack',send['operation'],
                  '--version',send['brief']['version'],'--head',send['head'])

    def test_crash_and_quarantine(self):
        self.add('draft','work/')
        self.add('other','else')
        a=self.call('a','claim','draft')
        stage=Path(a['stage'])
        path=stage/'work/partial'
        path.write_text('known')
        held=self.call('a','checkpoint',*auth(a),'--next','second','--check',proof('first','work/partial'))
        a['head']=held['head']
        self.deny('current writer','b','recover','draft')
        path.write_text('unrecorded')
        self.expire('draft')
        self.deny('expired','a','renew',*auth(a))
        b=self.call('b','claim-next')
        self.assertEqual(b['brief']['recovered'],['work/partial'])
        self.assertFalse(b['brief']['checks'][0]['valid'])
        self.assertEqual((Path(b['stage'])/'work/partial').read_text(),'unrecorded')
        path.write_text('late')
        self.deny('Stale','a','renew',*auth(a))
        self.expire('draft')
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE snapshots SET digest='bad' WHERE key='draft' AND seq=?",(b['head'],))
        self.assertEqual(self.call('c','claim-next')['key'],'other')
        damaged=self.call('lead','status','draft')
        self.assertEqual(damaged['state'],'quarantine')
        self.assertIn('Damaged',damaged['reason'])
        self.assertEqual(damaged['recovery']['verified'],b['head']-1)
        self.assertEqual(damaged['recovery']['unverified'],[])
        ref=self.call('lead','inspect','draft','--snapshot',a['head'])
        self.call('lead','reconcile','draft','--head',damaged['head'],'--snapshot',a['head'],
                  '--base',ref['base'],'--reason','last trusted snapshot','--next','inspect recovered files')
        c=self.call('c','claim','draft')
        self.assertEqual((Path(c['stage'])/'work/partial').read_text(),'known')

    def test_unknown_effect_and_lost_pause(self):
        self.add('fx','data')
        self.add('other','else')
        a=self.call('w','claim','fx')
        request=('--op','record','intent',*auth(a),'--name','demo','--fingerprint','abc')
        before=self.call('w',*request)
        self.assertEqual(before,self.call('w',*request))
        self.deny('already recorded','w',*request[2:])
        self.deny('outstanding','w','publish',*auth(a),'--partial','--next','review')
        (Path(a['stage'])/'data').write_bytes(b'local')
        release=('--op','park','pause',*auth(a),'--offer','--next','verify offline')
        with patch.object(Store,'finish_request',side_effect=RuntimeError('lost power')):
            with self.assertRaises(RuntimeError):
                self.call('w',*release)
        self.assertEqual(self.call('w','resume','fx')['uncheckpointed'],['data'])
        offered=self.call('w',*release)
        self.assertEqual(offered,self.call('w',*release))
        self.assertEqual(self.call('v','claim-next')['key'],'other')
        self.deny('Unsettled','v','claim','fx')
        self.call('lead','resolve','fx','--name','demo','--outcome','done','--reason','read fixture')
        self.assertEqual(self.call('v','claim','fx')['brief']['pending'],[])


    def test_snapshot_restore_and_reconciliation(self):
        (self.root/'src').mkdir()
        for name in ['src/remove','src/edit','read']:
            (self.root/name).write_text(name)
        self.add('patch','src/','--input','read')
        a=self.call('a','claim','patch')
        stage=Path(a['stage'])
        (stage/'src/remove').unlink()
        (stage/'src/edit').write_text('changed')
        (stage/'src/new').write_text('add')
        with self.assertRaisesRegex(ValueError,'release condition'):
            self.call('a','pause',*auth(a),'--blocked','need spec','--next','review')
        blocked=self.call('a','pause',*auth(a),'--blocked','need spec',
                          '--condition','owner posts spec','--next','review',
                          '--check',proof('edit','src/edit',passed=False),
                          '--check',proof('new','src/new'),
                          '--check',proof('read','read','src/new'),
                          '--check',proof('join','read','src/new','src/edit'))
        restored=self.call('lead','export','patch')
        self.assertEqual(restored['unit']['condition'],'owner posts spec')
        self.assertFalse(restored['brief']['checks'][0]['valid'])
        def manifest(d):
            return {str(p.relative_to(d)):hashlib.sha256(p.read_bytes()).hexdigest()
                    for p in d.rglob('*') if p.is_file()}
        self.assertEqual(manifest(stage),manifest(Path(restored['stage'])))
        self.assertEqual(restored['deletions'],['src/remove'])
        self.call('lead','unblock','patch','--head',blocked['head'],'--reason','spec supplied')
        (self.root/'read').write_text('new input')
        b=self.call('b','claim','patch')
        self.assertEqual({r['name']:r['valid'] for r in b['brief']['checks']},
                         {'edit':False,'new':True,'read':False,'join':False})
        (self.root/'src/edit').write_text('external')
        self.deny('Shared inputs','b','publish',*auth(b),'--partial','--next','review')
        paused=self.call('b','pause',*auth(b),'--offer','--next','inspect conflict')
        self.deny('Shared file changed','c','claim','patch')
        now=self.call('lead','inspect','patch')
        self.call('lead','reconcile','patch','--head',paused['head'],'--snapshot',paused['head'],
                  '--base',now['base'],'--reason','manual conflict','--next','compare with archived patch')
        c=self.call('c','claim','patch')
        self.assertEqual(c['brief']['recovered'],['src/edit'])
        self.assertEqual((Path(c['stage'])/'src/edit').read_text(),'external')
        self.assertEqual((self.root/'src/edit').read_text(),'external')

    def test_interrupt_publication_and_recover(self):
        self.add('multi','src/')
        self.add('intersect','src/a')
        a=self.call('a','claim','multi')
        for path in ['a','b']:
            (Path(a['stage'])/'src'/path).write_text(path)
        args=('--op','merge','publish',*auth(a),'--next','verdict','--check',proof('files','src/a','src/b'))
        real=Files.apply
        def crash_at_second(files,path,old,new):
            if path=='src/b':
                raise InterruptedError('abandoned')
            return real(files,path,old,new)
        with patch.object(Files,'apply',crash_at_second):
            with self.assertRaises(InterruptedError):
                self.call('a',*args)
        first=self.root/'src/a'
        original=first.stat().st_ino
        self.assertFalse((self.root/'src/b').exists())
        self.deny('Overlaps','b','claim','intersect')
        state=self.call('lead','status','multi')
        self.assertEqual(state['state'],'publishing')
        done=self.call('lead','finish-publish','multi','--head',state['head'])
        self.assertEqual(done['manifest'],self.call('a',*args)['manifest'])
        self.assertEqual(original,first.stat().st_ino)
        self.assertEqual((self.root/'src/b').read_text(),'b')
        self.assertEqual([r['action'] for r in self.call('lead','history','multi')['events']],
                         ['add','claim','publish-intent','published'])

    def test_selective_reopen(self):
        self.add('feature','one')
        self.add('join','two','--needs','feature')
        self.assertEqual(self.call('w','status','join')['skip'],'Waiting for feature')
        def complete(key,path):
            w=self.call('w','claim',key)
            (Path(w['stage'])/path).write_text('verified')
            r=self.call('w','publish',*auth(w),'--next','review','--check',proof('local',path,needs=[]),
                        '--check',proof('integration',path))
            return self.call('lead','review',key,'--head',r['head'],'--accept','--reason','verified')
        one=complete('feature','one')
        complete('join','two')
        self.call('lead','reopen','feature','--head',one['head'],'--reason','adjust',
                  '--name','integration')
        self.assertEqual(self.call('w','status','join')['skip'],'Waiting for feature')
        complete('feature','one')
        v=self.call('v','claim','join')
        self.assertEqual([(r['name'],r['valid']) for r in v['brief']['checks']],
                         [('local',True),('integration',False)])

    def test_review_correction_and_aborted_merge(self):
        self.add('piece','a','--write','b')
        a=self.call('a','claim','piece')
        for f in ['a','b']:
            (Path(a['stage'])/f).write_text('ready')
        request=('--op','first','publish',*auth(a),'--next','review',
                 '--check',proof('one','a'),'--check',proof('two','b'))
        with patch.object(Files,'apply',side_effect=InterruptedError):
            with self.assertRaises(InterruptedError):
                self.call('a',*request)
        (self.root/'b').write_text('unexpected')
        self.deny('External conflict','a',*request)
        self.assertFalse((self.root/'a').exists())
        now=self.call('lead','inspect','piece')
        head=now['unit']['head']
        self.call('lead','abort-publish','piece','--head',head,'--reason','conflict')
        self.assertTrue(self.call('a',*request)['aborted'])
        self.call('lead','reconcile','piece','--head',head,'--snapshot',head,
                  '--base',now['base'],'--reason','keep external b','--next','verify b')
        b=self.call('b','claim','piece')
        self.assertEqual((Path(b['stage'])/'b').read_text(),'unexpected')
        submit=self.call('b','publish',*auth(b),'--next','review','--check',proof('two','b'))
        self.call('lead','review','piece','--head',submit['head'],'--return',
                  '--name','one','--reason','missing case')
        c=self.call('c','claim','piece')
        self.assertEqual(c['brief']['stale_checks'],['one'])
        self.deny('fresh passing','c','publish',*auth(c),'--next','review')


if __name__=='__main__':
    os.umask(0o077)
    main()

