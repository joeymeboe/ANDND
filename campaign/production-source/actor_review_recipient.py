"""Verify one additional editor-only receipt without changing the base bundle."""
import atlas_bundle as base
import atlas_heading_cases as H
from atlas import L,g,pin,require,trusted
from atlas_ocr import seal
from atlas_wrapped import P
import atlas_wrapped as W

RECORD='actor-review-recipient.json'
PARENTS=[base.BUNDLE,base.B.BRANCHBOOK,base.B.REGIONS,P.CLAIMS,P.REVIEW,
         H.CASES,W.WRAPPED,W.INVENTORY,*W.FILES.values()]

def prove(marker,body,page,index,scan,boxes):
    a,b=marker['span']
    require(0<=a<=marker['offset']<marker['end']<=b<=len(body) and
            marker['location'] and marker['sentence']==pin(body[a:b]))
    require(not any(h['start']<b and a<h['end'] for h in page['headings']))
    located=H.locate(index,a,b)
    require(located and not P.span(page,index,body,a,b) and not W.span(page,index,body,a,b,{}))
    first,last=located['indices']
    words=list(enumerate(index['spans'][first:last],first))
    fixed=H.repair(body,words,scan,boxes)
    proof=W.span(page,index,body,a,b,fixed)
    cue=W.span(page,index,body,marker['offset'],marker['end'],fixed)
    require(len(fixed)==1 and proof and not proof['missing'] and cue and not cue['missing'])
    require(proof['proof']['indices']==[first,last] and
            proof['lines']=={str(n):g.checksum(fix) for n,fix in fixed.items()})
    return proof,cue,{str(n):fix for n,fix in fixed.items()}

def build():
    units,layout,path=L.inputs()
    prior=base.verified()
    book=base.B.read()
    claims=trusted('atlas-claims',P.CLAIMS)
    review=P.stored()
    for data in (prior,book,claims,review):
        require(data['revision']==layout['revision'] and not data.get('permissions'))
    require(len(prior['recipients'])==3)
    marker,=[m for m in claims['markers'] if m['kind']=='revelation'
             and len(m['related'])==1 and m['id'] not in prior['recipients']
             and book['rows'][m['related'][0]]['branches'][1]['type']=='memory']
    key=marker['id'];unit=marker['unit'];decision,=marker['related']
    group,=[n for n,v in prior['groups'].items() if unit in v['units']]
    batch=prior['groups'][group]
    entry=g.checksum(['cue-revelation',unit,key])
    record,=[r for r in batch['records'] if r['id']==entry]
    item,=[r for r in batch['issues'] if r['entry']==entry]
    reason='recipient-or-condition'
    require(record==dict(id=entry,unit=unit,role='story',kind='cue-revelation',
                         state='withheld',source=g.checksum([marker,None])))
    require(item==dict(entry=entry,owner='story',reason=reason,
                       identity=g.checksum([entry,reason,record['source']])))
    page=review['pages'][unit]
    source=units[unit]
    index=P.lexicon(units,layout)[unit]
    require(index['unit']==unit and source['pin']==index['source']==batch['units'][unit]['pin'])
    proof,cue,repairs=prove(marker,source['text'],page,index,H.readings(units,layout)[unit]['layers'][0]['words'],
                            H.cropboxes(path)(source['pdf']))
    a,b=marker['span']
    row=book['rows'][decision]
    regional=trusted('regions-v2',base.B.REGIONS)
    trial,=[q for q in regional['tests'] if q['unit']==unit and a<=q['offset']<b]
    position,=[p for p in page['positions'] if p['kind']=='check' and p['identity']==decision]
    require(trial['id']==decision and trial['offset']<trial['end']<=b and
            trial['record']==row['record'] and row['unit']==unit and not row['conditions'])
    require(position['status']=='located' and g.checksum(position)==row['source'] and
            position['proof']['span']==[trial['offset'],trial['end']])
    require(row['branches']==[base.B.consequence(trial,trial[b]) for b in ('failBranch','passBranch')])
    failure,success=row['branches']
    require(success['type']=='memory' and success['audience']=='actor' and failure['type']!='memory')
    recipient=dict(decision=decision,proof=proof,record=row['record'],audience=success['audience'],
                   claim=success['claim'],unit=unit)
    return dict(format='actor-review-recipient.1',authority='comparison-only',permissions=[],
                revision=layout['revision'],parents=PARENTS,group=int(group),entry=entry,
                issue=item['identity'],prior=g.checksum(record),cue=cue,repairs=repairs,
                recipients={key:recipient},restriction='confirmed-witness-only')

PIN='b760fb127028b6025b0b29f372591c38dbdc6bbedd7881f2241bf28758c3f51b'

def verified():
    return trusted(RECORD[:-5],PIN)
