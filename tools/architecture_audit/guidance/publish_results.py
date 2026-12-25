"""Write draft evidence only. No source, game, ledger, or live sink modifications."""
from join import *
import provenance
def pin(f):return digest(f.read_bytes())
def supplement_index():
    wanted={m['id'] for m in p.read(base/'1.3/provenance.jsonl') if not m.get('parent') and m['format']!='png'}
    seen=set()
    with (out/'more-paths.jsonl').open('w') as paths,(out/'more-spans.jsonl').open('w') as spans:
        for m in p.read(p.entries):
            if m['id'] not in wanted or m['path'].endswith(('.apk','.png')):continue
            data=p.content(m,provenance.audit_policy)
            sha=digest(data)
            if sha not in seen:
                runs=index(data)
                rows(spans,[sha,runs]);seen.add(sha)
            rows(paths,dict(path=m['path'],id=m['id'],sha256=sha,context=provenance.audit_policy(m)[1]))
def prepare():
    count=collections.Counter();unique=set(); ids=set(); errors=[]
    sources={}
    for prefix in ('','delta-','builds-','more-'):
        for f in ('paths','spans'):
            path=out/(prefix+f+'.jsonl')
            sources[path.name]=pin(path)
        for row in p.read(out/(prefix+'paths.jsonl')):
            assert row['id'] not in ids
            ids.add(row['id']);count[row['context']]+=1
        for sha,runs in p.read(out/(prefix+'spans.jsonl')):
            if sha in unique:continue
            unique.add(sha)
            for a,b,mask in runs:
                count['lines']+=b-a+1
                if mask==512:count['long unresolved']+=b-a+1
                for i,k in enumerate(patterns):
                    if mask&(1<<i):count[k]+=b-a+1
    path='design/production/architecture-audit.md'
    m,data=current(path)
    (out/'refresh.json').write_text(json.dumps(dict(id=m['id'],sha256=digest(data),path=path,spans=index(data))))
    ids.add(m['id']);unique.add(digest(data))
    rules=base/'2.1/rules.json'
    for i,h in json.loads(rules.read_text())['decisions']['linePins'].items():
        assert digest(data.decode().splitlines()[int(i)-1].encode())==h
    cases_only()
    records=json.loads((out/'cases.json').read_text())
    paths=set(r['path'] for r in records)
    for n in ('refresh.json','cases.json','references.jsonl','references-counts.json'):sources[n]=pin(out/n)
    cases=dict(count=len(records),files=len(paths),kinds=collections.Counter(r['kind'] for r in records))
    guidance=dict(status='provisional pending integration 1 and independent review',rules=pin(rules),files=len(ids),unique=len(unique),countsExcludingRefresh=count,patterns=patterns,format='paths keyed by 1.2 id, sha256 links to spans [sha256,[[first,last,mask]]]. Inclusive one-based. Bit i names pattern i. Mask 512 long line pending. 0 unclassified, not clear. All candidate kinds require contextual review.',superseded='extra-* duplicate of delta-* omitted. refresh replaces drifted audit plan. Own generated outputs need next inventory.',ledgers=sources,cases=cases,referenceGroups=json.loads((out/'references-counts.json').read_text()),retrieval={
      'fresh':['AGENTS.md 58,62,74','PROJECT_LOG.md 5','design/production/README.md 3','architecture-audit.md 5,7,9 controlling. Earlier approvals cannot waive.'],
      'search':['README.md 5 and game/BUILD.md 7 surface old launchers without current gate','campaign/catalog66/README.md 27 directs separate reducer','campaign/content-packs/OPERATIONS.md 6 instructs pilot','tools/campaign64/README.md 6 instructs injection'],
      'resume':['AGENTS.md 74–76','tools/handoffs/README.md 7–11','catalog.py 177 and queue.py 181–186 accept imported completion','work.py 20–47 checks declared inputs only','publish.py 8–9,96–101 separates human review but lacks required proof list'],
      'delegate':['AGENTS.md 35–38,62–64','tools/local_agents/V2.md 40–56','dispatch.py 91–113 bounded function prompt. No gameplay acceptance authority.'],
      'vendor':['Six nested instructions apply to packaged dependencies or onboarding templates. External onboarding import not established.']},
      gaps=['1.4 unresolved or protected not read','References are retrieval leads. Nonmatches, generated aliases and duplicate contexts not cleared.','See 2.3 payload and regions for container code. No assumption of equivalent semantics.','Calendar, cost and player data excluded.'])
    write('2.2','guidance.json',guidance,f"Run guidance/index.py with no flag, --extra --fast and --builds, then join.py and publish_results.py from tools/architecture_audit. Rule revision {pin(rules)}. {len(ids)} approved text paths including refreshed plan. {len(unique)} unique contents. Reviewed {len(records)} targeted lines across {len(paths)} files. Traced search, handoff, assignment and resume. Index is triage. Unclassified lines, dependencies, archived contexts and prerequisite integration remain open.")
    d=base/'2.3'
    ledgers={str(f.relative_to(base)):pin(f) for f in [d/'summary.json',d/'aliases.jsonl',d/'imports.jsonl',d/'edges.jsonl',d/'payloads/segments.jsonl',d/'payloads/edges.jsonl',d/'supplement/edges.jsonl',d/'commonjs/edges.jsonl',d/'late/edges.jsonl',out25/'writers.jsonl',out25/'origins.jsonl',out/'guidance.json']}
    counts=json.loads((out25/'counts.json').read_text())
    routes={
    'catalog':['authoring notes or JSON','campaign/catalog66/index.cjs:10–73 builtins and folder scan','game/build.cjs:58–72 serializes, inserts multi-reader scripts','game/campaign-catalog.js:5–13 storage and reader switch','Campaign loader and travel claims in 2.2 cases'],
    'desktop':['tools/campaign64/README.md:6','serve.cjs:4–13 injects LocalAdventure into assembled HTML','tests/client64.cjs:17–23 checks injected entry','campaign-runtime64.md:31–42'],
    'remote':['campaign/content-packs/OPERATIONS.md:6–10','publish.cjs permit and transfer','field.cjs:25–53 host defaults and synthetic party','game/content-packs/play.js:3–19 loaded game/build.cjs:47','tests/overnight-packs-field.cjs:18–32 bounded pilot only'],
    'old demo':['game/BUILD.md:5–59','tests/area-lib.cjs:3–6 assembles legacy movement and state','tests/dm-host.cjs:3 or dm-journal.cjs:3','design/npc-agency-brain-tree.md:161'],
    'warm desktop':['campaign/mapmaking/v2/release/manage.cjs:105–128 or campaign/offline/release/stage.cjs:49–64','prior stage filtered then overwritten','reconcile inherited files to clean source, prior-save decoder only','verify activation separately without touching service'],
    'phone':['android/release.sh:16–37 frozen bootstrap or current build','tests/quest-bundle.cjs:8–44 required and forbidden tokens','optional private wrapper or android/build.sh:29–69 conditional movement audit','android/publish.py:49–79 inspect identity and old code only','delivery status cannot prove play'],
    'alternative':['direct android/build.sh --publish skips release.sh','direct publisher skips movement and bundle tests','dry run skips live movement and monotonicity branch','retired Android push and historical stages require containment'],
    'status':['ROADMAP.md:139,337','tools/handoffs/catalog.py:177','queue.py:181–186','work.py:20–47 declared evidence','publish.py:8–9,96–101','tests/production-trees.py:117–136 reports schedule only']}
    write('2.5','producers.json',dict(status='draft unresolved',ledgers=ledgers,counts=counts,routes=routes,claims='2.2 spans bit 8 indexes potential claims and bit 128 generator statements. Follow cases and references for action proposals.',gaps=['origins are candidates, not proof','dynamic sinks and literal destinations require review','prior private roots not authorized for content remain unresolved']),f"Run guidance/producers.py and publish_results.py. Guidance input {pin(out/'guidance.json')}. {sum(counts['products'].values())} product or member origin candidates and {sum(counts['sides'].values())} writer, event or injection edges. Eight route groups. Dynamic destinations, private provenance, prerequisites and unmatched reverse joins block clearance.")
if __name__=='__main__':supplement_index();prepare()
