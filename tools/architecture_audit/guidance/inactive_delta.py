"""Independent delta only. Do not update the ten-batch proofs."""
from recheck import *
import subprocess,re
a=base/'4.1'
manifest='200626dd225a2275c9d9bee953857639447da5c20709e1f2cf4b7d688abe8b3d'
f=a/'operations-inactive.jsonl'
j=a/('application-'+manifest+'.jsonl')
assert pin(f)==manifest and pin(j)=='54ea0c3258aeaadd66ed101eb8768dec0661ae137f7c0082ae8b440d2ebbe420'
frozen=base/'4/frozen-ten/4.5/absence.json'
assert pin(frozen)=='87f662a3a90f9d9fe3b0dc75ba69bc503323d831b5d929106db34d109700008d'
journal=list(p.read(j)); actual={};spans=0
for x in p.read(f):
    proposals=a/x['source']
    assert pin(proposals)==x['sourceHash']
    r=list(p.read(proposals))[x['index']]
    for k in ['path','before','after','id']:assert r[k]==x[k]
    assert [e for e in journal if e['id']==x['id']]==[dict(id=x['id'],state='intent',before=x['before']),dict(id=x['id'],state='verified',after=x['after'])]
    b=current(x['path'])[1]
    assert digest(b)==x['after']
    subprocess.run(['node','--check'],input=b,check=True)
    actual[x['path']]=x['after'];spans+=len(r['ranges'])
assert len(journal)==10 and len(actual)==5 and spans==20
hits={};checked={}
rx=re.compile(rb'CampaignShelf66\s*\(|capabilities\.(?:reasons|menuSteps|optional)|capabilities\[k\]|expedition\|\||ui\.expedition(?:Title|Level)|ui\.expedition\b|const startLevel=5-\(|rules\?rules\.visible\(s,r.id\)|const available=a=>a.team===.party.&&a.hp>0&&!a.dead&&!a.sleep|visible,offer,switches,inventory,settle')
for root in ['game','campaign','tests','tools','android']:
    for path in Path(root).rglob('*'):
        if path.suffix not in ['.js','.cjs','.mjs','.html','.java','.py','.sh'] or str(path).startswith('tools/architecture_audit/') or path.is_symlink():continue
        if p.classify(p.metadata(str(path)))[0]!='approved':continue
        b=current(str(path))[1];checked[str(path)]=digest(b)
        for m in rx.finditer(b):hits.setdefault(str(path),[]).append(b[:m.start()].count(b'\n')+1)
assert actual.items()<=checked.items()
print(len(checked),hits)
assert hits=={'game/creator-ui.js':[8],'game/campaign-catalog.js':[3],'game/expedition65/client.js':[8],'tests/overnight-packs-compat-fixture.cjs':[28,29],'tests/world75-journey-slots.cjs':[19]}
report=dict(frozenTen=pin(frozen),manifest=manifest,journal=pin(j),actual=actual,spans=spans,coverage=len(checked),scopeDigest=digest(json.dumps(checked,sort_keys=True).encode()),matched=hits,review=['CampaignShelf66 declaration alone returns title only. Only the isolated slots test calls the shelf. It requires missing depart, fails before any gameplay. The overnight fixture uses content format capabilities.','Creator UI expedition key branch affects draft storage alone. Legacy read and writer share draftKey. No standard expedition caller. Migrate writer under 5.1.'],limits='Exact known selector signatures in eligible public executable sources and templates under game, campaign, tests, tools and android. No runtime execution, install, recovery data, private storage or release inspection. See frozen-ten for wider evidence.',absenceWithinDelta=True,exception='game/expedition65/client.js:8 retains unreferenced startLevel. No returned interface or playable path. Separate disposition required.',approval=False)
out=d/'inactive-delta.json'
out.write_text(json.dumps(report,indent=1))
print(pin(out))
