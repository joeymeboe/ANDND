"""Private comparison of independently spelled full citations. Never upgrade a shortened key."""
import connection_split as C
import region_sources38 as R
from atlas import require,g
from atlas_rulebook import bound

SPLIT='a4a80f5acd3fce783a34852f661183ab8e743331074010150be81b7e6908ee13'
NAME='extended-regions38'
INPUTS=[SPLIT,R.DIGEST,R.ROLLUP,R.B.SCOPE,R.B.IDENTITIES]
def build():
    scope=R.B.source_index();region=R.verified();graph=R.B.graph();rev=region['revision']
    matches=R.S.pinned(C.BASE/('connection-'+SPLIT+'.json'),SPLIT)
    original={r['id']:r for r in graph['held']if r['reason']=='glyph'}
    source=C.Editor(SPLIT,rev)
    rows={}
    for key,v in matches['observations'].items():
        i=v['original'];s=v['unit'];entry=g.checksum(['outbound',s,i]);old=original.pop(i)
        record=source.verify(source.entry('source',key,s))
        require(old['unit']==s and region['open'][entry]['proof']==g.checksum(old) and not record['permissions'])
        target=record['target'];place=region['identities'][target];node=graph['anchors'][target]
        require(node['unit']==v['destination'] and node['kind']=='location' and i not in node['usedBy'])
        require(graph['records']['sites'][s]['group']==place['group']==region['open'][entry]['owner'])
        tag,=[name for name,r in (scope['approved']|scope['holds']).items()if r['identity']==target]
        ref=(scope['approved']|scope['holds'])[tag]
        require(v['binding']==C.seal(ref) and v['region']==place['region'])
        require(g.checksum(['figure',v['destination'],tag])==place['figure'])
        require(C.seal(['longer-citation.1',i,v['full'],target])==key)
        state='held' if place['status']=='held' or len(place['frames'])!=1 else 'matched'
        require(not place['permissions'] and (v['attribution']=='single')==(place['status']=='initial'))
        rows[key]=dict(original=entry,source=g.checksum(record),identity=target,region=place['region'],status=state,
                       basis=g.checksum([old,v,place]),prior=v['attribution'],permissions=[])
    require(set(original)=={q['original']for q in matches['disputes']})
    return dict(format='full-span-frames.1',inputs=INPUTS,revision=rev,rows=rows,permissions=[],
                authority='source-only',disputed=sorted(g.checksum(x)for x in original.values()))

class Editor:
    def __init__(self,revision):
        self._source=C.Editor(SPLIT,revision)
        self._register=R.Register(revision)
        self._rows=bound(NAME,DIGEST)
        require(self._rows['inputs']==INPUTS and self._rows['revision']==revision and not self._rows['permissions'])
    def compare(self,role,request,packet):
        require(role=='source')
        checked=self._source.verify(request)
        r=self._rows['rows'][checked['record']]
        require(r['status']=='matched' and r['source']==g.checksum(checked) and r['identity']==checked['target'])
        index=self._register.bind('map-citations',r['region'],packet)
        result=index.inspect(checked['target'])
        require(not result['permissions'] and result['movement'] is None)
        return dict(proof=g.checksum([DIGEST,r,checked,result]),authority='reference-only',permissions=[],
                    movement=None,link=None,arrival=None)

DIGEST='4f88c9df30c7f96024689d6cc4d6a5301544d21601549689c6708a13ef25f263'
