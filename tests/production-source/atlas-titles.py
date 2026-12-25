"""Reverse-check heading join on original catalog order with refusal probes."""
import sys,traceback,json,re
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_titles as T
from atlas import L,g,require
from atlas_lexicon import iou

def run():
    data=T.verified()
    require(data==T.build())
    old=T.panels.verified()
    h,p,s=T.panels.inputs()
    u,layout,path=L.inputs();keys=T.lexicon(u,layout)
    review=T.Reviewer(layout['revision']);previous=T.panels.Reviewer(layout['revision'])
    totals=Counter()
    def deny(f,*args):
        try:f(*args)
        except ValueError:totals['refusals']+=1;return
        raise AssertionError
    deny(T.Reviewer,layout['revision']+'0')
    for tag,entry in p['references'].items():
        identity=entry['identity'];unit=entry['unit'];scope=entry['scope']
        if identity not in data['citations']:
            deny(review.locate,'map-citations',scope,identity)
            continue
        prior=old['held'][identity];proof=data['citations'][identity]
        require(prior['verdict']=='heading' and proof['prior']==g.checksum(prior))
        answer=review.locate('map-citations',scope,identity)
        require(answer['permissions']==[] and answer['status']=='citation-only')
        require(answer['source']==g.checksum(s['holds'][tag]))
        require({v['frame'] for v in entry['observations']}=={answer['frame']})
        require(answer['figure']==p['frames'][answer['frame']]['plate'])
        head,=[q.strip() for _,q in u[unit]['headings'] if re.match('^'+re.escape(tag)+r'\b',q,re.I)]
        first,second=head.split()[:2]
        require(first.rstrip('.:').casefold()==tag.casefold())
        # Read the exact two word boxes from the independent title receipt.
        body=u[unit]['text'];candidates=keys[unit]['spans']
        pair=[]
        for word,hit in zip([first,second],proof['hits'],strict=True):
            item,=[n for n,v in enumerate(candidates) if v[4] and iou(hit['box'],v[4])>=300 and
                   body[v[0]:v[1]].casefold()==word.casefold()]
            pair.append(item)
            require(iou(hit['box'],candidates[item][4])==hit['overlap'])
        require(pair[1]==pair[0]+1 and g.checksum([candidates[i] for i in pair])==proof['cut'])
        deny(previous.locate,'map-citations',scope,identity)
        deny(review.locate,'map-citations',scope+'!',identity)
        deny(review.locate,'map-citations',scope,tag)
        for role in ['map','story','encounter','travel','occupancy','geometry']:
            deny(review.locate,role,scope,identity)
        totals['new']+=1
    require(totals['new']==27 and len(data['held'])==61)
    # A second observed label, an inconsistent first word, or a second key
    # cannot be accepted just because the heading evidence exists elsewhere.
    spans=[[0,3,0,1,[10,1,24,20]],[4,9,2,7,[31,3,58,19]]]
    boxes=[(spans[0][4],'Z7.'),(spans[1][4],'South')]
    def probe(page,layer=()):return T.cross('Z7','Z7. South',page,spans,layer)
    require(type(probe(boxes)) is list)
    require(probe(boxes+boxes)=='duplicate' and probe(boxes,[[10,1,24,20,80,'Z2']])=='disputed')
    require(probe([boxes[0],(boxes[1][0],'Southwest')])=='word' and probe(boxes[::-1])=='line')
    print('PASS',json.dumps(dict(totals,conflictChecks=4,prior=364+len(old['citations']),
        reasons=Counter(q['reason'] for q in data['held'].values())),sort_keys=True))
    print('Citation supplement',T.TITLES)
    print('Heading keys and first title words agree across two local PDF readers. No new independent map reading, actor placement or travel.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
