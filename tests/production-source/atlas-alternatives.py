"""Validate qualification and explicitly adjacent alternatives without exporting text."""
import json,re,sys,traceback
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_alternatives as A
from atlas import require,pin
def run():
    evidence=A.verified()
    require(evidence==A.build() and evidence['permissions']==[])
    base=A.P.checked()
    prior=A.P.verified()
    units=A.L.inputs()[0]
    revision=evidence['revision']
    require(set(evidence['owners'])==set(prior['held']))
    counts=Counter()
    def reject(f,*args):
        try:f(*args)
        except ValueError:counts['denials']+=1;return
        raise AssertionError
    reject(A.Comparison,'story',revision,1)
    reject(A.Comparison,'editor','old',1)
    reject(A.Comparison,'editor',revision,True)
    readers=[A.Comparison('editor',revision,k) for k in range(25)]
    for i,claim in evidence['owners'].items():
        k=claim['group']
        reject(readers[k].offer,i)
        if i in evidence['qualifiers']:
            c=base['contexts'][claim['context']]
            f=evidence['qualifiers'][i]
            z=f['evidence']
            txt=units[c['unit']]['text'][z['start']:z['end']]
            require(z['pin']==pin(txt) and z['proof']['allOptical'])
            prev,word=txt.casefold().split()
            require(word=='if')
            expected={'only':'necessary','even':'concessive','as':'simile'}.get(prev,'indirect')
            require(f['mode']==expected and claim['disposition']=='qualifier-only')
            counts[expected]+=1
        elif i in evidence['pairs']:
            rule=evidence['pairs'][i]
            name=rule['authority']
            earlier=base['rows'][name]
            require(earlier['mode']=='positive' and not earlier['unlinked'] and name not in prior['overrides'])
            a,b=(base['contexts'][sid] for sid in (earlier['context'],claim['context']))
            require(a['unit']==b['unit']==rule['unit'] and b['start']==a['end']+1)
            body=units[b['unit']]['text']
            require(body[a['end']-1:b['start']+11].lower()=='. otherwise, ')
            require(rule['no']['pin']==pin(re.sub(r'^\W+|\W+$','',body[b['start']+11:b['end']-1])))
            require(rule['term']==earlier['cause'] and rule['yes']==earlier['effect'])
            require(all(rule[key]['proof']['allOptical'] for key in ('term','yes','no','whole')))
            reader=readers[k]
            ticket,=[q for q in reader.cases() if q['term']==earlier['cause']['pin']]
            for truth,expected in [(True,earlier['effect']['pin']),(False,rule['no']['pin']),(None,None)]:
                result=reader.decide(ticket,truth)
                require(result['comparison']==expected and result['permissions']==[])
                require((result['status']=='pending')==(truth is None))
                counts['comparisons']+=1
            for t in [0,1,'false',True+0.0,{},[]]:reject(reader.decide,ticket,t)
            reject(reader.decide,{**ticket,'term':rule['no']['pin']},True)
            reject(reader.decide,{**ticket,'authorize':True},False)
            reject(readers[(k+1)%25].decide,ticket,True)
            counts['adjacent']+=1
        else:counts[claim['disposition']]+=1
    require(sum(len(r.cases()) for r in readers)==counts['adjacent']==2)
    require(len(evidence['owners'])==834 and len(evidence['qualifiers'])==36)
    print('PASS',json.dumps(dict(counts),sort_keys=True))
    print('All previous holds retain their original identifiers. No qualifier alone permits an effect. No text, grants or play state exported.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
