"""Independently account for all scanned words, image exceptions and proof bindings."""
import sys,json,re
from pathlib import Path
from collections import Counter
from copy import deepcopy
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_review3 as review
import atlas_lexicon as lex
import atlas_precision as detail
from atlas_ocr import readings, FOLDER, INVENTORY, seal
from atlas import L,g,require,trusted,ATLAS,pin
from atlas_views import POSITIONS

def audit():
    if '--render' in sys.argv:
        require(lex.build()[0]==lex.LEXICON)
        require(seal(FOLDER,'review.json',review.build())==review.REVIEW)
        require(seal(FOLDER,'precision.json',detail.compile_controls())==detail.PRECISION)
    units,layout,path=L.inputs()
    optical=readings(units,layout)
    pages=lex.lexicon(units,layout)
    register=review.stored()
    secondary=detail.precision()
    geometry=trusted('atlas-positions',POSITIONS)
    original=trusted('atlas',ATLAS)
    slots=review.cited()
    require(set(pages)==set(optical)==set(units)==set(register['pages']))
    counts=Counter()
    for r in layout['groups']:
        if not r['review']:continue
        group,=[a for a in register['groups'] if a['group']==r['group']]
        require(group['units']==r['review'])
        expected={','.join(units[k]['risks']) or 'ordinary' for k in r['review']}
        for item in group['controls']:
            expected.remove(item['layout'])
            k=item['unit']
            require(k in r['review'] and item['proof']==register['pages'][k]['raster'])
            require(r['layoutSamples'][item['layout']]==k)
            if item['word'] is not None:
                require(pages[k]['spans'][item['word']][5]=='optical')
                counts['opticalSamples']+=1
            else:counts['rasterSamples']+=1
        require(not expected)
        counts['groups']+=1
    matched=set()
    for k,u in units.items():
        row=register['pages'][k];frame=optical[k]['layers'][0];doc=pages[k]
        require(row['digest']==g.checksum(optical[k]) and doc['raster']==frame['pixels'])
        require(row['unit']==k and row['raw']==u['pin'] and row['review']=='authoring-only')
        require(row['imageOnly']==(not u['text']))
        counts['primaryDetections']+=len(frame['words'])
        if row['imageOnly']:
            require(len(optical[k]['layers'])==3 and not doc['spans'] and doc['pairs']==row['imageEvidence'])
            for i,seen in doc['pairs']:
                n=optical[k]['layers'][2]['words'][i]
                require(n[4]>=60 and len(lex.norm(n[5]))>=2)
                for layer,j in seen:
                    a=optical[k]['layers'][layer]['words'][j]
                    require(a[4]>=60 and lex.norm(a[5])==lex.norm(n[5]))
                counts['imageMatches']+=1
            counts['imageOnly']+=1
        words=[m for m in re.finditer(r'\S+',u['text']) if re.search('[a-zA-Z0-9]',m[0])]
        errors=dict(row['exceptions'])
        for i,(w,v) in enumerate(zip(words,doc['spans'],strict=True)):
            a,b,first,last,box,state,m=v
            require(w.span()==(a,b))
            counts['lexical']+=1
            if state=='optical':
                require(first<=last and m is not None)
                q=frame['words'][m]
                require(q[4]>=60 and lex.iou(q,box)>=300 and lex.norm(q[5])==lex.norm(w[0]))
                counts['wordMatches']+=1
            else:require(m is None)
            if i in errors:counts['heldWords']+=1
            else:require(state in ('optical','glyph'))
        check=secondary['pages'].get(k,dict(split=[],disputes=[],candidates=[]))
        require(dict((x['index'],x['reason']) for x in check['split'])==errors)
        counts['splitReopened']+=sum(bool(x['parts']) for x in check['split'])
        for evidence in check['disputes']:
            require(evidence['ink']==0 and evidence['permission']=='withheld')
            counts['unreadableCrops']+=1
        for h,(line,title) in zip(row['headings'],u['headings'],strict=True):
            require(h['line']==line and h['token']==pin(title))
            if h['status']=='located':
                require(lex.norm(u['text'][h['start']:h['end']])==lex.norm(title))
                counts['headings']+=1
            else:counts['heldHeadings']+=1
        for decision in check['candidates']:
            def match(r):
                return len(r)==1 and r[0][2]>=60 and pin(r[0][1])==decision['expected']
            accepted=match(decision['whole']) and match(decision['local'])
            require((decision['state']=='corroborated')==accepted)
            counts['supportedTags' if accepted else 'heldTags']+=1
        for link in row['links']:
            require(link['id'] not in matched)
            matched.add(link['id'])
            if link['basis']!='layer':require(not link['proof'] and link['status']=='annotation')
            counts['link'+link['status'].title()]+=1
        for j,(q,geo) in enumerate(zip(row['positions'],geometry['pages'].get(k,{}).get('spans',[]),strict=True)):
            require(q['position']==j and q['geometry']==g.checksum(geo) and q['kind']==geo['kind'])
            identity,span=slots[k].pop((geo['kind'],geo['offset']))
            require(identity==q['identity'])
            if q['proof']:
                require(span and q['proof']==lex.locate(doc,*span))
                a,b=q['proof']['indices']
                require(not set(range(a,b)).intersection(errors))
            if q['kind'] in ('check','additional'):
                require(q['proof'] and q['status']=='located')
                counts['verifiedChecks']+=1
                counts['fullyOpticalChecks']+=q['proof']['allOptical']
            if q['kind']=='range':counts['tableRows']+=1
            counts['positioned']+=1
    require(not any(slots.values()) and matched=={r['id'] for r in original['edges']})
    require(counts['verifiedChecks']==172 and counts['positioned']==2526 and counts['tableRows']==40)
    require(counts['imageOnly']==9 and counts['lexical']==147317 and counts['groups']==25)
    require(counts['opticalSamples']+counts['rasterSamples']==99)
    require(counts['supportedTags']+counts['heldTags']==49)
    require(not register['permissions'] and not secondary['permissions'])
    # Validate sealed record rejection independently of the production reader.
    for obj,expected in [(register,review.REVIEW),(secondary,detail.PRECISION)]:
        require(g.checksum(obj)==expected)
        for field in obj:
            changed=dict(obj);changed[field]=None
            require(g.checksum(changed)!=expected)
            counts['rejectedEdits']+=1
    for k in list(pages)[::15]:
        frame=pages[k]
        for a,b in [(-1,5),(1,1),(0,False),(3,1)]:
            try:lex.locate(frame,a,b)
            except ValueError:counts['rejectedSpans']+=1
            else:raise AssertionError
    print('PASS',json.dumps(dict(counts,pages=len(pages),runtime=0,readReserved=0),sort_keys=True))
    print('PASS sealed optical index',INVENTORY)
    print('PASS lexical index',lex.LEXICON,'inspection',review.REVIEW,'exceptions',detail.PRECISION)
if __name__=='__main__':
    try:audit()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
