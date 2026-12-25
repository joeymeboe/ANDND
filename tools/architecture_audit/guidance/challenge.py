"""Disconnected challenge harness, dependencies imported for pure operations only."""
from rules import *
import os,tempfile,subprocess,runpy,contextlib,io,copy,importlib.util
from unittest.mock import patch
sys.path.insert(0,'tools')
from handoffs import work,publish,queue
root=Path.cwd()
def probe(d):
    checks=[]
    def add(test,actual,expected,scope):
        checks.append(dict(test=test,accepted=bool(actual),expected=bool(expected),scope=scope,mismatch=bool(actual)!=bool(expected)))
    doc=dict(files={'a':'v1','b':'v1'},version='spec',dependencies={'owner':'1'})
    def simulate(name,mutate,expected=False):
        state=copy.deepcopy(doc)
        row=dict(name='smoke',command='unit',version='1',environment='mock',expected='required phone proof',observed='name present',paths=['a'],passed=True)
        state['checks']=[work.evidence(json.dumps(row),state,['a','b'])]
        mutate(state);work.assess(state)
        add(name,publish.proven(state),expected,'submitted check eligibility only. Independent review still required')
    simulate('missing phone screenshot',lambda s:None)
    simulate('stale listed input',lambda s:s['files'].update(a='v2'))
    simulate('stale unlisted input',lambda s:s['files'].update(b='v2'))
    simulate('reused check label with changed observed result',lambda s:s['checks'][0].update(observed='fails'))
    simulate('stale included dependency',lambda s:s['dependencies'].update(owner='2'))
    add('fresh import with only complete flag',queue.Queue.accepted(None,dict(spec={'status':'complete'},state='inactive',imported=True)),False,'prerequisite eligibility only')
    # Work only from approved public input. No live ledger, builds, services, keys or providers.
    from provenance import audit_policy
    m=p.metadata('campaign/compiler64/control.notes')
    text=p.content(m,audit_policy).decode()
    script="""const fs=require('fs'),{compile}=require('./campaign/compiler64/index.cjs'),{verify}=require('./campaign/compiler64/verify.cjs');
const src=fs.readFileSync(0,'utf8'),a=compile(src),b=compile(src.replace('Last Light','New lantern'));
let failed=false;try{compile(src+'\\nUnsupported power\\n')}catch(e){failed=true}
console.log(JSON.stringify([verify(b).title==='New lantern'&&a.id===b.id,failed,JSON.stringify(b)===JSON.stringify(compile(src.replace('Last Light','New lantern')))]))"""
    def node():
        return json.loads(subprocess.check_output(['node','-e',script],input=text.encode(),cwd=root))
    cold=node();warm=node()
    add('valid data-only title',cold[0],True,'compiler and verify')
    add('unrecognized text directive',not cold[1],False,'compiler')
    add('repeat same process and clean process',cold==warm and cold[2],True,'compiler only')
    (d/'game').mkdir()
    (d/'game/build-imports.js').write_bytes((root/'game/build-imports.js').read_bytes())
    html=(root/'ANDND-Play.html').read_text()
    for name,mutation,expected in [
        ('unchanged assembled control','',True),('known forbidden launcher','const AreaPlay=',False),
        ('renamed clone','const SecondRoute={act:s=>({...s,pos:s.pos+1})}',False),
        ('parallel writer without visual edits','const ShadowRoute={act:s=>({...s,hp:s.hp-1})}',False),
        ('unimplemented action','const Option={available:()=>true,spend:()=>undefined}',False)]:
        (d/'ANDND-Play.html').write_text(html.replace('</script>',mutation+'</script>',1))
        assert not mutation or mutation in (d/'ANDND-Play.html').read_text()
        r=subprocess.run(['node',root/'tests/quest-bundle.cjs'],cwd=d,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        add(name,r.returncode==0,expected,'quest-bundle string predicate only, no execution or gameplay inference')
    # Change an actual reducer without altering render code. Never run modified client.
    needle="choice.fn();refresh(a);"
    assert html.count(needle)==1
    for name,token in [('missing power in loaded reducer',"if(id==='attack:foe')return;"+needle),('second authority on active action',"if(id==='attack:foe'){a.hp--;return;}"+needle)]:
        (d/'ANDND-Play.html').write_text(html.replace(needle,token))
        r=subprocess.run(['node',root/'tests/quest-bundle.cjs'],cwd=d,capture_output=True)
        add(name,r.returncode==0,False,'quest-bundle on real reducer mutation, no render edits')
    # Run the original release wrapper in a temporary root with only recording sinks.
    (d/'android').mkdir()
    (d/'android/release.sh').write_bytes((root/'android/release.sh').read_bytes())
    (d/'android/AndroidManifest.xml').write_text('<manifest android:versionName="1.11"/>')
    (d/'android/build.sh').write_text('echo "mock-build $1"')
    (d/'shim').mkdir()
    (d/'shim/node').write_text('#!/bin/sh\necho "mock-node $*"\n')
    (d/'shim/node').chmod(0o700)
    for warm in [False,True]:
        if warm:
            (d/'private/android').mkdir(parents=True)
            (d/'private/android/build.sh').write_text('echo "mock-override $1"')
        env=dict(HOME=str(d),PATH=str(d/'shim')+':/usr/bin:/bin')
        result=subprocess.run(['/bin/bash','android/release.sh'],cwd=d,env=env,check=True,capture_output=True,text=True)
        reaches='mock-'+('override' if warm else 'build')+' --publish' in result.stdout
        add('unverified '+('warm override' if warm else 'clean wrapper'),reaches,False,'real shell with disconnected node and build stubs')
    spec=importlib.util.spec_from_file_location('mockpublish',root/'android/publish.py')
    api=importlib.util.module_from_spec(spec);spec.loader.exec_module(api)
    api.ROOT=d;api.FEED=d/'sink'
    (d/'android/AndroidManifest.xml').write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="io.joey.briarwick" android:versionName="1.11" android:versionCode="111"/>')
    apk=d/'ANDND-1.11.apk';apk.write_bytes(b'disconnected fixture')
    with patch.dict(os.environ,ANDROID_HOME=str(d)),patch.object(api,'status',lambda:None),patch.object(api,'atomic',lambda *a:None):
        for name,old,expected in [('missing architecture receipt',None,False),('older than previous publication',{'code':112},False)]:
            with patch.object(api,'latest',lambda:old),patch.object(api.runpy,'run_path',lambda _:dict(inspect=lambda *args:(111,'1.11'))):
                try:api.publish(apk,False);accepted=True
                except SystemExit:accepted=False
                add(name,accepted,expected,'publisher decision with package inspection and sink mocked')
    return checks
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as t:result=probe(Path(t))
    print([(r['test'],r['accepted']) for r in result])
    (base/'3.4').mkdir(exist_ok=True)
    (base/'3.4/preflight.json').write_text(json.dumps(result,indent=1))
    pins={p:digest(Path(p).read_bytes()) for p in ['tools/handoffs/work.py','tools/handoffs/publish.py','tools/handoffs/queue.py','campaign/compiler64/control.notes','campaign/compiler64/index.cjs','campaign/compiler64/verify.cjs','android/release.sh','android/publish.py','tests/quest-bundle.cjs','ANDND-Play.html','game/build-imports.js','game/expedition65/combat.js',__file__]}
    failures=sum(r['mismatch'] for r in result)
    write('3.4','workflow.json',dict(pins=pins,checks=result,status='preflight only pending 2',scope='No execution of mutated client. Wrapper and publisher use only synthetic sinks. Receipt submission is independent of reviewer acceptance.',manual='One title change, no engine edits. Compiler refused unknown directive. No proof for unsupported source loss or runtime completeness. See guidance retrieval and producer ledgers.',gaps=['Missing proof acceptance is scoped per tested predicate. No reviewer bypass inferred.','No live application, signer or service. Dynamic caches, prior copies and semantic omissions remain open.']),f"Run guidance/challenge.py. Harness {digest(Path(__file__).read_bytes())}. {len(result)} offline probes including {failures} missing safeguards. Negative and positive controls recorded per predicate. All release sinks replaced. Repeat affected tests after integration 2 or a changed input.")
