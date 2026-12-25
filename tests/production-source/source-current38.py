"""Compare the final line readings with the parent receipts. No story data leaves this process."""
from pathlib import Path
from collections import Counter
from itertools import product
from runpy import run_path
import sys,traceback,json
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import source_register38 as S
import line_scans38 as F
from atlas import g,L,require,pin
expect=run_path(str(Path(__file__).with_name('source-register38.py')))['expect']

def run():
    d=S.scans();rev=d['revision'];require(F.build()==d)
    source=S.current(rev);parent=S.Reader(rev);base=S.O.R.Editor(rev)
    x=S.CurrentReader(rev);y=S.CurrentReader(rev);head=g.checksum(['current'])
    u,l,path=L.inputs();index=S.W.P.lexicon(u,l)
    seen=set();counter=Counter()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counter['refusals']+=1;return
        raise AssertionError
    for r in d['rows'].values():
        unit=u[r['unit']];image=S.W.X.poppler(path,unit['pdf'],4)
        for key,v in r['evidence'].items():
            q=index[r['unit']]['spans'][int(key)]
            word=unit['text'][q[0]:q[1]].replace('’',"'")
            require(v['text']==pin(word) and v['observed'][4]>=75 and word==v['observed'][5].replace('’',"'"))
            require(S.W.X.fingerprint(image.crop(v['bounds']))==v['pixels'])
            counter['patches']+=1
        require(set(r['whole']['missing'])=={int(t)for t in r['evidence']})
    for group,view in source['groups'].items():
        n=int(group);raw=base.export('source',n)
        older=parent.bind(raw,'source',n,head)
        a=x.bind(raw,'source',n,head);b=y.bind(raw,'source',n,head)
        require(b.restore(a.export())==view);deny(older.restore,a.export());deny(b.restore,older.export())
        deny(y.bind,raw,'story',n,head)
        counter.update(view['counts']);counter['groups']+=1;counter['withConditions']+=bool(view['counts']['heldConditions'])
        tokens={e['token']:e for e in view['issues'].values()}
        for v in tokens.values():
            if v['need']:seen.add(v['need']['receipt'])
        for ticket in older.offers():deny(a.compare,head,ticket,{k:True for k in ticket['terms']})
        for ticket in a.offers():
            require(all(tokens[t]['state']=='withheld' and not tokens[t]['permissions']for t in ticket['entries']))
            counter['cases']+=1
            if tokens[ticket['entries'][0]]['edition']!=S.SCANS:continue
            counter['added']+=1
            for v in product((True,False,None),repeat=len(ticket['terms'])):
                facts=dict(zip(ticket['terms'],v));result=b.compare(head,ticket,facts)
                require(result==a.compare(head,ticket,facts) and result['status']==expect(ticket['mode'],v))
                require(not result['permissions'] and result['effect'] is None and result['writer'] is None)
                counter['restored']+=1
            deny(b.compare,head,ticket,{});deny(b.compare,head,dict(ticket,permissions=['write']),facts)
    counter['contexts']=len(seen)
    require([counter[k]for k in ('issues','groups','heldConditions','contexts','withConditions','supplemented',
        'unchanged','without','added','cases')]==[2313,25,340,296,21,685,226,1402,5,17])
    print('PASS',S.LATEST,json.dumps(counter,sort_keys=True))
    print('HOLD',json.dumps(Counter(d['held'].values()),sort_keys=True),'remaining physical readings. No change in authority.')
if __name__=='__main__':
    try:run()
    except Exception as ex:
        print('Failure',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
