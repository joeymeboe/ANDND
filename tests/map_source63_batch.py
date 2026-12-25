"""A sealed, one-shot external test for #63.1. Only scoring opens answer content."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import time
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from campaign.mapmaking.source63 import learning, runner
import map_source63_score as grader


def seal(study, profile, out):
    cohort = study/'sealed/cohort.json'
    rows = json.loads(cohort.read_bytes())
    for field in ('id','source','publisher','grade'):
        if len(set(row[field] for row in rows)) != len(rows):
            raise ValueError('cohort repeats '+field)
    for row in rows:
        n = int(row['id'])
        if (runner.digest(study/f'paper{n}.pdf') != row['source']
                or runner.digest(study/f'sealed/grade{n}.json') != row['grade']):
            raise ValueError(f'changed benchmark input {n}')
    stamp = dict(engine=runner._fingerprint(), scorer=runner.digest(Path(grader.__file__)),
                 harness=runner.digest(Path(__file__)),cohort=runner.digest(cohort),
                 profile=learning.load(profile)['digest'] if profile else None,
                 documents=len(rows),expected=sum(r['locations'] for r in rows))
    out.mkdir(parents=True,exist_ok=True)
    path = out/'lock.json'
    if path.exists():
        if json.loads(path.read_bytes()) != stamp:
            raise ValueError('input or engine changed after freeze')
    else:
        with path.open('x') as stream:
            json.dump(stamp,stream,sort_keys=True)
    return rows,stamp


def evaluate(study, profile, out, freeze_only=False):
    rows, version = seal(study,profile,out)
    if freeze_only:
        print(json.dumps(version))
        return
    # Exclusive tickets persist even after a crash. No retry repairs a bad grade.
    for row in rows:
        n = int(row['id'])
        attempt = out / str(n)
        if attempt.exists():
            if not (attempt/'attempt.json').exists():
                raise ValueError(f'interrupted attempt {n} requires audit')
            continue
        attempt.mkdir()
        started = time.monotonic()
        try:
            report=runner.interpret([study/f'paper{n}.pdf'],attempt,profile=profile)
        except Exception as exc:
            outcome = dict(error=type(exc).__name__,seconds=round(time.monotonic()-started,3))
        else:
            counts = report['metrics']['counts']
            if (report['engine'] != version['engine'] or report['regionProfile'] != version['profile']
                    or report['sources'][0]['sha256'] != row['source'] or
                    any(counts[x] for x in ('cached','feedback','priorityOverrides'))):
                raise ValueError('trial protocol violation')
            outcome = dict(run=report['run'],digest=report['digest'])
        runner._write(attempt/'attempt.json',outcome)
    # All original attempts must finish before accessing even the first answer.
    seal(study,profile,out)
    summaries = []
    for row in rows:
        n = int(row['id'])
        attempt = out/str(n)
        token = json.loads((attempt/'attempt.json').read_bytes())
        key = json.loads((study/f'sealed/grade{n}.json').read_bytes())
        if len(key['labels']) != row['locations']:
            raise ValueError('grading count mismatch')
        if 'error' in token:
            summaries.append(dict(**row,**token,expected=row['locations'],located=0,correct=0,
                                  wrong_or_extra=0,missed=row['locations'],state='failed'))
            continue
        file, = list((attempt/'runs').glob('*.json'))
        report=json.loads(file.read_bytes())
        info={k:v for k,v in report.items() if k not in ('digest','run','metrics')}
        if runner._hash(info)!=token['digest'] or report['run']!=token['run']:
            raise ValueError('trial artifact changed')
        measured = grader.score(key,report)
        stats = report['metrics']['counts']
        flags = sorted({d.partition(' (')[0] for p in report['pages'] for d in p['diagnostics']
                        if 'fallback' in d or 'unavailable' in d})
        summaries.append(dict(**row,**measured,state=report['state'],result=report['digest'],
                              conflicts=stats['conflicts'],unresolved=stats['unresolved'],
                              semantic=stats['semanticRegions'],crops=stats['visualCrops'],
                              detail=stats['resolutionRetries'],flags=flags))
    totals={k:sum(r[k] for r in summaries) for k in ('expected','located','correct','wrong_or_extra','missed')}
    totals['seconds']=round(sum(r['seconds'] for r in summaries),3)
    runner._write(out/'results.json',dict(lock=version,totals=totals,cases=summaries))
    print(json.dumps(totals))


if __name__ == '__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('study',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--profile',type=Path)
    parser.add_argument('--freeze-only',action='store_true')
    a=parser.parse_args()
    evaluate(a.study,a.profile,a.output,a.freeze_only)
