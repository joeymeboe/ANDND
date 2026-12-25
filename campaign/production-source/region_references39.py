"""Review cross-group references on single World windows. No inferred route or placement."""
from collections import Counter
import extended_regions38 as E
from atlas import g,require
from atlas_rulebook import bound

R=E.R
MARKERS='15de094c2b79fc6c90186b5aaf97bfde990b4f2dbb9841885492eb4b8410548a'
INPUTS=[R.DIGEST,R.ROLLUP,E.DIGEST,MARKERS]

class Reviewer:
    def __init__(self,revision):
        data=R.verified();marker=R.S.pinned(R.S.ROOT/'markers38.json',MARKERS)
        require(data['revision']==revision==marker['sourceRevision'] and marker['inputs']['source']==R.DIGEST
            and marker['inputs']['register']==R.ROLLUP and not marker['permissions'] and marker['authority']=='citation-only'
            and all(marker[x] is None for x in ('movement','arrival','placement','chart')))
        self._register=R.Register(revision)
        self._rows=marker['regions'];self._data=data
        self._links={}
        extras=bound(E.NAME,E.DIGEST)
        require(extras['revision']==revision and extras['inputs']==E.INPUTS and not extras['permissions'])
        for k,r in data['references'].items():
            if r['source']==r['destination'] or r['target']not in data['identities']:continue
            self._links[k]=(r['target'],'cross-group',g.checksum(r))
        for k,r in extras['rows'].items():
            require(k not in self._links)
            self._links[k]=(r['identity'],'extended',g.checksum(r))

    def counts(self):
        result=Counter()
        for target,kind,_ in self._links.values():
            place=self._data['identities'][target]
            entry=self._rows[place['region']].get(target)
            if entry is None:
                require(place['status']=='held' or len(place['frames'])!=1)
                result[kind+'-held']+=1
            else:
                result[kind+('-unfitted' if entry.get('window')is None else '-window')]+=1
        return dict(result)

    def inspect(self,role,reference,region,packet,identity,claim):
        require(role=='map-citations' and type(reference)is str and reference in self._links)
        target,kind,parent=self._links[reference]
        require(identity==target and type(region)is str and self._data['identities'][target]['region']==region)
        proof=self._register.bind(role,region,packet).inspect(identity)
        require(identity in self._rows[region])
        row=self._rows[region][identity]
        require(row['proof']==proof and not row['permissions'] and row.get('window') is not None and row.get('section') is not None)
        expected=dict(status=row['status'],section=row['section'],window=row['window'],marks=len(row['marks']),
                 references=proof['references'],otherGroups=proof['otherGroups'],signature=R.pin([MARKERS,region,identity,row]),
                 permissions=[],chart=None,movement=None,arrival=None,placement=None)
        require(type(claim)is dict and g.encode(expected)==g.encode(claim))
        # A reference to the other source group would only be corroborating
        # text. Its existence cannot establish a reverse movement permission.
        source=self._data['references'].get(reference)
        reverse=None
        if source:
            reciprocal=[k for k,r in self._data['references'].items() if r['source']==source['destination']
                        and r['destination']==source['source'] and r['target']in self._data['identities']
                        and self._rows[self._data['identities'][r['target']]['region']].get(r['target'],{}).get('window')is not None]
            reverse=len(reciprocal)
        return dict(proof=g.checksum([INPUTS,parent,reference,identity,region,expected]),kind=kind,reciprocalCitations=reverse,
                    permissions=[],movement=None,arrival=None,placement=None,reverse=None,eligibility=None)
