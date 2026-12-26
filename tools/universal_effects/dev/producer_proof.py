"""Join inert browser, replica and source observations. Never executes a candidate.
The result enumerates exercised cases, not full feature or branch acceptance.
"""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[3]
PROOF = ROOT/'evidence/production/universal-effects'
MOBILE = PROOF/'dev74'
SEATS = ('hero', 'ally')


def require(cond, reason):
    if not cond:
        raise ValueError(reason)


def inspect(tag):
    require(re.fullmatch('phone[0-9]+', tag), 'fresh mobile evidence only')
    pins = {}

    def read(path, expected=None):
        raw = path.read_bytes()
        pin = sha256(raw).hexdigest()
        pins[str(path.relative_to(ROOT))] = pin
        require(expected is None or expected == pin, 'changed '+path.name)
        return json.loads(raw)

    base = MOBILE/tag
    proof = read(base/'forward.json')
    plan, review, result = [read(base/key, proof['pins'][key])
                            for key in ['proposal.json', 'review.json', 'result.json']]
    require(review['reviewer']=='chat4' and review['accepted'] and not review['gaps']
            and review['proposal']==result['proposal']==proof['pins']['proposal.json']
            and result['review']==proof['pins']['review.json'] and result['exit']==0, 'review')
    def from_plan(p):
        return read(p,plan['inputs'][str(p.relative_to(ROOT))]['sha256'])

    ledger = from_plan(PROOF/'r1/5.2/coverage.json')
    declarations = from_plan(Path(__file__).parent/'packs/instants.json')
    catalogs = [ROOT/k for k in plan['inputs'] if re.fullmatch(
        r'evidence/production/universal-effects/dev74/enroll[0-9]+/catalog.json',k)]
    path, = catalogs
    catalog = from_plan(path)
    issued = from_plan(path.with_name('acceptance.json'))
    require(issued['reviewer']=='chat4' and issued['accepted'] and not issued['gaps'] and
            issued['catalog']==pins[str(path.relative_to(ROOT))], 'unverified enrollment')
    obs = result['observed']
    grant = result['grants']
    require(not obs['errors'] and grant['catalog']==catalog['package']['output']
            and all(proof['edition'][k]==v for k,v in grant['binding'].items()), 'binding')
    require(len(grant['profiles'])==2 and {r['holder'] for r in grant['profiles']}==set(SEATS), 'holders')
    for p in grant['profiles']:
        require({k:v for k,v in p.items() if k!='holder'}==
                dict(armor=1,ranged=2,damage=2,twoHands=0,shield=2,offhand=-2), 'equipped projection')
    modes = {v['power']:v for v in catalog.get('focus',[])}
    if modes:
        roster=grant['focuses']
        require(len(roster)==6 and {(r['actor'],r['order']) for r in roster}==
                {(k,n) for k in SEATS for n in ('wu-jen','immortal','awakened')}, 'focus grants')
        require({r[key] for r in roster for key in ['first','second']}==set(modes),'missing comparison')
        for item in roster:
            def against(id):
                return [3 if k in modes[id].get('resists',[]) else 7
                        for k in ('fire','cold','acid','poison','psychic','slashing')]
            require(item['denied'] and item['physical']==7 and item['wards']==against(item['first'])
                    and item['now']==against(item['second']),'resisted damage or source replacement')
    sheet_rows = {}
    for feature in catalog['features']:
        k='fighter/class-style/'+feature
        row, = [r for r in ledger['selections'] if r['key']==k]
        require('style-'+feature in row['grant'] and row['status']=='reconstruction', 'selection')
        sheet_rows[k]=row['row']

    prices = set()
    lookup = {}
    for d in declarations:
        key = d['id']
        expected = ['prices',d['row'],key,key,0,'witness']
        require(ledger['priceIndex'][d['row']]==expected,'price index')
        for seat in SEATS:
            row, = [v for v in grant['talents'] if v['actor']==seat and v['id']==key]
            require(all(row[x]==d[x] for x in ('die','types','save','label')),'ability projection')
            lookup[seat,d['label']]=row
    for r in grant['results']:
        require(r['prices']==[1,2] and r['psi']==[4,3,1] and r['temporary']==[6,12], 'protection')
    for n in ledger['powerModes']['exp-mantle-of-pride/exp-exaltation']['rows']:
        if ledger['priceIndex'][n][4] in grant['results'][0]['prices']:
            prices.add(n)

    focuses = []
    saves = []
    seen = set()
    for peer in result['desktop']:
        seat,width = peer['seat'],peer['width']
        require(peer['match'] and peer['refused'] and peer['guards']==4 and peer['ack']==2, 'replica')
        group = [v for v in obs['observations'] if (v['seat'],v['width'])==(seat,width)]
        def row(label):
            value, = [v for v in group if v['label']==label]
            return value
        for label in ('before-fight','battle','victory','return','offline','reconciled'):
            require(row(label)['story']==dict(alarm=label!='before-fight',count=1,heard=True,who=['host']),
                    'duplicate or missing story effect at '+label)
        require(peer['head']==row('reconciled')['head'] and row('reconciled')['matched'],'head')
        ready, aimed, after = (row(k) for k in ('talent-ready','aim','talent'))
        if modes:
            before, active = row('before-focus'),row('focus')
            selected = active['focus'][seat]
            require(selected in modes and before['bonus']==1 and active['bonus']==0
                    and before['actions']==active['actions']==1 and before['psi']==active['psi']
                    and before['draws']==active['draws'] and before['focus'][seat] is None
                    and after['focus'][seat]==selected and after['bonus']==0
                    and peer['focusGuards']==3, 'bonus or offer mismatch')
            require(row('offline')['focus']==row('return')['focus'] and
                    row('offline')['focus'][seat]==(selected if row('offline')['hp'][seat] else None),
                    'focus recovery')
            focuses.append(dict(seat=seat, width=width, power=selected, row=modes[selected]['row']))
        require(ready['head']==aimed['head'] and ready['actions']==1 and after['actions']==0
                and ready['psi']==after['psi'] and after['actor']==ready['actor']==seat
                and after['serial']==ready['serial']+1 and after['room']==ready['room'], 'mutation or debit')
        _, name, roll, status, *damage = after['events'][-1].split(' · ')
        ability = lookup[seat,name]
        d, = [v for v in declarations if v['id']==ability['id']]
        match = re.fullmatch(r'([A-Z]{3}) save (\d+) ([+−]) (\d+) = (-?\d+) vs DC (\d+)',roll)
        require(match and match[1].lower()==d['save'],'wrong saving throw')
        die = int(match[2])
        bonus = int(match[4])*(1 if match[3]=='+' else -1)
        dc = int(match[6])
        require(1<=die<=20 and die+bonus==int(match[5]) and dc==ability['dc']
                and status==('Saved' if die+bonus>=dc else 'Failed'), 'save comparison')
        delta = ready['enemy']-after['enemy']
        require(after['draws']-ready['draws']==(1 if status=='Saved' else 2), 'extra draws')
        if status=='Saved':
            require(not damage and delta==0, 'damage after save')
        else:
            require(len(damage)==2 and damage[0]==f"1d{d['die']} ({delta})" and 0<delta<=d['die']
                    and any(damage[1]==f"{delta} {k} damage" for k in d['types']),'damage mismatch')
        prices.add(d['row'])
        seen.add((seat,width))
        saves.append(dict(seat=seat,width=width,power=d['id'],rolled=die,bonus=bonus,dc=dc,status=status,damage=delta))
    require(seen=={(k,w) for k in SEATS for w in [320,390]}, 'journeys')
    earned = {k:r for k,r in ledger['powerModes'].items() if r['earned']}
    remaining = {k:[n for n in r['rows'] if n not in prices] for k,r in earned.items()}
    next_rows = [k for k,v in remaining.items() if v]
    return dict(scope='Observations for the current first-level adventure only. No full conversion credits.',
                pins=pins, fightingStyles=sheet_rows, saves=saves, priceExamples=sorted(prices),
                camp=[r['definition'] for r in catalog['story']], decisions=proof['decisions'],
                **({'focusExamples':focuses} if modes else {}),
                refusalProbes=sum(v['guards']+v.get('focusGuards',0) for v in result['desktop']),
                recordedLosses=len(obs.get('defeats',[])), fullTaskVerdict=None,
                frozen=dict(counts=ledger['counts'], prices=dict(Counter(r[5] for r in ledger['priceIndex'])),
                            outstandingForms=sorted(k for k,r in ledger['forms'].items() if r['needs']!='witness'),
                            earnedModesWithOutstandingPrices=next_rows,
                            remainingPricesByEarnedMode=remaining))


if __name__=='__main__':
    print(json.dumps(inspect(sys.argv[1]),indent=2,sort_keys=True))
