"""Verify handoff owner, location and original patch evidence in reverse order."""
import sys,traceback,json,re
from pathlib import Path
from collections import Counter
from hashlib import sha256
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_panels as A
from atlas import L,g,require,pin
from atlas_identities import graph

def run():
    d=A.verified();require(d==A.build())
    h,p,s=A.inputs();z=A.bound('source-patches',A.PATCHES)
    if '--rebuild' in sys.argv:require(A.read_patches()==z)
    u,layout,path=L.inputs()
    refs=s['holds']|s['approved'];keys={i:t for i,t in graph()['anchors'].items() if t['kind'] in ('location','crypt','plan-key','overland')}
    require(keys.keys()==h['owners'].keys())
    reader=A.Reviewer(d['revision'])
    counter=Counter()
    def reject(f,*args):
        try:f(*args)
        except ValueError:counter['rejected']+=1;return
        raise AssertionError
    reject(A.Reviewer,'obsolete')
    reject(A.scene.read,'handoff.json',A.PANEL)
    reject(A.scene.read,'panels.json',A.INDEX)
    checked=set();located=set()
    with L.pdf.PdfDocument(path) as doc:
        for fig,img in p['images'].items():
            page=doc[u[img['unit']]['pdf']-1];bitmap=page.render(scale=1)
            try:
                full=bitmap.to_pil()
                require(sha256(full.tobytes()).hexdigest()==img['page'])
                for frame,view in p['frames'].items():
                    if view['plate']!=fig:continue
                    counter['frames']+=1
                    origin=view['crop'][:2]
                    for tag in view['keys']:
                        rec=refs[tag];owner=h['owners'][rec['identity']]
                        require(frame in owner['frames'] and fig in s['scopes'][owner['scope']]['figures'])
                        for mark in p['references'][tag]['observations']:
                            if mark['frame']!=frame:continue
                            x,y=[round(start+q) for start,q in zip(origin,mark['local'],strict=True)]
                            stamp=g.checksum([tag,mark])
                            require(stamp not in checked)
                            raw=full.crop((x-5,y-5,x+6,y+6)).tobytes()
                            require(sha256(raw).hexdigest()==mark['patch']==z['patches'][stamp]['patch'])
                            checked.add(stamp);located.add(rec['identity'])
            finally:bitmap.close();page.close()
    require(checked==z['patches'].keys() and len(located)==534)
    for identity,owner in h['owners'].items():
        tag=owner['key'];r=refs[tag];k=keys[identity]['unit']
        require(k==r['unit'] and r['identity']==identity and r['scope']==owner['scope'])
        if identity not in d['citations']:
            reject(reader.locate,'map-citations',r['scope'],identity)
            if identity in d['held']:counter[d['held'][identity]['verdict']]+=1
            continue
        answer=reader.locate('map-citations',r['scope'],identity)
        require(answer['permissions']==[] and answer['status']=='citation-only')
        require(owner['prior']=='multiple' and owner['frames']==[answer['frame']])
        require(answer['figure']==p['frames'][answer['frame']]['plate'])
        require(answer['source']==g.checksum(r) and tag in s['holds'])
        proof=d['citations'][identity]
        cuts=[str(q).strip() for _,q in u[k]['headings'] if re.match('^'+re.escape(tag)+r'\b',q,re.I)]
        require(len(cuts)==1 and pin(cuts[0][:len(tag)])==proof['heading']['code'])
        require(proof['heading']['proof']['allOptical'])
        counter['citations']+=1
        counter['independentPrint']+=any(q['match'] for q in proof['observations'])
        for wrong in ('travel','map','story','use','occupancy','geometry'):
            reject(reader.locate,wrong,r['scope'],identity)
        reject(reader.locate,'map-citations',r['scope']+'0',identity)
        reject(reader.locate,'map-citations',r['scope'],tag)
    require(counter['citations']==84 and len(d['held'])==88)
    print('PASS',json.dumps(dict(counter,originalPatches=len(checked),originalKeys=len(keys),grants=0),sort_keys=True))
    print('Source citation supplement',A.CITATIONS)
    print('Existing citations unchanged. The 84 single-frame source references do not establish physical coordinates. No new gameplay or placement permission.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
