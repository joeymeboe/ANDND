"""Independent negative evidence for proposed floor and crossing endpoints.

Uses native pixels and their repetition on the measured lattice. Never reads an
answer sheet, never expands the outline, and never joins disconnected islands.
"""
import cv2
import numpy as np
from . import regional, surfaces


def _materials(rgb, grid):
    nr,nc=grid['rows'],grid['cols']
    def indices(axis,n,lim):
        k=np.arange(n)[:,None]+np.linspace(.16,.84,17)
        return (grid[axis]+grid['d'+axis]*k).astype(int).clip(0,lim-1)
    rows,cols=indices('y',nr,len(rgb)),indices('x',nc,rgb.shape[1])
    patches=rgb[np.ix_(rows.ravel(),cols.ravel())].reshape(nr,17,nc,17,3).transpose(0,2,1,3,4)
    # The outermost cells are a reference, never an unconditional cut.
    lab=cv2.cvtColor(np.ascontiguousarray(patches.reshape(-1,17,3)),cv2.COLOR_RGB2LAB)
    lab=lab.reshape(nr,nc,-1,3).astype('float32')
    color=np.median(lab,axis=2)
    rough=np.median(abs(lab[...,0]-color[...,0,None]),axis=2)
    stats=np.concatenate([color,rough[...,None]],axis=2)
    rim=np.zeros((nr,nc),bool)
    rim[[0,-1],:]=True
    rim[:,[0,-1]]=True
    ref=stats[rim]
    med=np.median(ref,axis=0)
    spread=np.maximum([6.,1.5,1.5,1.5],1.4826*np.median(abs(ref-med),axis=0))
    distance=np.sqrt(np.sum(((stats-med)/spread)**2,axis=2))
    return distance,color[...,0],rough


def audit(rgb,grid,proposal,area,*,source_cuts=()):
    proof=area['evidence']
    if 'coveragePct' not in proof:
        return
    floor=np.array([list(row) for row in area['rows']])=='.'
    incoming=floor.copy()
    uncertain=np.zeros_like(floor)
    for r,c in area['uncertain']:
        uncertain[r,c]=True
    method=proposal['method']
    reasons={}
    tile=proof.get('materialCheck',{})
    records=proof['regions']=dict(method=method,candidateRows=proof.get('candidateRows',area['rows']),
                                  projectedRows=area['rows'],tileRows=tile.get('rows'),tileMode=tile.get('mode'))
    exact=np.zeros_like(floor)
    # A digital palette already has the independent material veto at projection.
    # Independently reject changes on ambiguous natural drawings.
    if method=='palette' and 'candidateRows' in proof:
        incoming=np.array([list(row) for row in proof['candidateRows']])=='.'
        area['walls']=[c['edge'] for c in proof['crossings']['cuts']]
        exact,records['digital']=regional.digital(rgb,grid,incoming,[*area['walls'],*source_cuts])
        ruled=proposal.get('candidates',[{}])[0].get('evidence',{}).get('ruled',{})
        if ruled.get('inset'):
            confirmed,records['inset']=regional.inset(rgb,grid)
            exact=confirmed&incoming
            records['digital']['rimRGB']=records['inset']['rimRGB']
        reasons['tile disagreement']=incoming&~floor
    if method!='palette':
        tiles=surfaces.analyze(rgb,grid)
        independent=tiles['evidence']
        records.update(tileRows=tiles['rows'],tileMode=independent.get('mode'))
    if method!='palette' and floor.any() and 'gridVotes' in independent:
        rules=np.asarray(independent['gridVotes'])
        walls=np.asarray(independent['wallVotes'])
        conflict=np.asarray(proof['conflictPct'])
        coverage=np.asarray(proof['coveragePct'])
        center=np.asarray(proof['centerPct'])
        distance,light,rough=_materials(rgb,grid)
        ink=method in ('ink','enclosure')
        if ink:
            exact,records['digital']=regional.digital(rgb,grid,incoming,[*area['walls'],*source_cuts])
            # A gap seal can inadvertently trap empty paper. Count support
            # through the entire pocket and along both sides of the lattice.
            evidence=(rules>0)|(walls>=2)
            texture=(rough>2)|(light<230)
            empty=(~texture)&(rules==0)&(walls==0)
            n,labels=cv2.connectedComponents((empty&floor).astype('uint8'),connectivity=4)
            large=np.bincount(labels.ravel(),minlength=n)>=3
            large[0]=False
            stable=(rules>0)&floor
            flanked=cv2.filter2D(stable.astype('uint8'),-1,np.array([[0,1,0],[1,0,1],[0,1,0]]),
                                 borderType=cv2.BORDER_CONSTANT)>=2
            reasons['unsupported paper pocket']=large[labels]&~flanked
            reasons['weak enclosure']=(~evidence)&((conflict>25)|(coverage<70)|(center<75))&~flanked
            reasons['hatching']=(np.asarray(independent['darkCoveragePct'])>45)&(rules<2)
        else:
            # Reject rim-like material even inside an outline. Preserve a
            # dark floor with independent color/texture support.
            # Desaturated walls are often similar to exterior stone under
            # different lighting. Derive a per-sheet boundary between the
            # two materials and require a continuous path back to the rim.
            core=floor&(coverage>=95)&(center>=95)
            reference=~floor&(coverage<=5)
            split=2.6
            if core.sum()>=6 and reference.sum()>=6:
                inner=np.median(distance[core])
                outer=np.median(distance[reference])
                if inner>outer+2:
                    split=max(split,min(5.,(inner+outer)*.5))
            exterior=distance<split
            n,labels=cv2.connectedComponents(exterior.astype('uint8'),connectivity=4)
            rim=np.unique(np.concatenate((labels[0],labels[-1],labels[:,0],labels[:,-1])))
            outside=exterior&np.isin(labels,rim)
            reasons['exterior material']=outside | ((distance<1.65)&(rules<3))
            reasons['wall material']=((coverage<72)|(center<85))&(distance<split)&((rules<2)|(walls>=2))
            reasons['weak edge support']=(rules==0)&(walls<2)&(distance<4)
        for cut in reasons.values():
            floor &= ~cut
        proof['independent']=dict(rulingVotes=rules.tolist(),wallVotes=walls.tolist(),
                                  rimDistance=np.rint(distance*10).astype(int).tolist())
    records['auditedRows']=regional.rows(floor)
    records['auditReasons']={k:np.argwhere(incoming&v).tolist() for k,v in reasons.items()}
    recovered=exact&~floor
    records['recovered']=np.argwhere(recovered).tolist()
    floor |= recovered
    uncertain &= ~exact
    records['verifiedRows']=regional.rows(floor)
    rejected=incoming&~floor
    uncertain |= rejected
    area['uncertain']=np.argwhere(uncertain).tolist()
    area['rows']=[''.join(row) for row in np.where(floor,'.','#')]
    area['walls']=[edge for edge in area['walls'] if all(floor[tuple(p)] for p in edge)]
    proof['regionCheck']={'raw':int(incoming.sum()),'retained':int(floor.sum()),
        'withheld':{k:np.argwhere(rejected&v).tolist() for k,v in reasons.items()}}
    if floor.any() and 'no supported interior cells' in area['holds']:
        area['holds'].remove('no supported interior cells')
    if rejected.any():
        area['holds'].append(f'{int(rejected.sum())} proposed floor cells lack independent support')
    if not floor.any() and incoming.any():
        area['holds'].append('no independently supported floor')


def edges(area,passages):
    """Do not reopen a void or an ambiguous endpoint because a glyph looks like a door."""
    doubtful=set(map(tuple,area['uncertain']))
    rows=area['rows']
    checks=[]
    for d in passages['doors']:
        pair=[d['a'],d['b']]
        allowed=all(rows[r][c]=='.' and (r,c) not in doubtful for r,c in pair)
        if not allowed and d['open']:
            d['open']=False
            d['restrictions'].append('unverified landing')
            passages['holds'].append('door requires two supported endpoints')
        checks.append(dict(edge=pair,supported=allowed,open=d['open']))
    for s in passages['stairs']:
        if tuple(s['at']) in doubtful:
            s['restrictions'].append('unverified landing')
            passages['holds'].append('stair landing has conflicting evidence')
    area['evidence']['endpointChecks']=checks
