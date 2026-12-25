"""Compare route obligations across the map owner's versioned panel groups.

A panel citation and a keyed endpoint are distinct from a landing. Every
occurrence is retained, including repeated marks within a single frame.
"""
from hashlib import sha256
import json

from atlas_assignments import Index, ASSIGNMENTS
from atlas_scope import source_index, SCOPE
from connection_records import BASE, private, load, seal, encode, require

ROUTES='541d88d46f3b4998bb9044f8a0a5378e4c2db697e7c02dd861bfb468a16e6cce'
PANEL='6f4e2a60afb107aadc09f3c93e639299ff89eede8b37dcb4911524fdbc43a35f'


def document():
    folder=BASE.parent/'production-maps'
    private(folder,True)
    matches=[]
    for p in folder.glob('*/*panel*.json'):
        private(p.parent,True)
        private(p)
        raw=p.read_bytes()
        if sha256(raw).hexdigest()==PANEL:
            matches.append(json.loads(raw))
    require(len(matches)==1)
    return matches[0]


def assemble():
    panel=document()
    revision=panel['revision']
    d=load(ROUTES,revision)
    sites=Index(revision)
    scope=source_index()
    require(panel['format']=='andnd.panel-review.1' and panel['permissions']==[] and
            panel['authority']=='authoring-only' and scope['revision']==revision)
    placements={}
    for name,place in d['places'].items():
        record=sites._index['places'].get(name)
        if not record:
            require(place['assignment'] is None)
            continue
        require(seal(record)==place['assignment'])
        tag,figure=record['tag'],record['figure']
        keyed=scope['approved'][tag]
        row=panel['references'][tag]
        require(row['prior']=='citation' and row['status']=='observed')
        require(row['unit']==record['unit']==keyed['unit'] and row['source']==keyed['source'])
        require(row['identity']==record['record']==keyed['identity'] and figure==keyed['figure'])
        require(row['observations'] and len({a['frame'] for a in row['observations']})==1)
        frame=row['observations'][0]['frame']
        plate=panel['frames'][frame]
        require(plate['plate']==figure and plate['permissions']==[] and
                plate['measured'] is False and tag in plate['keys'])
        view=sites.project('cast-citation',figure,tag)
        require(not view['permissions'] and view['place']==name)
        expected={k:v['association'] for table in (d['residents'],d['encounters']) for k,v in table.items()
                  if v['site']==name}
        require({v['identity']:v['citation'] for v in view['records']}==expected)
        placements[name]=dict(frame=frame,figure=figure,assignment=seal(record),presence=seal(view),
                marks=[seal(v) for v in row['observations']],source=seal(row),register=seal(plate))
    endpoints={}
    for k,row in d['links'].items():
        sides=[]
        for side in ('a','b'):
            name=row[side]
            sides.append(dict(place=name,definition=seal(d['places'][name]),
                              panel=seal(placements[name]) if name in placements else None))
        acknowledgements=[seal([k,seal(row),sides[i],sides[1-i]]) for i in (0,1)]
        endpoints[k]=dict(ends=sides,link=seal(row),directions=acknowledgements,
            gate=seal(d['policies'][row['gate']]) if row['gate'] else None)
    return dict(authority='authoring-only',permissions=[],revision=revision,
        parents=[ROUTES,ASSIGNMENTS,SCOPE,PANEL],placements=placements,endpoints=endpoints)


class Check:
    def __init__(self):
        self._d=assemble()
        self.digest=seal(self._d)

    def issue(self,name,side):
        require(type(side) is int and side in (0,1) and name in self._d['endpoints'])
        record=self._d['endpoints'][name]
        return dict(kind='route-citations',authority='citation-only',permissions=[],revision=self._d['revision'],
            stamp=self.digest,link=name,side=side,gate=record['gate'],pair=record['directions'][side],
            marks=[record['ends'][i]['panel'] for i in (side,1-side)])

    def verify(self,receipt):
        require(type(receipt) is dict)
        expected=self.issue(receipt.get('link'),receipt.get('side'))
        require(encode(receipt)==encode(expected))
        return expected

    def compare(self,receipts):
        """Return the exact stale and missing pairs without accepting any."""
        require(type(receipts) is list and len(receipts)<=144)
        known={(name,side) for name in self._d['endpoints'] for side in (0,1)}
        stale=set()
        for receipt in receipts:
            require(type(receipt) is dict)
            k=receipt.get('link'),receipt.get('side')
            require(type(k[1]) is int and k in known)
            known.remove(k)
            if encode(receipt)!=encode(self.issue(*k)):
                stale.add(k)
        return known,stale
