"""Compare attribution references without supplying any personal information."""
from pathlib import Path
import sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import attributions40 as X
from atlas import require,g,L,pin
from atlas_rulebook import bound
def run():
    data=bound(X.NAME,X.DIGEST)
    require(g.encode(X.build())==g.encode(data))
    u,l,_=L.inputs()
    rev=l['revision']
    _,roster,titles,batches,_=X.B.inputs()
    mentions={t:(x,old)for group in batches.values()for x,t,old in group}
    left=X.N.Directory(rev).pending()
    a=X.Directory(rev);b=X.Directory(rev)
    rows=data['rows']
    require(set(left)==rows.keys()|a.pending().keys() and not set(rows)&a.pending().keys())
    denied=0
    def reject(fn,*args):
        nonlocal denied
        try:fn(*args)
        except ValueError:denied+=1;return
        raise AssertionError
    for key,r in rows.items():
        owner=r['owner'];uid=r['unit'];s=u[uid]['text']
        x,old=mentions[key];title,prior=mentions[r['anchor']]
        require(old['reference'] is None and prior['reference']==owner and x['unit']==uid)
        require(u[title['unit']]['section']==u[uid]['section'])
        full=u[title['unit']]['text'][title['start']:title['end']]
        require(titles[owner]['title']==full and s[x['start']:x['end']+2].replace('’',"'")==full.split()[0]+"'s")
        require(r['proof']['text']['proof']['allOptical'] and len(r['proof']['comparison'])>=2)
        args=['editor',key,uid,owner]
        result=a.inspect(*args)
        require(result==b.inspect(*args) and not result['permissions'] and result['custody'] is result['appearance'] is result['speech'] is None)
        for i in range(4):
            bad=args.copy();bad[i]='other';reject(b.inspect,*bad)
    group=X.F.verified();sub=group['subjects'];m=data['member']
    source=sub['membership']
    fragment=u[source['unit']]['text'][source['span']['start']:source['span']['end']]
    name=fragment.split(' (')[0]
    require(' is a '+titles[sub['template']]['title']+' (' in fragment and pin(fragment)==source['span']['pin'])
    profile,=[q for q in roster['profiles']if q['id']==sub['template']]
    require(g.checksum(profile)==m['profile'] and profile['category']=='template' and sub['template']!=sub['local'])
    for mention in m['matches']:
        p=u[mention['unit']]
        require(p['pin']==mention['source'] and p['text'][mention['start']:mention['end']]==name)
    args=['editor',group['group'],sub['local'],sub['template']]
    result=a.membership(*args)
    require(result==b.membership(*args)and not result['permissions'])
    require(all(result[v] is None for v in ('actor','channel','eligibility','actions','resources')))
    for i in range(4):
        bad=args.copy();bad[i]=args[(i+1)%4];reject(a.membership,*bad)
    reject(a.membership,'editor',group['original'],sub['local'],sub['template'])
    reject(a.membership,'editor',group['group'],sub['collective'],sub['template'])
    print('PASS',X.DIGEST,'bounded possessives',len(rows),'held spans',len(a.pending()),'refusals',denied)
    print('PASS one stated template,',len(m['matches']),'verified full references,',m['held'],'held,',m['operations'],'existing contracts. No personal, faction or appearance grant.')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[(x.name,x.lineno)for x in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
