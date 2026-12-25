"""Rebuild the private evidence and check both directions of the version boundary."""
from pathlib import Path
import sys,traceback
from collections import Counter
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import source_lines40 as X
from atlas import g,L,require,pin

def run():
    d=X.supplemental();require(X.build()==d)
    rev=d['revision']
    units,_,_=L.inputs()
    old=X.R.CurrentReader(rev);admin=X.R.O.R.Editor(rev)
    new=X.Reader(rev);other=X.Reader(rev);head=g.checksum(['source-lines',40])
    totals=Counter();held=set()
    def reject(fn,*args):
        try:fn(*args)
        except ValueError:totals['refusals']+=1;return
        raise AssertionError
    for row in d['rows'].values():
        text=units[row['unit']]['text']
        for part in [row['cue'],row['whole'],row['scope'],*row['terms']]:
            require(part['pin']==pin(text[part['start']:part['end']]) and not part['missing'])
        require(text[row['cue']['start']:row['cue']['end']].lower()=='if')
        require(row['fragments']>0 and row['mode']=='positive' and len(row['terms'])==1)
    for key,group in X.current(rev)['groups'].items():
        n=int(key);raw=admin.export('source',n)
        previous=old.bind(raw,'source',n,head)
        check=new.bind(raw,'source',n,head);fresh=other.bind(raw,'source',n,head)
        require(fresh.restore(check.export())==group)
        reject(fresh.restore,previous.export());reject(previous.restore,fresh.export())
        reject(new.bind,raw,'app',n,head)
        totals.update(group['counts'])
        totals['groups']+=1;totals['withConditions']+=bool(group['counts']['heldConditions'])
        tokens={v['token']:v for v in group['issues'].values()}
        for e in tokens.values():
            if e['need']:held.add(e['need']['receipt'])
        for ticket in previous.offers():reject(fresh.compare,head,ticket,{t:True for t in ticket['terms']})
        for ticket in check.offers():
            entry=tokens[ticket['entries'][0]]
            if entry.get('edition')!=X.DIGEST:continue
            require(entry['state']=='withheld' and not entry['permissions'] and entry['need'] is None)
            totals['added']+=1
            term,=ticket['terms']
            for answer,expected in ((True,'inspect'),(False,'unwritten'),(None,'pending')):
                a=fresh.compare(head,ticket,{term:answer})
                require(a['status']==[expected] and a['activation'] is a['writer'] is a['effect'] is None and not a['permissions'])
                require(a==check.compare(head,ticket,{term:answer}));totals['cases']+=1
            reject(fresh.compare,'0'*64,ticket,{term:True});reject(fresh.compare,head,ticket,{term:1})
            reject(fresh.compare,head,dict(ticket,permissions=['write']),{term:True})
    require(totals['added']==len(d['rows']) and totals['heldConditions']+totals['added']==340)
    print('PASS',X.EDITION,dict(totals),'remaining contexts',len(held))
    print('HOLD',d['held'],'other eligible lines only. No authority change.')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[f.lineno for f in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
