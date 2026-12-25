"""Plan removal of dormant presentation overrides only. Never writes game files."""
from recheck import *
import subprocess
P=base/'4.1'
def run():
    cases={
    'game/object-session.js':{55:',capabilities={}',97:None,201:'capabilities.reasons&&',230:'if(capabilities.optional!==false)',241:'if(capabilities.menuSteps!==false)'},
    'game/creator-ui.js':{9:'expedition||',102:'expedition||',246:"expedition?ui.expeditionTitle+' · Start at level '+(ui.expeditionLevel||5):",552:'expedition||',995:'expedition||'},
    'game/session-ui.js':{49:None,85:None,102:None,120:None,138:"catalog?'New · '+catalog.houseTitle:",139:None,1093:None}}
    beforeAfter=[];verification=[]
    for path,changes in cases.items():
        m,b=current(path);lines=b.splitlines(keepends=True);z=b;ranges=[]
        for i,key in sorted(changes.items(),reverse=True):
            token=key.encode() if key else lines[i-1]
            assert lines[i-1].count(token)==1
            if not key:assert b'catalog' in token or b'capabilities' in token
            a=len(b''.join(lines[:i-1]))+lines[i-1].index(token);c=a+len(token)
            assert z[a:c]==token
            z=z[:a]+z[c:]
            ranges.append(dict(start=a,end=c,line=i,endLine=i,unit='byte',sha256=digest(token),operation='replace',replacement='',symbol='Delete dormant '+('shelf selector' if b'catalog' in token else 'HUD suppression' if b'capabilities' in token else 'expedition creation override')))
        subprocess.run(['node','--check'],input=z,check=True)
        if 'creator-' in path:
            assert [l for l in z.splitlines(True) if b'expedition' in l]==[lines[7],lines[14]]
        if 'session-ui' in path:assert b'catalog' not in z and b'CampaignShelf66' not in z
        if 'object-' in path:assert b'capabilities' not in z and b'!room.canTapStep(a.id)' in z
        prev=[json.loads(q)['after'] for q in (P/'projected-local-v2.jsonl').read_text().splitlines() if json.loads(q)['path']==path]
        if prev:assert prev==[digest(b)]
        verification.append(dict(path=path,overlapLocalV2=bool(prev),check='projected source syntax and selector residue checked'))
        beforeAfter.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=ranges,kind='mixed',group='guidance',rules=['3','8','17'],preserve='Draft namespace including expedition and previous readers, hardware loss menu steps, camera, authorization and shared rules.',risk='Injected shelf callbacks and expedition-only rules no longer available. Reasons now visible when provided. Structured unavailable rows require 5.3 display integration.',approval=False))
    out=P/'projected-inactive.jsonl'
    with out.open('w') as f:
        for row in beforeAfter:rows(f,row)
    proof=dict(sha256=pin(out),checks=verification,scope='No draft, bookmark, previous save, storage, transport, producer, renderer or policy changed. Creator expedition flag and draftKey retained only as a pair for storage compatibility. No surviving caller of override options in standard entry.',caller=['game/session-ui.js:47,902','game/campaign-catalog.js returns only houseTitle','tests/unified-view.cjs:56','tests/room-object-menu.cjs:319','tests/follow-camera.cjs:144'],limitations='Syntax and source inspection only. Dry run only. No applied changes.')
    (P/'projected-inactive-proof.json').write_text(json.dumps(proof,indent=1))
    print(pin(out))
if __name__=='__main__':run()
