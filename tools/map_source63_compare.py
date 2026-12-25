"""Compare two sealed runs and audit new evidence without opening any answer key."""
from collections import Counter
from pathlib import Path
import argparse
import json
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.runner import _hash

METRICS = ('expected','located','correct','wrong_or_extra','missed')
COUNTS = ('pages','failed','cached','feedback','priorityOverrides','visualCrops',
          'resolutionRetries','proposals','paddleVotes','tesseractVotes','agreements',
          'disputes','adjudicated','supported','templateMatches','merged','added',
          'replaced','withheld','excludedTables')


def load(path):
    return json.loads(path.read_bytes())


def require(test, problem):
    if not test:
        raise ValueError(problem)


def compare(before, after):
    a,b = [load(p/'results.json') for p in (before,after)]
    for key in ('cohort','scorer','harness','documents','expected'):
        require(a['lock'][key]==b['lock'][key],'different '+key)
    require(load(after/'lock.json')==b['lock'] and b['lock']['profile'] is None,'invalid freeze')
    previous={c['id']:c for c in a['cases']}
    ids={c['id'] for c in b['cases']}
    require(ids==previous.keys() and len(ids)==len(b['cases'])==b['lock']['documents'],'case roster')
    delta=[]
    totals, methods = Counter(),Counter()
    for row in b['cases']:
        case = row['id']
        old = previous[case]
        require(all(row[k]==old[k] for k in ('source','grade','expected','publisher')),'case changed')
        folder = after/str(case)
        ticket = load(folder/'attempt.json')
        runs = list((folder/'runs').glob('*.json'))
        if 'error' in ticket:
            require(row['state']=='failed','failure not reported')
            totals['failedAttempts']+=1
        else:
            require(len(runs)==1,'extra/missing attempt')
            run = load(runs[0])
            payload={k:v for k,v in run.items() if k not in ('digest','run','metrics')}
            require(_hash(payload)==row['result']==ticket['digest']==run['digest'],'changed report')
            require(run['run']==row['run']==ticket['run'] and run['engine']==b['lock']['engine']
                    and run['regionProfile'] is None and len(run['sources'])==1
                    and run['sources'][0]['sha256']==row['source'],'wrong engine or source')
            counts=run['metrics']['counts']
            require(not any(counts[k] for k in ('cached','feedback','priorityOverrides'))
                    and not run['permissions'] and not run['exclusions'],'unexpected input')
            require(counts['proposals']==sum(counts[k] for k in ('merged','added','replaced','withheld')),
                    'unaccounted marker decisions')
            totals.update({k:counts[k] for k in COUNTS})
            methods.update(l['method'] for l in run['locations'])
            for page in run['pages']:
                if page.get('textRecovery'):
                    totals['rasterTextChecks']+=1
                    totals['rasterTextReplacements']+=int('used' in page['textRecovery'])
                for item in page['independent']['crops']:
                    if 'review' in item and len({v['text'] for v in item['votes'] if v['method']!='page-template'})>1:
                        totals['reviewedDisputes']+=1
                        totals['supportedDisputes']+=int(item.get('basis')=='clip-dispute')
        delta.append(dict(id=case,**{k:row[k]-old[k] for k in METRICS}))
    for report in (a,b):
        for k in METRICS:
            require(sum(row[k] for row in report['cases'])==report['totals'][k],'invalid totals')
    return dict(cohort=b['lock']['cohort'], baseline=a['lock']['engine'],engine=b['lock']['engine'],
                attempts=len(delta), counts=dict(totals), linkedMethods=dict(methods), delta=delta,
                needReview=sum(bool(r['missed'] or r['wrong_or_extra']) for r in b['cases']))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline',type=Path)
    parser.add_argument('current',type=Path)
    args=parser.parse_args()
    print(json.dumps(compare(args.baseline,args.current),indent=2,sort_keys=True))
