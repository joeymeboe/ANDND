"""Independent facts for 1.2 and future 5.5 / 6.3 comparisons. No game drivers."""
from itertools import product
import re


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def one(items, why):
    found = list(items)
    require(len(found) == 1, why)
    return found[0]


def observed(run, expected, slides):
    """Check approved receipt facts only. Do not read images, drivers or histories."""
    require(run['complete'] and not run['errors'] and run['mode'] == 'proof', 'excluded trial')
    require(run['beforeReload']['removals'] == 0 and not run['beforeReload']['bad'], 'canvas break')
    screens = run['screens']
    events = run['events']
    require([v['name'] for v in screens] == expected['sequence'], 'journey sequence')
    require(len(events) == expected['actions'] and len(slides) == len(screens), 'incomplete route')
    for s, slide in zip(screens, slides):
        if 'img' in slide:
            require(slide['img'].endswith('/'+s['name']+'.png') and not slide['changed']
                    and slide['revision'] == s['rev'] and slide['sha256'] == s['hash'], '5.4 frame')
        else:
            require((s['name'], s['hash']) == (slide['name'], slide['hash']), '5.3 frame')
    by = {v['name']:v for v in screens}
    require(all(by['saved'][k] == by['resume'][k] for k in by['saved'] if k != 'name')
            and by['resume']['rev'] == expected['revision'], 'resume drift')
    require(by['inside']['place'] == by['spent']['place'] == 'Blood of the Vine'
            and by['arrival']['place'] == by['outside']['place'] == 'Barovia'
            and by['relit']['place'] == by['lit']['place'], 'crossing sequence')
    require(by['combat']['actor'] == expected['combatParticipant']
            and len(set(tuple(p) for p in by['combat']['positions'])) >= 2, 'participant')
    caster = expected['payer']
    def amount(frame):
        s = by[frame]
        cap = one((c for c in s['caps'] if c['id'] == 'psi'), 'psi counter')
        require(s['actor'] == caster and cap['max'] == expected['pool'], 'owner or capacity')
        return cap['left']
    require(amount('prior') == amount('lit') == amount('inside') == expected['pool'], 'entry debit')
    require(amount('spent') == amount('outside') == amount('camp'), 'transfer debit')
    require(amount('combat-power') == amount('saved') == amount('resume') == expected['final'], 'cold debit')
    uses = [(n,e) for n,e in enumerate(events) if 'Exaltation' in e['action']]
    require(len(uses) == 4, 'duplicate or missing decision')
    recorded = []
    for (start,quote),(end,commit),want in zip(uses[::2],uses[1::2],expected['visits']):
        require(quote['actor'] == commit['actor'] == caster and end == start+1
                and quote['next'] == commit['rev'] and commit['next'] == by[want['after']]['rev']
                and quote['verb'] == {'exploration':'ability','encounter':'tactic'}[want['phase']]
                and commit['verb'] == 'confirm' and commit['action'] == 'Confirm · '+quote['action'],
                'quote and confirmation disagree')
        require(quote['from'] == quote['to'] == commit['from'] == commit['to'] == by[want['after']]['place'],
                'cast relocated')
        # The reviewed fixture identifies the same recipient by its control on return.
        recipient = events[-1]['action'].removeprefix('Control ')
        match = re.fullmatch(r'Exaltation · (.+?) · (\d+) temp HP · (\d+) psi · Action'
                             r'(?: · Replaces Exaltation \((\d+) temp HP\))?',quote['action'])
        require(match and match[1] == recipient and expected['recipient'] == by['saved']['actor'],
                'wrong recipient')
        hp, paid, old = int(match[2]), int(match[3]), int(match[4] or 0)
        require(hp == want['temporaryHP'] == paid * expected['perPsi']
                and old == want['replaces'] and paid == want['cost']
                and amount(want['before'])-paid == amount(want['after']) == want['left'],
                'price, replacement or balance')
        recorded.append(dict(phase=want['phase'], before=amount(want['before']), spend=paid,
                             left=amount(want['after']), quotedTemporaryHP=hp, replaces=old,
                             events=[start,end], confirmedAt=commit['next']))
    require(any(e['actor']==expected['combatParticipant'] and e['verb']=='confirm' and
                'Fisticuffs' in e['action'] for e in events), 'companion action absent')
    return dict(width=run['width'], measured=recorded, restored=amount('resume'),
                commands=len(events), comparedFrames=len(screens), client=run['html'], worker=run['worker'])


def reconcile(cfg, book, baseline, losses, earned, grants, audit, extra, read):
    spec = cfg['exaltation']
    power, mode = spec['parent'],spec['mode']
    powerdata = one((p for p in book['psiPowers']['disciplines'] if p['id']==power), 'discipline')
    entry = one((p for p in powerdata['modes'] if p['id']==mode), 'mode')
    require(entry['timing']=='action' and entry['effect']['temp']=={'perPsi':6,'offset':0}
            and entry['costs']==[1,2,3,4,5] and entry['target']=={'kind':'creature'}
            and not entry['holds'] and not entry['concentration'], 'review power facts')
    require((book['progression'][0]['psi'],book['progression'][0]['limit']) ==
            (spec['pool'],spec['tierLimit'])==(4,2), 'level one')
    price_rows = baseline['catalog']['mrows']
    require([(r['cost'],r['min']) for r in price_rows if (r['power'],r['mode'])==(power,mode)] ==
            [(1,1),(2,1),(3,3),(4,5),(5,5)], 'price thresholds')
    # Distinguish an actual learned mode from a catalog hit and from the separate
    # focus option. Both roles must have an independent qualifying profile.
    owners = {}
    for seat in cfg['roles']:
        ix,p = one(((i,p) for i,p in enumerate(baseline['cases']) if p['cls']=='mystic'
                    and p['slot']==seat and p['level']==1 and p['variant']=='default'), 'profile')
        require(power in p['earned']['disciplines'] and power+'/'+mode in p['earned']['modes']
                and p['resources']['psi']['max']==4 and p['limits']==2, 'missing grant')
        j,r = one(((j,r) for j,r in enumerate(earned) if (r['cls'],r['slot'],r['level']) ==
                   ('mystic',seat,1) and r['phase']=='exploration'), 'owner sample')
        require(any(q['id']==power and mode in q['supported'] for q in r['psi'])
                and {m['cost'] for m in grants['runs'][j]['matches'] if m['id']==mode}=={1,2},
                'missing amount')
        owners[seat]={'profile31':ix,'profile54':j}
    separate = set()
    for e in grants['executions']:
        require(e['id']==mode and e['before']==4 and e['paid']==3 and e['restored'], 'one-point recovery')
        separate.add((e['seat'],e['phase']))
    require(len(grants['executions'])==4 and separate==set(product(cfg['roles'], cfg['expectedPhases'])),
            'missing independent seat or mode')
    levels = set()
    for h in losses['house']:
        exp = h['exploration']
        require(h['cmd']['mode']==mode and h['cmd']['key']==h['seat']==exp['cmd']['target']
                and exp['cmd']['id']==mode and exp['cmd']['cost']==h['cmd']['cost']==1
                and exp['after']==h['remaining']==h['pool']-1 and exp['temp']==6
                and h['effect']==[{'spell':mode,'hp':6}] and h['overLimitRejected'], 'historical control')
        levels.add((h['seat'],h['level']))
    require(len(losses['house'])==6 and levels==set(product(cfg['roles'], [1,3,5])), 'control coverage')
    missing = [(x['name'],x['k'],'exploration') for x in losses['controls'] if x.get('missing')==mode]
    missing += [(x['name'],x['seat'],'encounter') for x in losses['battles']
                if x.get('lost')==mode and x['disciplineSaved']]
    require(len(missing)==12 and set(missing)==set(product(['mine','Village','standard fixture'],
            cfg['roles'],cfg['expectedPhases'])), 'lost pre-travel ability')
    journeys = audit['journeys']
    require([j['width'] for j in journeys]==cfg['expectedWidths'] and not extra['delta']
            and journeys[-1]['receipt']==extra['priorReceipt'], 'witness lineage')
    observed_runs=[]
    for j in journeys:
        r=read('5.3/ui/proof-'+str(j['width'])+'/receipt',j['receipt'])
        require(all(r[k]==j[k] for k in ('width','html','worker','prior')), 'wrong UI proof')
        observed_runs.append(dict(audit='5.3',**observed(r,spec,j['screens'])))
    current=read('5.4/journey-current/proof-390/receipt',extra['currentReceipt'])
    require(current['width']==390 and all(current[k]==extra[k] for k in ('html','worker')), 'wrong diagnostic')
    observed_runs.append(dict(audit='5.4',**observed(current,spec,extra['slides'])))
    return {
        'scope':'Inert journey expectations only. No current build, grant or independent approval.',
        'expected':spec,'eligibleSamples':owners,'separateOnePointRestores':sorted(separate),
        'historicalControlLevels':sorted(levels),'historicalOmissions':sorted(missing),
        'traces':observed_runs,'source':['mystic/v1/catalog.ndjson#mystic/data/psiPowers/disciplines',
            '3.1/expected#catalog/mrows/407..411','3.2/actions#house','5.3/ui/example#journeys',
            '5.4/ui/grants#executions','5.4/journey-current/comparison'],
        'invariants':['No debit at preview, Cancel or stale confirmation. Commit once and refuse a duplicate debit.',
          'A stronger eligible self buffer replaces the old buffer. It does not add the two amounts.',
          'The other seat spends only its own resources. Combat, return and reload do not reset the pool.',
          'Carry a live benefit until legitimate loss or expiry. A quoted value does not prove a remaining HP balance.'],
        'requiredFollowup':[
          'Confirm original Expansion wording, recipient range, persistence and expiry. The preview and witness are scoped.',
          'Test both selected amounts at matched facts on both sides of each transition, including a House interior.',
          'Repeat the complete two-spend trip with roles reversed and compare before and after state, effect and writer IDs.',
          'Deny a non-owner, ineligible recipient, weaker replacement and locked crossing. Preserve both actors on refusal.',
          'Exercise the pending power, cancellation, interrupted confirmation, duplicate and cold restore on the candidate.',
          'Independently recheck visibility, clocks, party equipment and both widths on the approved current candidate.']}
