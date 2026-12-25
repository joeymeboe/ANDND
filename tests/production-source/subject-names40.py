"""Rebuild private subject evidence. No story content leaves the verifier."""
from pathlib import Path
import sys
from collections import Counter
sys.path[:0]=[str(Path(__file__).resolve().parents[2]/'campaign/production-source')]
import subject_names40 as N
from atlas import require,g,L
from atlas_rulebook import bound
from roster import fold,surfaces

def run():
    data=bound(N.NAME,N.DIGEST)
    require(N.build()==data)
    u,l,_=L.inputs()
    old=N.Q.Directory(l['revision']).pending()
    current=N.Directory(l['revision'])
    pending=current.pending()
    rows=data['rows']
    require(set(pending).isdisjoint(rows) and old.keys()==pending.keys()|rows.keys())
    _,roster,titles,batches,_=N.B.inputs()
    names=surfaces(list(titles.values()))
    mentions={t:(x,r) for group in batches.values() for x,t,r in group}
    stats=Counter()
    cold=N.Directory(l['revision'])
    for token,row in rows.items():
        k=row['unit'];owner=row['owner']
        full,parent=mentions[row['anchor']];short,prior=mentions[token]
        require(full['pattern']=='title' and short['pattern']=='short' and short['second'])
        require(full['unit'] in u and u[full['unit']]['section']==u[k]['section'])
        text=u[k]['text'];title=titles[owner]['title']
        require(u[full['unit']]['text'][full['start']:full['end']]==title)
        require(text[short['start']:short['end']]==title.split()[0] and N.A.VERB.match(text,short['end']))
        require(parent['reference']==owner and prior['reference'] is None and prior['source']==g.checksum(short))
        require(names[fold(title.split()[0])]==[(owner,'short')])
        require(row['subject']['text']['proof']['allOptical'] and len(row['subject']['comparison'])>=2)
        ticket=current.inspect('editor',token,k,owner)
        require(not ticket['permissions'] and ticket['speaker'] is ticket['activation'] is ticket['appearance'] is None)
        require(ticket==cold.inspect('editor',token,k,owner))
        stats['verified']+=1
        for args in [('app',token,k,owner),('editor',token,k,None),('editor',token,None,owner),('editor',row['anchor'],k,owner)]:
            try:current.inspect(*args)
            except ValueError:stats['refused']+=1
            else:raise AssertionError
    print('PASS',N.DIGEST,dict(stats),len(pending),'held. Editorial subject only. No presence, speaker or actor authorization.')
if __name__=='__main__':
    try:run()
    except Exception as exc:
        import traceback
        print('FAIL',type(exc).__name__,[t.lineno for t in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
