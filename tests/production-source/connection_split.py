"""Check the extended raw span, optical boxes and withheld original independently."""
from collections import Counter, defaultdict
from copy import deepcopy
from pathlib import Path
import re
import sys
import traceback

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE.parents[1]/'campaign/production-source'),str(HERE.parents[1])]
import connection_split as m
from connection_graph import publish
from atlas_review3 import stored
from atlas_lexicon import norm


def run():
    count=Counter()
    def refuse(fn,*args):
        try:
            fn(*args)
        except ValueError:
            count['refused']+=1
            return
        raise AssertionError('unverified citation')
    data=m.compile_split()
    units,layout,path=m.L.inputs()
    lex=m.lexicon(units,layout)
    scans=m.readings(units,layout)
    book=m.pypdf.PdfReader(path)
    prior=m.Overlay(m.PREVIOUS,layout['revision'])
    original=m.encode(prior._data)
    original_base=m.encode(prior.base._data)
    withheld={r['id']:r for r in prior._data['held'] if r['channel']=='original'}
    review={r['id']:r for p in stored()['pages'].values() for r in p['links']}
    check={x['id']:x for p in m.precision()['pages'].values() for x in p['candidates'] if x['state']=='withheld'}
    graph=m.graph()
    groups=graph['records']['sites']
    targets=m.trusted('atlas',m.ATLAS)['targets']
    records=data['observations']
    disputes={x['original'] for x in data['disputes']}
    names={r['original'] for r in records.values()}
    assert len(check)==12 and not disputes&names and disputes|names==set(check)
    assert len(names)==8 and len(disputes)==4 and check.keys()<=withheld.keys()
    assert len(prior._data['held'])==108
    for name in disputes:
        x=check[name]
        both=[x['whole'],x['local']]
        if all(len(rows)==1 and rows[0][2]>=60 for rows in both) and both[0][0][1]==both[1][0][1]:
            # A matching reading may include nearby text. It cannot by
            # itself establish the presence of a typed location.
            reading=both[0][0][1]
            assert not any(n.startswith('location/') and norm(n.split('/',1)[1])==reading for n in targets)
            count['untyped']+=1
        assert m.agreement(x) is None
    registry=defaultdict(list)
    for tag,node in targets.items():
        if node['kind']=='location':
            suffix=tag.split('/',1)[1]
            registry[norm(suffix).translate(str.maketrans({'l':'1','i':'1','o':'0'}))].append((suffix,node['unit']))
    for name,record in records.items():
        unit=record['unit']
        old=record['original']
        clue=check[old]
        body=record['full']
        assert withheld[old]['proof']==record['prior'] and old!=name
        assert record['confirmation']==m.seal(clue)
        raw=book.pages[units[unit]['pdf']-1].extract_text().replace('\xad\n','').replace('\xad','')
        lo,hi=body['span']
        earlier,stop=review[old]['span']
        assert earlier==lo and hi>stop+1 and body['token']==m.pin(raw[lo:hi])
        assert re.fullmatch(r'\s+[0-9]',raw[stop:hi]) and body['suffix']==[hi-1,hi]
        assert hi==len(raw) or not raw[hi].isalnum()
        assert body['short']==m.pin(raw[lo:stop])==review[old]['token']
        words=' '.join(raw[lo:hi].split())
        start,end=body['proof']['span']
        assert words==units[unit]['text'][start:end] and body['body']==m.pin(words)
        assert end==review[old]['proof']['span'][1]+2 and words[-1].isdigit()
        old_tail,tail=words.split()[-2:]
        full=old_tail.lower().translate(str.maketrans({'l':'1','i':'1','o':'0'}))+tail
        assert m.pin(full[:-1])==clue['expected'] and m.pin(full)!=clue['expected']
        typed=[n for n in targets if n.startswith('location/') and norm(n.split('/',1)[1])==full]
        assert len(typed)==1
        dest=targets[typed[0]]['unit']
        identity=m.key('anchor',typed[0])
        assert (record['target'],record['destination'])==(identity,dest)
        assert groups[unit]['group']==groups[dest]['group']
        assert old not in graph['anchors'][identity]['usedBy']
        if record['attribution']=='single':
            count['single']+=1
        assert record['attribution'] in ('single','held')
        # Both frames must contain the trailing glyph, even if an earlier
        # short label on the same sheet is a legitimate key in its own right.
        for view,frame in [('local',clue['reading']),('whole',scans[unit]['layers'][0])]:
            row=record['images'][view]
            match=frame['words'][row['index']]
            assert norm(match[5])==full and match[4]>=60
            left,top,right,bottom=row['box']
            assert row['box']==match[:4] and row['source']==frame['pixels']
            for patch in row['marks']:
                x,y,u,v=patch['box']
                assert x<u and y<v and left<(x+u)/2<right and top<(y+v)/2<bottom
                assert patch['ink']>0
            if view=='local':
                # The same page and matching OCR must still fail when the
                # digit lies outside the word or another word overlaps it.
                with m.poppler(path,units[unit]['pdf'],4) as media:
                    with media.crop(clue['region']) as image:
                        first,last=[patch['box'] for patch in row['marks']]
                        away=[0,0,1,1]
                        boxes=[away,first,last,away]
                        assert m.aligned(frame,image,boxes,clue[view],full)==row
                        refuse(m.aligned,frame,image,[away,first,away,away],clue[view],full)
                        refuse(m.aligned,frame,image,[away,first,last,last],clue[view],full)
            count['frames']+=1
            altered=deepcopy(clue)
            altered[view][0][2]=59
            assert m.agreement(altered) is None
            altered[view].append(clue[view][0])
            assert m.agreement(altered) is None
            altered=deepcopy(clue)
            altered[view][0][1]+='0'
            assert m.agreement(altered) is None
            count['opticalRefusals']+=3
        # Suffix removed, merged words, shifted raw boundary, earlier span,
        # conflicting typed targets, and changed source groups must all fail.
        candidate=dict(position=clue['position'],short=full[:-1],reading=full)
        text,index=m.normalized(raw)
        run=lambda a,q,txt,src:m.evidence_span(lex[unit],a,q,txt,src,index)
        anchor=review[old]
        refuse(run,anchor,dict(candidate,reading=full[:-1]),text,raw)
        refuse(run,anchor,candidate,text[:end-2]+'X'+text[end-1:],raw)
        refuse(run,anchor,candidate,text,raw[:hi-1]+'X'+raw[hi:])
        refuse(run,dict(anchor,span=[earlier,stop+1]),candidate,text,raw)
        refuse(m.destination,full,{full:registry[full]*2},groups,units,unit)
        refuse(m.destination,full,{},groups,units,unit)
        if unit!=dest:
            other=dict(groups)
            other[dest]=dict(other[dest],group='foreign')
            refuse(m.destination,full,registry,other,units,unit)
    stamp=publish(data)
    editor=m.Editor(stamp,layout['revision'])
    refuse(m.Editor,stamp,'earlier')
    for name in check:
        unit=withheld[name]['unit']
        refuse(editor.entry,'source',name,unit)
        refuse(prior.base.entry,'original',name,unit,'source')
        refuse(prior.entry,name,unit,'source')
    for ident,row in records.items():
        item=editor.entry('source',ident,row['unit'])
        assert not item['permissions'] and editor.verify(item)==item
        for role in ('map','player','travel','story'):
            refuse(editor.entry,role,ident,row['unit'])
        for field in item:
            body=deepcopy(item)
            body[field]=['travel'] if field=='permissions' else 'earlier'
            refuse(editor.verify,body)
    reopened=m.Overlay(m.PREVIOUS,layout['revision'])
    assert original==m.encode(reopened._data) and original_base==m.encode(reopened.base._data)
    print('PASS',len(records),'full-length citations across',len({r['unit'] for r in records.values()}),
          'units and',len({r['target'] for r in records.values()}),'unique typed targets. All stay within their source group.')
    print('PASS',count['frames'],'matched image boxes with a visible final digit. Exact original offsets extend through the split numeral.',
          count['single'],'have a unique figure attribution.')
    print('PASS',count['refused'],'wrong role, tampered, incomplete, nonunique or stale readings rejected and',
          count['opticalRefusals'],'weak, duplicate or conflicting optical controls declined.')
    print('LIMIT 4 disputes without an alternate, including',count['untyped'],'agreement without a typed location. All 12 earlier references among 108 holds remain withheld. Source citations only, zero travel or location grants.')


if __name__=='__main__':
    try:
        run()
    except Exception as e:
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__) if 'connection_split' in x.filename])
        raise SystemExit(1)
