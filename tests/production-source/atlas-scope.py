"""Independently verify scoped authoring citations. Public output is aggregate only."""
import sys,json
from pathlib import Path
from collections import Counter
from copy import deepcopy
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas import L,g,require,get
from atlas_ocr import seal
import atlas_scope as scope

def audit():
    data=scope.assemble()
    require(seal(scope.FOLDER,'scope.json',data)==scope.SCOPE)
    revision=data['revision']
    survey,panel=scope.registers(revision)
    require(data==scope.source_index() and not data['permissions'])
    units=L.inputs()[0]
    count=Counter()
    index={x['id']:x for x in get('anchors')['keys']}
    figures={x['id']:x for x in panel['evidence']}
    for section in survey['scopes']:
        s=data['scopes'][str(section['id'])]
        require(s['region']==section['region'] and s['source']==g.checksum(section))
        for c,proof in zip(s['citations'],section['evidence'],strict=True):
            a,b=c['span']
            require(c['unit']==proof['unit'] and c['span']==proof['span'])
            require(scope.pin(units[c['unit']]['text'][a:b])==c['signature'])
            require(a<=c['proof']['span'][0]<c['proof']['span'][1]<=b)
            count['cues']+=1
            count['opticalCues']+=c['proof']['allOptical']
        if section['panels']:
            r,=[x for x in panel['ranges'] if x['anchor'] in section['evidence']]
            require(set(r['keys'])==set(section['keys']) and r['plans']==section['panels'])
            require((r['status']=='panel-set')==(len(section['panels'])>1))
        for tag in section['keys']:
            a=index.pop(tag)
            if len(section['figures'])>1 or len(section['panels'])>1 or a['status']=='bounded.partial':
                require(tag not in data['approved'])
                count[data['holds'][tag]['reason']]+=1
                continue
            f,=section['figures']
            plate=figures[f]
            require(plate['state']=='pending' and plate['region']==s['region'])
            item=data['approved'][tag]
            require(item['figure']==f and item['unit']==a['unit'] and item['kind']==a['kind'])
            require(item['source']==units[a['unit']]['pin'] and tag not in data['holds'])
            count['approvedCitations']+=1
            count['singlePanel']+=len(section['panels'])==1
    require(not index)
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:count['refusals']+=1
        else:raise AssertionError
    served=set()
    for r in survey['regions']:
        region=r['id']
        expected={tag for s in survey['scopes'] if s['region']==region for tag in s['keys']}-set(data['holds'])
        if not expected:
            deny(scope.project,'map-citations',revision,region)
            continue
        packet=scope.project('map-citations',revision,region)
        require(set(packet['keys'])==expected and not expected.intersection(served))
        served.update(expected)
        require(scope.accept(packet,revision,region) and not packet['permissions'])
        count['regions']+=1
        deny(scope.project,'map-citations','earlier',region)
        deny(scope.project,'travel',revision,region)
        for field in ('permissions','authority','region','revision','source','keys'):
            changed=dict(packet)
            changed[field]=['walk'] if field=='permissions' else 'other'
            deny(scope.accept,changed,revision,region)
        tag=next(iter(expected))
        for field in packet['keys'][tag]:
            changed=deepcopy(packet)
            changed['keys'][tag][field]='other'
            deny(scope.accept,changed,revision,region)
        other=next(iter(data['holds']))
        changed=deepcopy(packet)
        changed['keys'][other]=changed['keys'][tag]
        deny(scope.accept,changed,revision,region)
    require(served==set(data['approved']) and count['approvedCitations']==364 and count['multiple']==157 and count['partial']==15)
    for field in data:
        altered=dict(data);altered[field]=None
        deny(scope.select,altered,'map-citations',revision,region)
    print('PASS',json.dumps(dict(count,sourceGroups=len(survey['regions']),figures=len(figures),
          surveyLeads=len(survey['leads']),scopes=len(survey['scopes']),geometry=0,travel=0,play=0),sort_keys=True))
    print('PASS source attribution only',scope.SCOPE)
if __name__=='__main__':
    try:audit()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
