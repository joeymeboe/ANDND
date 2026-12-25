"""Verify the two supplemental journals and rescan their matched public source scope."""
from recheck import *
import subprocess,re,sys
a=base/'4.1';old=d/'inactive-delta.json'
assert pin(old)=='6f5743a6c320257c56ae5de0f89247fb95c3f3dc6af228a5e8c4958795ba435a'
first=json.loads(old.read_text());assert pin(base/'4/frozen-ten/4.5/absence.json')==first['frozenTen']
assert len(sys.argv)==4
files=[];actual={};spans=0
for path,h,jh in [('operations-inactive.jsonl',first['manifest'],first['journal']),sys.argv[1:]]:
    f=a/path;j=a/('application-'+h+'.jsonl')
    assert pin(f)==h and pin(j)==jh
    journal=list(p.read(j));group=list(p.read(f))
    assert len(journal)==len(group)*2
    for x in group:
        proposals=a/x['source'];assert pin(proposals)==x['sourceHash']
        r=list(p.read(proposals))[x['index']]
        for k in ['path','before','after','id']:assert r[k]==x[k]
        assert [e for e in journal if e['id']==x['id']]==[dict(id=x['id'],state='intent',before=x['before']),dict(id=x['id'],state='verified',after=x['after'])]
        b=current(x['path'])[1]
        assert digest(b)==x['after']
        subprocess.run(['node','--check'],input=b,check=True)
        actual[x['path']]=x['after'];spans+=len(r['ranges'])
    files.append(dict(manifest=h,journal=jh,operations=len(group)))
assert len(actual)==12 and spans==32
hits={};checked={}
rx=re.compile(rb'CampaignShelf66\s*\(|capabilities\.(?:reasons|menuSteps|optional)|capabilities\[k\]|expedition\|\||ui\.expedition(?:Title|Level)|ui\.expedition\b|const startLevel=5-\(|rules\?rules\.visible\(s,r.id\)|const available=a=>a.team===.party.&&a.hp>0&&!a.dead&&!a.sleep|visible,offer,switches,inventory,settle|hooks=\{flame,touch\}|sheetFrom\(a,p,|measure\(amounts,capacities,op,i\)|pugilist\?\.v===1&&a.level|\.measure\(load\+extra,a.str\*1500|function member\(h,id,party,combat\)|profile\(a\)\{\s*const \{mod,charisma\}=a.sheet.tarocchi|Number\(b.id===v.active\)-Number\(a.id===v.active\)')
for root in ['game','campaign','tests','tools','android']:
    for path in Path(root).rglob('*'):
        if path.suffix not in ['.js','.cjs','.mjs','.html','.java','.py','.sh'] or str(path).startswith('tools/architecture_audit/') or path.is_symlink():continue
        if p.classify(p.metadata(str(path)))[0]!='approved':continue
        b=current(str(path))[1];checked[str(path)]=digest(b)
        for m in rx.finditer(b):hits.setdefault(str(path),[]).append(b[:m.start()].count(b'\n')+1)
assert actual.items()<=checked.items()
print(len(checked),hits)
assert hits=={'game/creator-ui.js':[8],'game/campaign-catalog.js':[3],'tests/overnight-packs-compat-fixture.cjs':[28,29],'tests/world75-journey-slots.cjs':[19]}
assert len(checked)==first['coverage']
report=dict(frozenTen=first['frozenTen'],interim=pin(old),journals=files,actual=actual,spans=spans,coverage=len(checked),scopeDigest=digest(json.dumps(checked,sort_keys=True).encode()),matched=hits,review=first['review'],limits=first['limits'],absenceWithinDelta=True,approval=False,decision='No alternate gameplay within the reviewed selectors and defaults. Extra startLevel gone. Earlier version validation, old save checks, sync, data, artwork and common conversion requirements retained. Draft namespace migration and broken test consumers must be addressed in 5. No player recovery or actual playable parity claims.',requirements=pin(a/'projection-facts.json'))
out=d/'supplemental-decision.json'
out.write_text(json.dumps(report,indent=1))
print(pin(out))
