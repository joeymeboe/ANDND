"""Cross-check a reviewed power against inert, independently recorded source facts.

Produces the authoring record and an obligation list, never active grants.
No executable input, saves, new source parsing or gameplay discovery.
"""
from hashlib import sha256
import json
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]/'evidence/production/universal-effects/r1'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def make():
    pins = {}

    def load(name, pin):
        path = BASE/name
        require(path.resolve(strict=True) == path and path.stat().st_nlink == 1, name)
        data = path.read_bytes()
        require(sha256(data).hexdigest() == pin, 'Reopen '+name)
        pins[name] = pin
        return json.loads(data)

    joined = load('1/joined.json','c3cf09b43cdfc16042f994f606c315917e94635793615e08de6dd56f1a01120a')
    def reference(name):
        return load(name, joined['pins'][name])

    trip = reference('1.2/exaltation.json')
    source = reference('1.2/sources.json')
    roster = reference('1.2/inventory.json')
    review = load('5.2/review.json','2645676a7b958f2e50c9bfbac7ceb391db7e847b8a3de87b983550a5b60bb80c')
    coverage = load('5.2/coverage.json', review['pins']['evidence/production/universal-effects/r1/5.2/coverage.json'])
    decision = load('5.5-source.json','05bfef3d4098482db002bec1c821c7e5d66940e1fa9056eaf5fe545e654e889f')
    result = load('suites/ward/acceptance.json','08c7b787fc6e6ced0167e884de98ebea28fdd36bd92f1808a22a1f57f40aa3f9')
    rule = load('5.5/ruling.json','866a9d37d8890bcdaf1cbfaa9420886959d1c920be8bfc1616f7f0431da836b4')
    registration = load('5.5/registration.json','187aba8dc8c4ebf50eae748b0b3ce4a45082ab29c2bb18d5aa14e1c818a14c5b')
    require(all(r['reviewer']=='chat4' and r['accepted'] for r in (review,decision,result)), 'Reviewer')
    proposal = load('suites/ward/proposal.json',result['proposal'])
    name = 'suites/ward/protect.json'
    plans = load(name,proposal['pins']['evidence/production/universal-effects/r1/'+name])
    definition = load('5.5/definition.json','70e02f2ff7653ccbd2a3e24c4eb40e72797d2e2ba23887501f2a39b8f4e2c420')
    require(all(p['input']['definition']==definition for p in plans), 'More than one definition')
    expected = trip['expected']
    parent, mode = expected['parent'], expected['mode']
    key = parent+'/'+mode
    group = coverage['powerModes'][key]
    require(group['table']=='prices' and not group['holds'], 'Review definitions')
    choices = coverage['identities'][parent]['links']['choiceFields']
    terms = sha256(json.dumps(definition,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    require(registration == dict(parent=parent, mode=mode, id=definition['id'], source=definition['source'],
                                 edition=rule['edition'], issuer='owner.selection', fields=choices, terms=terms),
            'Choice or terms mismatch')
    require((rule['parent'],rule['mode']) == (parent,mode) and rule['grantsToPlayers'] is False,
            'Rule scope')
    require(definition['each']==expected['perPsi'] and
            definition['range']==dict(reach=dict(atoms=rule['rangeFeet'],unit='space.foot'),
                                      metric='axial',requireLine=True) and
            definition['replacement']==rule['replacement']=='increase', 'Grant or selector')
    require(len(definition['tiers']) == len(group['rows']), 'Lost catalog price')
    for i,tier in zip(group['rows'],definition['tiers']):
        fact = source['prices'][i]
        require(fact == dict(concentration=False,cost=tier['cost'],duration='instant',holds=[],
                             min=tier['level'],mode=mode,power=parent,source='expansion',
                             target={'kind':definition['target']},timing='action'), 'Check price '+str(i))
    observed = []
    for i,entry in enumerate(roster['profiles31']):
        if key not in entry.get('earned',{}).get('modes',[]):
            continue
        require(parent in entry['earned']['disciplines'] and entry['cls']=='mystic', 'Unproved parent')
        eligible = [r for r in group['rows'] if source['prices'][r]['min']<=entry['level']
                    and source['prices'][r]['cost']<=entry['limits']]
        observed.append([i,eligible])
    require(observed == group['earned'], 'Lost or invented profile')
    require(all(not decision[k] for k in ['executableApproval','gameplay','taskComplete']), 'Recheck holds')
    return dict(task='5.5', active=False, inputs=pins, definition=definition,
                mapping=dict(parent=parent,mode=mode,source=definition['source'],operation=definition['id']),
                selectionFields=choices,registration=registration,projectRule=rule,
                evidence=dict(priceRows=group['rows'], historicalEligibilityOnly=observed,
                              positions=trip['eligibleSamples'], comparisonInputs=len(plans)),
                activationRequires=['actual earned choice and issuer for this actor and head',
                                    'current source edition and real creator ownership',
                                    'verified live payment, recovery and independent journey'],
                historicalDecision=decision['gaps'], sources=decision['sources'], scope='inert authoring only')


if __name__ == '__main__':
    print(json.dumps(make(),indent=2,sort_keys=True))
