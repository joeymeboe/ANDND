"""Bind source evidence to the restricted, already-reviewed procedures.
The regional test owns its conditions. Only five reader records supply direct evidence.
"""
from atlas import g,require,L,pin,trusted
from atlas_rulebook import bound
import atlas_review36 as R
import atlas_predicates as P
import seam_review_cases as S
import intro_reference as I

DEFINITIONS='96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59'
AREA='71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a'
NAME='intro-witness37'
DIGEST='66b3ece742b0e844a637c5000f163b91a85b875c7d79f23fa28b1b5935695fef'
INPUTS=[I.DIGEST,S.INTRO,DEFINITIONS,AREA,S.book.REGIONS,S.book.BRANCHBOOK,P.CLAIMS,P.LEXICON,R.EDITION]

def build():
    u,l,_=L.inputs();lex=P.lexicon(u,l);pages=P.stored()['pages']
    atlas=I.export('map-citations',l['revision'],bound(I.NAME,I.DIGEST)['scene'])
    guide=trusted('intro',S.INTRO);raw=trusted('introductory-review',DEFINITIONS)
    area=g.WORK.parent/'production-maps'/'intro.andnd'
    g.src.ensure_private(area);require(g.digest(area)==AREA)
    board=g.read(area)
    require(guide['revision']==raw['revision'] and raw['area']==board['digest'])
    require(guide['authority']=='offline-review-only' and raw['authority']=='disposable-review-only')
    allkeys={q['pdf']:k for k,q in u.items()}
    tests=trusted('regions-v2',S.book.REGIONS)['tests'];base=S.book.read()
    cues=trusted('atlas-claims',P.CLAIMS)['markers'];links=R.I.verified()
    bundle=R.J.E.B.verified()['groups'][str(links['group'])]
    claims={r['id']:r for r in bundle['records'] if r['kind']=='cue-revelation'}
    rows={};direct={};matched={};procedures={}
    for c in guide['cases']:
        name=c['id'];t=c['source'];k=allkeys[t['pdf']];s=u[k]['text'];a=t['offset'];b=a+len(t['cue'])
        require(k in bundle['units'] and c['place'] in atlas['assets'])
        require(t['hash']==u[k]['pin'] and s[a:b]==t['cue'] and name not in rows)
        method,=[r for r in raw['actions'] if r['id']==name]
        secret=[r for r in raw['secrets'] if r['procedure']==name]
        require(len(secret)<=1 and all(r['id']==c['fact'] and r['scope']=='actor' and r['place']==c['place'] for r in secret))
        proof=P.span(pages[k],lex[k],s,a,b)
        verified=bool(proof and proof['proof']['allOptical'])
        evidence=dict(place=c['place'],unit=k,source=t['hash'],citation=pin(t['cue']),optical=verified,
                      definition=g.checksum([c,method,secret]),method=method['method'],permissions=[])
        if c['check']:
            q,=[r for r in tests if r['unit']==k and r['offset']==a]
            require(verified and q['end']==b and q['evidence']['digest']==evidence['citation'] and q['evidence']['pin']==t['hash'])
            require(q['checks']==[c['check']] and q['scope']=='discovery' and not q['reportable'])
            require(q['passBranch']==c['fact'] and q['failBranch'] is None and q['state']=='bounded')
            require([x['key'] for x in q['requires']]==c['all'] and all(x['is'] is True for x in q['requires']))
            r=base['rows'][q['id']]
            require(r['record']==q['record'] and r['unit']==k and r['branches'][0]['type']=='unspecified'
                    and r['branches'][1]==dict(type='discovery',claim=g.checksum(c['fact'])))
            matched[name]=dict(proof=g.checksum([q,r,proof]),decision=q['id'],terms=q['requires'],permissions=[])
        if method['method']=='reader':
            e,=[x for x in board['events'] if x['id']==name]
            original,=[x for x in guide['events'] if x['id']==name]
            require(verified and len(secret)==1 and e['fact']==original['fact']==c['fact'])
            require(e['at']==original['at']==c['place'] and e['on']==original['on']==c['kind'])
            if c['check']:require(e['skill']==c['check']['skill'] and e['dc']==c['check']['dc'])
            else:require(e['on']=='inspect')
            direct[name]=dict(procedure=g.checksum(evidence),event=g.checksum(e),permissions=[])
        for m in cues:
            if m['kind']!='revelation' or m['unit']!=k or not m['span'][0]<=a<b<=m['span'][1]:continue
            require(name in direct and m['id'] not in procedures)
            procedures[m['id']]=name
        rows[name]=evidence
    other={}
    for m in cues:
        if m['kind']!='revelation' or m['unit'] not in bundle['units']:continue
        ident=m['id'];k=m['unit'];entry=g.checksum(['cue-revelation',k,ident])
        old=claims.pop(entry)
        require(old['state']=='withheld' and old['source']==g.checksum([m,None]))
        loc=P.span(pages[k],lex[k],u[k]['text'],m['offset'],m['end'])
        full=P.span(pages[k],lex[k],u[k]['text'],*m['span'])
        decision=None
        if m['related']:
            ref,=m['related'];check=base['rows'][ref]
            require(check['unit']==k and all(r['type']!='memory' for r in check['branches']))
            decision=g.checksum(check)
        # An exact anchor can connect a reader test. Neither adjacency
        # nor a direct reader result licenses an extra sentence of prose.
        name=procedures.get(ident)
        if name in matched:require(m['related']==[matched[name]['decision']])
        other[entry]=dict(source=g.checksum(m),sentence=m['sentence'],optical=bool(loc and loc['proof']['allOptical']),
                      complete=bool(full and full['proof']['allOptical']),procedure=name,decision=decision,
                      audience=None,permissions=[])
    require(not claims and len(other)==34 and len(procedures)==2 and len(rows)==17 and len(matched)==7 and len(direct)==5)
    require(len({r['sentence']for r in other.values()})==25)
    return dict(format='witness.review.1',revision=l['revision'],previous=guide['revision'],inputs=INPUTS,
              authority='comparison-only',group=links['group'],procedures=rows,checks=matched,reader=direct,
              cues=other,permissions=[],reveal=None,chart=None)

def verified():
    return bound(NAME,DIGEST)
