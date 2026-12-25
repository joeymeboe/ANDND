"""Independent check of the three earlier directional gaps. Aggregate output only."""
import json
from pathlib import Path
import re
import subprocess
import sys
import traceback
from collections import Counter

root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import atlas_verdict as V
from atlas import g,require,trusted,pin,PINS


def run():
    data=V.verified();require(data==V.build() and not data['permissions'] and not data['approvedEndings'])
    older=V.outcomes.verified();catalog=V.bundle.verified()
    pending={v['id']:v for v in older['verdicts'] if v['disposition']=='withheld'}
    require(len(older['verdicts'])-len(pending)==22 and pending.keys()==data['rows'].keys())
    require(Counter(q['mode'] for q in data['rows'].values())==dict(extra=1,compact=1,regional=1))
    units,layout,path=V.L.inputs()
    scans=V.optical.readings(units,layout);words=V.predicates.lexicon(units,layout)
    sources=trusted('outcome-sources',V.outcomes.SOURCE)
    claims=trusted('atlas-claims',V.predicates.CLAIMS)
    cases=trusted('regions-v2',V.resolution.REGIONS)['tests']
    book=V.resolution.read()
    for key,row in data['rows'].items():
        k=row['unit'];body=units[k]['text'];scan=scans[k]['layers'][0]['words']
        marker,=[m for m in claims['markers'] if m['id']==key]
        require(row['source']==g.checksum(pending[key]) and not pending[key]['binding'])
        require(row['passes']==(marker['mode']=='success') and marker['kind']=='outcome')
        group=catalog['groups'][str(row['group'])]
        entry,=[m for m in group['records'] if m['id']==row['story']]
        require(entry['role']=='story' and entry['state']=='withheld' and entry['unit']==k)
        require(entry['id']==g.checksum(['cue-outcome',k,key]))
        for name in ('threshold','verdict','span'):
            part=row[name];a,b=part['start'],part['end']
            require(part['pin']==pin(body[a:b]) and part['proof']['span']==[a,b])
            i,j=part['proof']['indices'];seq=words[k]['spans'][i:j]
            require(g.checksum(seq)==part['proof']['identity'] and all(z[5] in ('glyph','optical') for z in seq))
            if name=='span':continue
            reading=row[name+'Run'];i,j=reading['indices']
            require(reading['pin']==g.checksum(scan[i:j]) and reading['source']==part['pin'])
            require(V.syntax.word(''.join(z[5] for z in scan[i:j]))==V.syntax.word(body[a:b]))
        a=row['threshold']['start'];b=row['threshold']['end'];v=marker['offset'];z=row['verdict']['end']
        require(row['span']['start']==a and row['span']['end']==z and a<b<v<z and row['verdict']['start']==v)
        require(body[v:z].lower()==('on a success' if row['passes'] else 'on a failed save'))
        # Independent proof of the literal form, without evaluating any other
        # amounts on the page or copying any source wording into the report.
        form=V.syntax.word(body[a:b])
        prefix='dc'+str(row['option']['dc'])
        syntax,=[p for p in V.syntax.patterns() if form==prefix+p[0]]
        require(len(syntax[1])==1 and row['option']==dict(syntax[1][0],dc=row['option']['dc']))
        hits=[p for p in [*cases,*claims['extras']] if p['unit']==k and a<=p['offset']<v]
        if row['mode']=='compact':
            require(not hits and not any(e['id']==row['entry'] for e in group['records']))
            require(row['independent']['confidence']>=70 and row['option']['kind']=='skill')
            require(row['independent']['target']==pin('DC.'+str(row['option']['dc'])))
            require(row['verdict']['proof']['allOptical'])
            continue
        test,=hits
        require(test['offset']==a and test['end']==b and row['threshold']['proof']['allOptical'])
        ref,=[r for r in group['records'] if r['id']==row['entry']]
        require(ref['role']=='rule' and ref['state']=='comparison' and row['option']['kind']=='save')
        if row['mode']=='extra':
            require(test['options']==[row['option']] and g.checksum(test)==row['record'])
            i=row['thresholdRun']['indices'][1];j=row['verdictRun']['indices'][0]
            require(g.checksum([pin(body[b:v]),scan[i:j]])==row['excluded'])
            require(V.syntax.word(body[b:v])!=V.syntax.word(''.join(z[5] for z in scan[i:j])))
            continue
        require(test['checks']==[row['option']] and test['id']==row['decision'])
        previous,=[x for x in older['verdicts'] if x['binding'] and x['binding']['decision']==test['id']]
        require(row['opposite']==g.checksum(previous) and previous['direction']=='pass')
        require(test['record']==row['record']==book['rows'][test['id']]['record'])
        require(len(body[b:v].split('. '))==3 and body[b:v].startswith('. On a successful save, '))
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2',V.outcomes.ROSTER),('regional','regions-v2',V.resolution.REGIONS),('rules','rules',PINS['rules'])]}
    transfer=dict(files=files,branches=g.encode(book).decode(),raw=g.encode(data).decode(),
                  prior=g.encode(older).decode(),source=g.encode(sources).decode())
    child=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
        input=g.encode(transfer),capture_output=True,timeout=45)
    if child.returncode:
        raise SystemExit('STOP '+str(re.findall(r'atlas[_-]verdict.cjs:\d+',child.stderr.decode())[:5]))
    require(not child.stderr)
    result=json.loads(child.stdout)
    require(set(result)==set('confirmed compared outside priorCompared restores denials'.split()))
    require(all(type(v) is int and v>0 for v in result.values()))
    require(result['confirmed']==result['restores']==6 and result['compared']==result['outside']==3)
    require(result['priorCompared']==1)
    print('PASS',json.dumps(dict(result,previous=22,additional=3,directions=25,existingThresholds=2,
          compactThresholds=1,excludedAmounts=1,permissions=0,approvedEndings=0,liveCalls=0),sort_keys=True))
    print('Direction comparisons only. The original checks, withheld effects, scope and ending permissions remain unchanged.')


if __name__=='__main__':
    try:run()
    except Exception as error:
        print('STOP',type(error).__name__,[x.lineno for x in traceback.extract_tb(error.__traceback__)])
        raise SystemExit(1) from None
