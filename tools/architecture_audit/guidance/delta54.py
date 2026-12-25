"""Check approved legacy removal against the original sealed public bytes."""
from recheck import *
import subprocess,sys,collections,re,os
a=base/'4.1'
bell=sys.argv[2:]==['bell54']
key='bell54' if bell else 'final54'
decision=json.loads((a/f'coordinator-{key}.json').read_text())
m=a/f'operations-{key}.jsonl';j=a/('application-'+pin(m)+'.jsonl')
assert decision['approved'] and decision['manifest']==pin(m) and pin(j)==sys.argv[1]
ops=list(p.read(m));assert len(ops)==(414 if bell else 736) and [x['id'] for x in ops]==decision['ids']
assert list(p.read(j))==[e for x in ops for e in (dict(id=x['id'],state='intent',before=x['before']),dict(id=x['id'],state='verified',after=x['after']))]
def change(b,x,collect=False):
 assert digest(b)==x['before'],x['path']
 last=len(b)
 for r in sorted(x['ranges'],key=lambda e:-e['start']):
    lo,hi=r['start'],r['end'];assert hi<=last and digest(b[lo:hi])==r['sha256']
    if collect:
        span=re.sub(rb'\s+',b'',b[lo:hi])
        if len(span)>65:fragments[span]=x['path']+':'+str(r['line'])
    b=b[:lo]+r.get('replacement','').encode()+b[hi:];last=lo
 assert digest(b)==x['after'],x['path']
 return b
prior={};sources={};aliases=collections.Counter();fragments={};spans=0
with (base/'recovery/baseline.bin').open('rb') as sealed:
 for x in ops:
    if x['kind']=='whole':
        assert x['before']==x['backup']['sha256'] and not os.path.lexists(x['path'])
        aliases[x['source']]+=1
        continue
    f=a/x['source'];assert pin(f)==x['sourceHash']
    proposal=list(p.read(f))[x['index']];assert proposal['path']==x['path']
    bk=x['backup'];sealed.seek(bk['offset']);b=zlib.decompress(sealed.read(bk['length']));assert digest(b)==bk['sha256']
    for nm,i in x['prior']:
        if nm not in prior:prior[nm]=list(p.read(a/nm))
        b=change(b,prior[nm][i])
    assert change(b,proposal,True)==current(x['path'])[1]==change(b,x)
    if not x['path'].endswith('.html'):subprocess.run(['node','--check'],input=current(x['path'])[1],check=True)
    sources[x['path']]=x['after'];spans+=len(x['ranges'])
print(len(sources),spans,aliases,len(fragments),flush=True)
assert (len(sources),spans,sum(aliases.values()))==((14,48,400) if bell else (24,66,712))
example=json.loads((base/'5.3/example.json').read_text());assert example['accepted']
for name,h in example['pins'].items():assert pin(base/('5.3/'+name+'.json'))==h,name
reader=set()
for name in ['reader41','reader53']:reader.update(json.loads(Path('campaign/offline/runtime/'+name+'.json').read_text()))
assert not reader.intersection(sources)
status=json.loads(subprocess.run(['node','tools/architecture_audit/journey/pin53.cjs'],capture_output=True).stdout)
print(status,flush=True)
impact=base/'4.4/legacy-impact-preview.json'
tests={t:pin(Path(t)) for t in json.loads(impact.read_text())['added']}
matched={};checked={}
rx=re.compile(b'|'.join(map(re.escape,fragments)))
for root in ['game','campaign','tests','tools','android']:
 for path in Path(root).rglob('*'):
    if path.suffix not in ['.js','.cjs','.mjs','.html','.java','.py','.sh'] or str(path).startswith('tools/architecture_audit/') or path.is_symlink():continue
    if p.classify(p.metadata(str(path)))[0]!='approved':continue
    b=current(str(path))[1];checked[str(path)]=digest(b)
    for hit in rx.finditer(re.sub(rb'\s+',b'',b)):matched.setdefault(str(path),[]).append(fragments[hit.group()])
print(len(checked),matched)
assert sources.items()<=checked.items() and tests.items()<=checked.items()
doc=dict(task='4.5',manifest=pin(m),journal=pin(j),originals=sources,ranges=spans,aliases=aliases,reader=status,readerOverlap=[],priorAcceptance=pin(base/'5.3/example.json'),impact=pin(impact),additionalConsumers=tests,scope=len(checked),scopeHash=digest(json.dumps(checked,sort_keys=True).encode()),fragments=len(fragments),matched=matched,approval=False)
if bell:
    initial=json.loads((d/'delta54.json').read_text())
    assert initial['priorAcceptance']==doc['priorAcceptance']
    assert initial['additionalConsumers']==tests
    assert set(initial['originals'])&set(sources)=={'game/bell-quest.js','game/explore.js'}
    assert (initial['originals']|sources).items()<=checked.items()
    for x in p.read(a/'operations-final54.jsonl'):
        if x['kind']=='whole':assert not os.path.lexists(x['path'])
    doc.update(initial=pin(d/'delta54.json'),modules=pin(d/'bell54-verified.json'),unique=len(initial['originals']|sources),allAliases=sum(initial['aliases'].values())+sum(aliases.values()))
(d/('delta54-bell.json' if bell else 'delta54.json')).write_text(json.dumps(doc,indent=2)+'\n')
