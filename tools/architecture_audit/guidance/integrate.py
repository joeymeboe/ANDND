"""Reproducible candidate only. The coordinator owns acceptance and unresolved work."""
from publish_results import *
def candidate():
    result=base/'2';result.mkdir(exist_ok=True)
    def load(k):return json.loads((base/k).read_text())
    rules=load('2.1/rules.json')['rules']
    cases=load('2.2/cases.json')
    owners=load('2.4/authority.json')
    producers=load('2.5/producers.json')
    pins={};units={};sets={};n=0
    for k in ['1/scope.json','2.3/production.json','2.4/production.json','2.3/coverage.json','2.1/rules.json','2.2/guidance.json','2.2/cases.json','2.3/native.json','2.3/java.json','2.3/reverse.json','2.3/payloads/proof.json','2.4/authority.json','2.5/producers.json']:
        pins[k]=pin(base/k)
    for scope in ('','commonjs/','payloads/','supplement/','late/'):
        prefix='2.3/'+scope
        sets[prefix]=load(prefix+'summary.json')['counts']
        for name in ('summary.json','aliases.jsonl','units.jsonl','gaps.jsonl'):
            pins[prefix+name]=pin(base/(prefix+name))
        for u in p.read(base/(prefix+'units.jsonl')):
            units.setdefault(u['path'],[]).append(prefix+u['unit'])
    families={
    'game':('purpose L5 1 2 3 4 5 6 7 8 9 14 15 16 17 18 28 29 30 32 L80 L110 L112 L114','game/session-ui.js game/campaign-catalog.js game/pack-adventure66.js game/expedition65/combat.js campaign/dm-house43.cjs campaign/content-packs/field.cjs tools/campaign64/serve.cjs','tests/world75-journey.cjs tests/world75-party.cjs tests/overnight-packs-field.cjs tests/movement-ownership.cjs','3.1 3.2 3.3','catalog remote desktop old_demo'),
    'authoring':('12 13 24 26 27','campaign/compiler64/index.cjs campaign/catalog66/index.cjs game/build.cjs','tests/pack-adventure66.cjs tests/client64.cjs','3.1 3.4','catalog desktop'),
    'delivery':('22 31 34 L82 L84 L106','android/build.sh android/release.sh android/publish.py campaign/offline/release/stage.cjs','tests/quest-bundle.cjs tests/release-audit.py tests/movement-ownership.cjs','3.4','phone alternative warm_desktop'),
    'coordination':('L7 10 11 19 20 21 21a 23 25 33 L58 L62 L64 L68 L70 L74 L76 L86 L90 L98 L118 L122 L126 L130 L134','tools/handoffs/catalog.py tools/handoffs/queue.py tools/handoffs/work.py tools/handoffs/publish.py tools/automation.py tools/local_agents/coordinator_usage.py','tests/production-trees.py tests/handoff_cycle.py','3.4 3.5','status'),
    'private restrictions':('L94 L102 L104 L138 L140','campaign/memory/session.py campaign/memory/store.py campaign/session-zero44.cjs','campaign/memory/test_session.py','3.5','status')}
    joins=[]
    for r in rules:
        groups=[g for g,v in families.items() if r['id'] in v[0].split()]
        assert len(groups)==1,r
        group=groups[0];_,impl,proof,tests,routes=families[group]
        counter=[q['id'] for q in cases if r['id'] in q['rules']]
        joins.append(dict(rule=r['id'],line=r['line'],scope=r['applies'],family=group,methods={k:units.get(k,[]) for k in impl.split()},verificationCandidates=proof.split(),callers=[x.replace('_',' ') for x in routes.split()],authorityTraces=list(owners['routes']) if group=='game' else [],counterexample=r['violation'],sourceCases=counter,required=r['proof'],challenge=tests.split(),decision='open. Applicability and evidence require independent review.'))
    assert len({r['rule'] for r in joins})==len(rules)
    challenges=collections.Counter()
    with (result/'challenges.jsonl').open('w') as dst:
        for prefix in sets:
            for u in p.read(base/(prefix+'units.jsonl')):
                name=u['path'];roles=[g for g,v in families.items() if name in v[1].split()+v[2].split()]
                if not roles:
                    roles=['delivery'] if name.startswith('android/') else ['coordination'] if name.startswith('tools/') else ['game'] if name.startswith(('game/','campaign/')) else []
                tasks=sorted({'3.5'}|{t for g in roles for t in families[g][3].split()})
                rows(dst,dict(prefix=prefix,unit=u['unit'],sha256=u['sha256'],path=name,coverage=u['counts'],scope='all symbols, edges, regions, gaps and aliases keyed to this unit',challenge=tasks,decision='open',question='Identify actual caller and owner or prove inactive. Check generated, fallback and restore paths.'))
                challenges[prefix]+=1
            assert challenges[prefix]==sets[prefix]['units']
    for key,h in producers['ledgers'].items():
        if pin(base/key)!=h:raise ValueError('reopen producer '+key)
    gaps=['Frozen inventory accepted. Pending integration decisions. No permission to remove or rebuild.','Candidate group routing is not exhaustive symbol-to-rule interpretation or proof of ownership.','Resolve reflection, ambiguous calls, computed targets, shell expansions, dynamic injection, literal membership and restoration.','Container and primary units overlap. Never sum as distinct methods. Review stale and live destinations without touching live data.','Every 2.2 decision span, unresolved reference and generated document → 3.4 proof relevance and 3.5 scope review. Every unmatched source and product → 3.5 reverse join.','Protected sources remain out of scope. Unread private provenance remains open.']
    resultDoc=dict(status='open',approved=False,pins=pins,ruleJoins=joins,code=sets,challengeIndex=pin(result/'challenges.jsonl'),reverse=load('2.3/reverse.json')['counts'],forward=producers['routes'],shippedReverse={k:list(reversed(v)) for k,v in producers['routes'].items()},routes={k:r['issue'] for k,r in owners['routes'].items()},authorityRows=len(owners['review']),gaps=gaps)
    write('2','rules-and-owners.json',resultDoc,f"Candidate from guidance/integrate.py. Root rules {pins['2.1/rules.json']}. Joined {len(joins)} root clauses including 34 numbered requirements to challenge scopes, evidence and route candidates. {len(sets)} overlapping code sets, {sum(challenges.values())} indexed unit records, {len(owners['routes'])} ownership families, {len(producers['routes'])} workflow groups. Open pending source reconciliation, dynamic edges, frozen-scope drift, semantic challenges and independent review. No acceptance, removal or rebuild.")
if __name__=='__main__':candidate()
