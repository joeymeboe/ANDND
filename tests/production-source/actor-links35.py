"""Reverse-check each bounded actor reference and reject a different owner."""
from collections import Counter
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import actor_links35 as S
from atlas import require,g,L
from atlas_extensions import verified

def test():
    u,l,_=L.inputs()
    d=S.verified();require(S.build()==d)
    old,roster,titles,links,held=S.inputs()
    index=S.Verifier(l['revision'])
    terms=verified()['rows'];used=set()
    n=0
    def deny(*args):
        try:index.inspect(*args)
        except ValueError:return 1
        raise AssertionError
    for k,batch in links.items():
        for x,token,v in batch:
            if token not in held:continue
            owner,=x['candidates']
            if token in d['held']:
                n+=deny('editor',token,k,owner);continue
            r=d['rows'][token];parent,=[a for a,i,z in batch if i==r['parent'] and z['reference']==owner]
            require(r['prior']==g.checksum(v) and parent['end']<=x['start'])
            text=u[k]['text'];title=titles[owner]['title']
            require(text[parent['start']:parent['end']].casefold()==title.casefold())
            first=title.split()[0];end=x['end']+(2 if r['possessive'] else 0)
            require(text[x['start']:end].replace('’',"'")==first+("'s" if r['possessive'] else ""))
            if r['scope']=='profile':
                p,=[q for q in roster['profiles'] if q['id']==owner]
                require(p['unit']==k and p['evidence']['start']<=x['start']<end<=p['evidence']['end'] and r['fragment'])
            t=index.inspect('editor',token,k,owner)
            require(t['attribution']==r['possessive'] and not t['permissions'])
            require(t==S.Verifier(l['revision']).inspect('editor',token,k,owner))
            n+=deny('speaker',token,k,owner)+deny('editor',token,k,'other')+deny('editor',token,'other',owner)
            for sid,v in terms.items():
                if k==v['unit'] and v['range'][0]<=x['start']<v['range'][1]:used.add(sid)
    print('PASS',S.PROFILE,len(d['rows']),'new references,',dict(Counter(r['scope'] for r in d['rows'].values())))
    print('PASS',sum(r['possessive'] for r in d['rows'].values()),'attributions,',len(used),'overlapping new condition contexts,',n,'refusals.')
    print('HOLD',len(d['held']),'remaining mentions. No speaker, combat assignment or placement grant.')

if __name__=='__main__':
    try:test()
    except Exception:sys.exit('Actor comparison failed')
