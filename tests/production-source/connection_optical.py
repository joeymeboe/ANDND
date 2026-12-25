"""Cross-check the optical supplement independently against original references."""
from collections import Counter
from pathlib import Path
import sys
import traceback

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE.parents[1]/'campaign/production-source'),str(HERE.parents[1])]
import connection_optical as o
from connection_graph import publish
from atlas import originals, get, trusted, ATLAS, pin
from atlas_identities import graph, key
from atlas_review3 import normalized
from atlas_precision import precision
from atlas_lexicon import norm


def run():
    delta=o.compile_supplement()
    src=trusted('atlas',ATLAS)
    old=o.load(o.BASE_INDEX,src['revision'])
    before=o.encode(old._data)
    units,_,layers=originals()
    ids=graph()
    q=precision()
    raw=[ref for group in get('regions')['regions'] for ref in group['references']]
    control={x['id']:x for y in q['pages'].values() for x in y['candidates']}
    owners={k:value['group'] for k,value in ids['records']['sites'].items()}
    assert len(control)==49
    expected=set()
    withheld=set()
    count=Counter()
    for ref,edge in zip(raw,src['edges'],strict=True):
        if edge['reason']!='glyph':
            continue
        name=edge['id']
        unit=ref['unit']
        check=control.pop(name)
        target='location/'+ref['key']
        tag=norm(ref['key'])
        assert pin(tag)==check['expected']
        both=all(len(read)==1 and read[0][1]==tag and read[0][2]>=60
                 for read in (check['whole'],check['local']))
        assert both==(check['state']=='corroborated')
        if not both:
            withheld.add(name)
            continue
        expected.add(name)
        candidate=delta['optical'][name]
        text,offsets=normalized(layers[unit]['layer'])
        assert text==units[unit]['text']
        a,b=candidate['span']
        assert [offsets[a],offsets[b-1]+1]==[edge['offset'],edge['end']]
        assert candidate['unit']==unit and candidate['target']==target
        assert candidate['destination']==ref['destination']
        assert candidate['replaces']==o.seal(edge)
        assert name in ids['anchors'][key('anchor',target)]['usedBy']
        assert candidate['scope']==old._data['targets'][target]['scope']
        assert candidate['figures']==old._data['anchors'][target]['figures']
        assert candidate['scope'] is not None
        count['cross']+=owners[unit]!=owners[ref['destination']]
        count['multi']+=len(candidate['figures'])>1
    assert not control and expected==delta['optical'].keys() and len(expected)==37
    assert count['cross']==2 and len(withheld)==12
    assert len(delta['held'])==108 and len(delta['unlocated'])==1
    assert {(v['channel'],v['id']) for v in delta['held']}=={
        (v['channel'],v['id']) for v in old._data['held']
        if v['channel']!='original' or v['id'] not in expected}
    assert {v['id'] for v in ids['held'] if v['reason']=='glyph'}==withheld
    records=ids['records']['entries']
    for name,r in records.items():
        seen={c['unit'] for c in r['citations']}
        if len({owners[k] for k in seen})==1:
            assert name not in delta['records']
        else:
            row=delta['records'][name]
            assert row['proof']==o.seal(r) and set(sum(row['sites'].values(),[]))==seen
            assert all(len({owners[k] for k in sites})==1 for sites in row['sites'].values())
    assert len(records)==204 and len(delta['records'])==6
    pin2=publish(delta)
    index=o.Overlay(pin2,src['revision'])
    assert pin2!=o.BASE_INDEX and o.encode(index.base._data)==before
    def reject(fn):
        try:
            fn()
        except ValueError:
            count['refused']+=1
            return
        raise AssertionError('unexpected access')
    reject(lambda:o.Overlay(pin2,'f'*64))
    for name in withheld:
        reject(lambda:index.entry(name,'x','source'))
    outgoing={(k,name) for k,items in delta['egress'].items() for name in items}
    actual=set()
    for target in old._data['targets']:
        prior=old.citations(target,'source')
        updated=index.citations(target,'source')
        assert updated[:len(prior)]==prior
        for item in updated:
            assert not item['permissions'] and index.verify('source',item)==item
            count['seen']+=1
            count['allCross']+=item['region']!=item['to']
            count['spatial']+='scope' in item and item['region']!=item['to']
            if item['channel']!='optical':
                continue
            actual.add((item['unit'],item['record']))
            assert index.verify('map',item)==item
            reject(lambda:index.verify('story',item))
            reject(lambda:index.verify('player',item))
            reject(lambda:index.verify('map',dict(item,permissions=['travel'])))
            for k in ('basis','proof','head','unit','scope','destination','span','target'):
                reject(lambda:index.verify('source',dict(item,**{k:'bad'})))
            edited=o.json.loads(o.encode(item))
            edited['figures'].append('bad')
            reject(lambda:index.verify('map',edited))
            assert index.verify('map',item)==item
    assert actual==outgoing and len(actual)==37
    assert (count['seen'],count['allCross'],count['spatial'])==(1352,327,63)
    print('PASS 37 of 49 prior optical holds corroborated, 12 retained. 37 original spans and destinations matched independently. 2 cross-group citations,',count['multi'],'with multiple figure leads overall.')
    print('PASS 1,352 distinct authoring obligations, 327 across groups including 63 spatial. 108 withheld observations remain. The previous index reopened unchanged.')
    print('PASS 6 of 204 explicit records cite more than one source group.',count['refused'],'altered, unauthorized or withheld requests rejected.')
    print('LIMIT One earlier typed link still lacks a located word span. No new identity merge, map approval, knowledge, story trigger or travel permission.')


if __name__=='__main__':
    try:
        run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__) if 'connection_optical.py' in x.filename])
        raise SystemExit(1)
