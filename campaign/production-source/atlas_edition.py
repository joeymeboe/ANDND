"""Join the comparison supplements without promoting a single source claim.

Original records and unresolved issues keep their exact identities. Each
receipt is namespaced by the immutable edition, reader, group and issue.
"""
from collections import defaultdict
import json
import atlas_heading_cases as H
import atlas_panels as M
import atlas_titles as T
import atlas_verdict_views as V
import actor_review_conditions as Actors
import actor_review_recipient as Direct
from atlas import L,g,require,pin
from atlas_lexicon import iou,norm,locate
from atlas_rulebook import bound
from atlas_wrapped import D,P
B=D.B

def labels():
    # A punctuation-only token has no glyph index in the normalized word
    # register. Recover its lexical interior only if both *entire* normalized
    # headings are identical and every independent word is consecutive.
    u,layout,path=L.inputs()
    pages=P.stored()['pages'];index=P.lexicon(u,layout);read=T.cropboxes(path)
    accepted={};held={}
    for k,page in pages.items():
        text=u[k]['text']
        for i,((n,label),row) in enumerate(zip(u[k]['headings'],page['headings'],strict=True)):
            if row['status']=='located':continue
            key=g.checksum(['heading',k,i]);a,b=row['start'],row['end']
            require(row['line']==n and row['token']==pin(label))
            def hold(why):
                held[key]=dict(why=why,pin=g.checksum(row))
            if not norm(label) or norm(text[a:b])!=norm(label):
                hold('different');continue
            while a<b and not text[a].isalnum():a+=1
            while a<b and not text[b-1].isalnum():b-=1
            proof=locate(index[k],a,b) if a<b else None
            if not proof:
                hold('unlocated');continue
            first,end=proof['indices']
            if any(first<=j<end for j,_ in page['exceptions']):
                hold('exception');continue
            spans=index[k]['spans'][first:end]
            if norm(' '.join(text[v[0]:v[1]] for v in spans))!=norm(label) or not H.W.orders([v[4] for v in spans]):
                hold('order');continue
            words=read(u[k]['pdf'])
            matches=[[j for j,(box,t) in enumerate(words) if iou(box,v[4])>=300
                      and norm(t)==norm(text[v[0]:v[1]])] for v in spans]
            if not all(len(q)==1 for q in matches):
                hold('word');continue
            run=[q[0] for q in matches]
            if run!=list(range(run[0],run[0]+len(run))):
                hold('gap');continue
            accepted[key]=dict(unit=k,prior=g.checksum(row),lexical=proof,
                bounds=g.checksum([words[j] for j in run]),start=run[0],length=len(run))
    return dict(format='title-bounds.1',revision=layout['revision'],inputs=[P.LEXICON,P.REVIEW,*T.FILES.values()],
                authority='citation-only',permissions=[],labels=accepted,held=held)

LABELS='8df18da822057a9dbe72a56f508c4c0f7da8772e1022ccccb5109dcb65fb1c4f'
BASE=[B.BUNDLE,D.ADDENDUM,H.W.WRAPPED,H.CASES,LABELS,M.CITATIONS,T.TITLES,V.INDEX,Actors.PIN]
def collect():
    basic=B.verified();old=D.verified();lines=H.W.verified();cases=H.verified()
    maps=M.verified();titles=T.verified();head=bound('title-bounds',LABELS)
    directions=V.joins();require(g.checksum(directions)==V.INDEX)
    actors=Actors.verified()
    rev=basic['revision']
    for item in (basic,old,lines,cases,maps,titles,head,directions,actors):
        require(item['revision']==rev and not item['permissions'])
    issues={i['entry']:i for group in basic['groups'].values() for i in group['issues']}
    entries={q['id']:(int(n),q) for n,group in basic['groups'].items() for q in group['records']}
    require(len(entries)==6178 and len(issues)==2313 and issues.keys()<=entries.keys())
    changes=defaultdict(list)
    def add(k,kind,reading,proof,*,group=None,editor=False):
        n,q=entries[k]
        require(group is None or n==group)
        issue=issues[k]
        require(q['kind']==kind and issue['owner']==q['role'])
        target=changes[k]
        require(all(row['reading']!=reading for row in target))
        target.append(dict(reading=reading,proof=g.checksum([k,issue,q,proof]),editor=editor))
    historical={}
    for n,rows in old['groups'].items():
        for r in rows:
            k=r['entry']
            require(k not in historical and g.checksum(entries[k][1])==r['prior'])
            historical[k]=r
            if r['reading']!='unresolved':
                add(k,'decision' if r['reading']=='partial-save' else 'cue-condition',r['reading'],r,group=int(n))
    for digest,data in [(H.W.WRAPPED,lines),(H.CASES,cases)]:
        for sid,r in data['rows'].items():
            prior=r['prior'] if digest==H.W.WRAPPED else {r['previous']:r['prior']}
            for k,checksum in prior.items():
                require(not changes[k] and historical[k]['reading']=='unresolved' and g.checksum(historical[k])==checksum)
                add(k,'cue-condition','instruction-limit' if r['directive'] else 'condition',
                    [digest,sid,r],group=r['group'])
    for i,r in actors['partial'].items():
        k=g.checksum(['cue-condition',r['unit'],i])
        require(not changes[k] and historical[k]['reading']=='unresolved' and not r['permissions'])
        add(k,'cue-condition','first-subject-only',r,group=r['group'],editor=True)
    for k,r in head['labels'].items():
        require(r['unit']==entries[k][1]['unit'] and r['prior']==entries[k][1]['source'])
        add(k,'heading','title-bounds',r,editor=True)
    src=M.source_index()
    for name,r in src['holds'].items():
        ident=r['identity']
        if ident in titles['held']:continue
        require((ident in maps['citations'])!=(ident in titles['citations']))
        proof=maps['citations'].get(ident,titles['citations'].get(ident))
        k=g.checksum(['figure',r['unit'],name])
        require(entries[k][1]['source']==proof['source']==g.checksum(r))
        add(k,'figure','single-frame',proof)
    for i,r in directions['entries'].items():
        n=r['group']
        k,=[record['id'] for record in basic['groups'][str(n)]['records'] if record['kind']=='cue-outcome'
            and g.checksum(['cue-outcome',record['unit'],i])==record['id']]
        for role in ('source','story'):
            require(r['views'][role]['token']==g.checksum([B.BUNDLE,rev,role,n,k]))
        add(k,'cue-outcome','direction',r,group=n)
    direct=Direct.verified()
    target=direct['entry']
    require(direct['revision']==rev and not direct['permissions'] and direct['restriction']=='confirmed-witness-only'
            and issues[target]['identity']==direct['issue'] and g.checksum(entries[target][1])==direct['prior'])
    add(target,'cue-revelation','confirmed-witness-only',direct,group=direct['group'],editor=True)
    return basic,changes

def catalog(basic,changes,parents):
    groups={}
    for name,gp in basic['groups'].items():
        refs={r['id']:r for r in gp['records']}
        items={}
        for issue in gp['issues']:
            k=issue['entry'];r=refs[k];new=changes.get(k,[])
            items[k]=dict(owner=issue['owner'],old=g.checksum([issue,r]),comparisons=new,
                          previous=issue['identity'],state=r['state'])
        groups[name]=dict(parent=g.checksum(gp),units=len(gp['units']),records=len(refs),issues=items)
    return dict(format='edition.1',revision=basic['revision'],inputs=parents,authority='reference-only',
                groups=groups,edges=g.checksum(basic['edges']),permissions=[])

PARENTS=[*BASE,Direct.PIN]
def build():
    basic,changes=collect()
    return catalog(basic,changes,PARENTS)

class Editor:
    """Import the five established view types at one supplement edition.

    Tickets describe evidence and its limits. An issue stays unresolved for
    execution even if it has one or more independently corroborated readings.
    """
    def __init__(self,revision):
        data=verified()
        require(data['revision']==revision and data['inputs']==PARENTS and not data['permissions'])
        self._groups=data['groups']
        self._base=B.Curator(revision)
        self._prior=D.Supplement(revision)
        self._line=H.W.Reader(revision)
        self._header=H.Reader(revision)
        self.revision=revision
        self._cache={}

    def export(self,role,group):
        require(type(role) is str and role in B.ROLES and type(group) is int and str(group) in self._groups)
        if (role,group) in self._cache:return self._cache[role,group]
        base=self._base.export(role,group)
        earlier=self._prior.export(base,role,group)
        view=self._base.import_view(base,role,group)
        origin={r['token']:r for r in view['records'] if 'issue' in r}
        scope=[B.BUNDLE,self.revision,role,group]
        data=self._groups[str(group)]
        receipts=[]
        for k,v in data['issues'].items():
            if role not in ('source',v['owner']):continue
            token=g.checksum([*scope,k]);r=origin.pop(token)
            require(v['owner']==r['owner'] and v['state']==r['state'] and
                    r['issue']==g.checksum([*scope,v['previous']]))
            evidence=[]
            for q in v['comparisons']:
                if q['editor'] and role!='source':continue
                evidence.append(dict(reading=q['reading'],proof=g.checksum([EDITION,scope,r,q])))
            receipts.append(dict(token=token,issue=r['issue'],owner=r['owner'],state=r['state'],evidence=evidence,
                            permissions=[],receipt=g.checksum([EDITION,scope,data['parent'],r,evidence])))
        require(not origin)
        result=g.encode(dict(format='restricted-edition.1',role=role,group=group,revision=self.revision,
            edition=EDITION,authority='reference-only',permissions=[],original=view,
            earlier=g.checksum(json.loads(earlier)),issues=receipts))
        self._cache[role,group]=result
        return result

    def restore(self,raw,role,group):
        require(type(raw) is bytes and 0<len(raw)<8000000 and raw==self.export(role,group))
        return json.loads(raw,object_pairs_hook=g.src.unique)

    def condition(self,raw,role,group,token):
        doc=self.restore(raw,role,group)
        require(role in ('source','story') and type(token) is str)
        receipt=next((r for r in doc['issues'] if r['token']==token),None)
        require(receipt is not None and any(q['reading'] in ('condition','instruction-limit') for q in receipt['evidence']))
        base=g.encode(doc['original']);changes=self._prior.export(base,role,group)
        found=[]
        for reader in [self._line,self._header]:
            editor=reader.bind(role,group,base,changes)
            found.extend((editor,t) for t in editor.offers() if token in t['entries'])
        require(len(found)==1)
        return found[0]

EDITION='0979225b4bad9b266e79a0e20ac47762b47abaa27b5a1ca9ee9e105c7558eaf8'
def verified():
    return bound('editor-edition',EDITION)
