"""Reconcile the paper-only supplements against the actual outstanding inventory."""
from collections import Counter
from pathlib import Path
import json,sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_cell_edges as C
import atlas_edition as E
import seam_review as S
from atlas import require,g

def run():
    primary=E.B.verified()
    current=E.verified()
    cells=C.verified()
    require(cells['inputs'][0]==E.EDITION and primary['revision']==current['revision']==cells['revision'])
    left=Counter();other=Counter();conditions=0;count=Counter()
    for n,b in current['groups'].items():
        original=primary['groups'][n]
        require(g.checksum(original)==b['parent'])
        bykey={r['id']:r for r in original['records']}
        some=Counter()
        for i,r in b['issues'].items():
            count['issues']+=1
            if i in cells['rows']:
                cell=cells['rows'][i]
                require(cell['parent']==r['old'] and cell['group']==int(n) and not r['comparisons'])
                count['cellSupplement']+=1
            elif r['comparisons']:
                count['editionSupplement']+=1
                if any(w['reading']=='first-subject-only' for w in r['comparisons']):
                    require(bykey[i]['kind']=='cue-condition')
                    count['incompleteParticipant']+=1
            elif r['state']=='withheld':
                some[bykey[i]['kind']]+=1
            else:count['otherOriginalIssues']+=1
        left.update(some)
        require(some)
        if some['cue-condition']:conditions+=1
        else:other.update(some)
    require(sum(count.values())-count['issues']-count['incompleteParticipant']+sum(left.values())==count['issues'])
    require(left['cue-condition']+count['incompleteParticipant']==662 and left['cell']==4)
    # Recheck direct references when the identity and condition readers advance.
    claims=E.P.trusted('atlas-claims',E.P.CLAIMS)
    markers={m['id']:m for m in claims['markers']}
    contexts=E.P.checked()['contexts']
    added=set(E.H.verified()['rows'])|set(E.H.W.verified()['rows'])
    saves=set(E.D.F.verified()['held'])
    require(len(saves)==8 and not any(saves.intersection(markers[i].get('related',[]))
            for s in added for i in contexts[s]['markers']))
    print('PASS',json.dumps(dict(count,originalGroups=len(current['groups']),conditionGroups=conditions,
        noSupplement=left,otherGroups=other,unboundSaves=len(saves)),sort_keys=True))
    # Both map-owner supplements postdate the original crossing ledger.
    inputs=S.inputs()[-1]
    supplement=S.pinned(S.ROOT/'supplement32.json','30d43caa8173dfde10acebcb183fe25497ef4d52a848197e36b900ac4481576b')
    half=S.pinned(S.ROOT/'halves32.json','ed61cf44cc8fec5cd4b7de4634d53bf0e1a55959a6291f6b6c12f4050b5d63ca')
    require(not half['permissions'] and not supplement['permissions'] and
            not any(q['permissions'] for q in supplement['receipts'].values()))
    _,register,atlas,controls,*_=inputs
    require(half['entries'].keys()<=controls['grids'].keys() and supplement['queue'].keys()==atlas['holds'].keys())
    ids={v['identity']:v for v in supplement['receipts'].values()}
    require(len(ids)==len(supplement['receipts'])==111)
    require(ids.keys()==E.M.verified()['citations'].keys()|E.T.verified()['citations'].keys())
    require({register['aliases'][t] for t in supplement['retained']}==E.T.verified()['held'].keys())
    placements=S.assemble()['placements'];frames={v['frame'] for v in placements.values()}
    require(len(placements)==57 and not frames.intersection(half['entries']) and not frames.intersection(supplement['queue']))
    require(not frames.intersection(r['frame'] for r in ids.values()))
    print('PASS 111 added and 61 retained citation identities agree. None of the seven planning grids, 40 held grid addresses or added citation frames intersects the 57 placements. No crossing rights.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[q.lineno for q in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
