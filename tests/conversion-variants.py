"""Controlled source comparisons. Private bytes stay inside the two workers."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
from itertools import product
import json
import subprocess
import sys

from conversion_variant_oracle import verify_variant

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from campaign.conversion import variants as v

src = v.src
require = src.require


def plan(items):
    cases = []
    oracle = []
    for item in items:
        for active,support,pair in product([False,True],[False,True],[(1,2),(20,19),(18,4)]):
            actor = 'guard' if active and item['policy']=='equipment' else 'mage'
            tool = item['policy']=='trained'
            play = 'exercise'+str(len(cases))
            help_check = tool and support
            bless = not tool and support
            aid = (dict(helper='guard',qualified=True,access=True,productive=True,available=True)
                   if help_check else dict(bless=True) if bless else None)
            facts = [dict(id=actor if p['subject']=='actor' else play, subject=p['subject'],
                          key=p['key'],value=p['is']) for p in item['all']]
            facts.append(dict(id=actor,subject='actor',key=item['modifier']['key'],value=active))
            ctx = dict(play=play,task=item['id'],proof=item['proof'],trigger=item['trigger'],
                       actor=actor,support=aid,facts=facts)
            faces = list(pair) if help_check!=active else [pair[0]]
            cases.append(dict(ctx=ctx,faces=faces,bonus=dict(bless=2) if bless else {}))
            oracle.append((item['check'],actor,active,support,faces,tool))
    return cases,oracle


def worker(data):
    result = subprocess.run(['node','tests/conversion-variants.cjs'],cwd=ROOT,
                            input=src.encoded(data),capture_output=True,timeout=30)
    require(result.returncode==0 and not result.stderr)
    return json.loads(result.stdout,object_pairs_hook=src.unique)


def main():
    inputs,review,policies,prior = v.verified()
    out = v.compile_variants(inputs,review,policies)
    raw = src.encoded(out)
    require(raw==src.encoded(v.compile_variants(inputs,v.load(),policies)))
    rejected = 0
    def refuse(fn):
        nonlocal rejected
        try:
            fn()
        except (TypeError,KeyError,IndexError,ValueError):
            rejected += 1
            return
        raise AssertionError('Accepted inconsistent comparison')
    old = {r['pdf']:r['offset'] for book,_ in inputs[-1].values() for r in book['rows']}
    for i,original in enumerate(review['rows']):
        for mutate in [lambda r:r.update(offset=old[r['pdf']]),lambda r:r.update(cue='wrong'),
                       lambda r:r.update(pageHash='wrong'),lambda r:r.update(stripHash='wrong'),
                       lambda r:r.update(approved=True),lambda r:r['modifier'].update(mode='advantage'),
                       lambda r:r['modifier'].update(key='different'),lambda r:r['all'].clear(),
                       lambda r:r['onFail'].update(audience='present'),lambda r:r['check'].update(dc=1)]:
            bad = deepcopy(review)
            mutate(bad['rows'][i])
            refuse(lambda:v.compile_variants(inputs,bad,policies))
    refuse(lambda:v.compile_variants(inputs,review,('trained','equipment','fixed')))
    cases,oracle = plan(out['items'])
    payload = dict(text=raw.decode(),head=sha256(raw).hexdigest(),trials=cases)
    first = worker(payload)
    again = worker({**payload,'prior':first['records']})
    require(first==again)
    results = []
    for (spec,actor,active,support,faces,tool),receipt in zip(oracle,again['records'],strict=True):
        result = receipt['result']
        for key in ('locked','done'):
            cp = receipt[key]
            require(cp['head']==sha256(cp['text'].encode()).hexdigest())
        require(json.loads(receipt['done']['text'])['entries'][-1]['result']==result)
        verify_variant(spec,actor,active,support,faces,result,trained_tool=tool)
        refuse(lambda:verify_variant(spec,actor,active,support,faces,
                                      {**result,'total':result['total']+1},trained_tool=tool))
        results.append(result['success'])
    require(len(results)==36)
    for i in range(0,len(results),3):
        require(results[i] is False and results[i+1] is True)
    require(src.digest(src.PRIVATE/'outcomes.json')==prior)
    require(src.digest(src.STAGE/'queue/review-queue.json')==src.BASE)
    print(json.dumps(dict(extraDecisions=len(review['rows']),totalChecks=len(old)+len(inputs[0]['rows'])+3,
                          totalPages=len(old)+len(inputs[0]['rows']),trials=len(cases),
                          verifiedRestores=len(cases)*2,deniedByHost=first['denials'],
                          refusedInputsAndResults=rejected,approvedAreas=0),sort_keys=True))


if __name__=='__main__':
    try:
        main()
    except Exception:
        raise SystemExit('FAIL controlled comparison. Check the private review and reference.') from None
