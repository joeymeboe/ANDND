"""Grid-independent region proposals and reusable contours for authoring.

All proposal functions work on image pixels. A saved record can be projected
again without rerunning segmentation. Grid positions never enter propose().
"""
from . import ink_regions, color_regions, boundaries, surfaces, regional
import cv2
import numpy as np


def working(rgb, size=None):
    h,w=rgb.shape[:2]
    if size is None:
        scale=min(1.,1800/max(h,w))
        size=[max(1,round(w*scale)),max(1,round(h*scale))]
    return rgb if size==[w,h] else cv2.resize(rgb,tuple(size),interpolation=cv2.INTER_AREA)


def _rings(bits):
    """Ordered pixel-center rings, holes and islands. Use even-odd fill."""
    contours,hierarchy=cv2.findContours(bits.astype('uint8'),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return []
    return [dict(parent=int(hierarchy[0,i,3]),xy=p[:,0,:].tolist()) for i,p in enumerate(contours)]


def _fill(size,rings):
    mask=np.zeros((size[1],size[0]),np.uint8)
    if rings:
        cv2.drawContours(mask,[np.asarray(r['xy'],np.int32) for r in rings],-1,1,cv2.FILLED)
    return mask.astype(bool)


def _palette(rgb):
    # Explicit digital tiles are often an unusually small, exact palette.
    # Determine the enclosing material from exposed faces, before knowing
    # anything about the square size. Leave annotated margins outside.
    h,w=rgb.shape[:2]
    if min(h,w)<24:
        return
    sample=rgb[::max(1,h//200),::max(1,w//200)]
    palette,count=np.unique(sample.reshape(-1,3),axis=0,return_counts=True)
    if count.max()<.25*count.sum() or count.max()+1>=count.sum():
        return
    if len(count)>64 and np.sort(count)[-32:].sum()<.965*count.sum():
        return
    color=tuple(map(int,palette[count.argmax()]))
    background=cv2.inRange(rgb,color,color)
    _,_,stats,_=cv2.connectedComponentsWithStats(background,connectivity=4)
    x,y,width,height,area=stats[1+stats[1:,4].argmax()].tolist()
    if width<.8*w or height<.8*h or area<.2*h*w:
        return
    panel=np.zeros((h,w),bool)
    panel[y:y+height,x:x+width]=True
    body=panel&(background==0)
    if body.sum()<64:
        return
    core=cv2.erode(body.astype(np.uint8),np.ones((3,3),np.uint8))>0
    if core.sum()<.53*body.sum():
        return
    # Require stable flat runs, not ruled ink or a hatch pattern.
    stable=(cv2.erode(rgb,None)==cv2.dilate(rgb,None)).all(axis=-1)
    if stable[body].mean()<.50:
        return
    edge=body & (cv2.dilate(background,cv2.getStructuringElement(cv2.MORPH_CROSS,(3,3)))>0)
    if not edge.any():
        return
    face=np.median(rgb[edge],axis=0)
    wall=(rgb==face).all(axis=-1)&body
    inside=body&~wall
    shell=bool(wall[edge].mean()>.91 and inside.sum()>.14*body.sum())
    return dict(mask=inside if shell else body,barriers=wall if shell else None,
                quality=.91,evidence=dict(background=list(color),separateShell=shell,
                                           panel=[x,y,width,height]))


def _paper(rgb):
    # Independent hypothesis. Locate pockets of paper behind continuous
    # ink and hatching, even if a long wall is only a few pixels wide.
    gray=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)
    h,w=gray.shape
    if min(h,w)<60 or (gray>210).mean()<.32 or (gray<125).mean()<.003:
        return
    u=max(2,round(max(w,h)/530))
    black=(gray<165).astype(np.uint8)
    dense=cv2.blur(black.astype('float32'),(4*u+1,4*u+1))
    stroke=cv2.morphologyEx(black,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_CROSS,(3,3)))
    fence=(stroke>0)|(dense>.21)
    if fence.mean()<.002:
        return
    # Independent flood at two gap widths. Only recover the contour
    # adjoining each enclosed core, never union entire bounding boxes.
    result=np.zeros_like(fence)
    counts=[]
    for radius in (u,4*u):
        k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*radius+1,)*2)
        allowed=cv2.erode((~fence).astype(np.uint8),k)
        _,ids,stats,_=cv2.connectedComponentsWithStats(allowed,connectivity=4)
        keep=stats[:,4] >= (3*u)**2
        keep[0]=False
        keep[np.concatenate([ids[0],ids[-1],ids[:,0],ids[:,-1]])]=False
        counts.append(int(keep.sum()))
        result |= cv2.dilate(keep[ids].astype(np.uint8),k)>0
        if radius==u:
            narrow=result.sum()
    result &= ~fence
    if not .003<result.mean()<.88:
        return
    # Count supported pixels, not rooms. Closing a single tiny symbol must
    # not give the entire outline a high score on open-entry drawings.
    share=float(narrow/result.sum())
    return dict(mask=result,barriers=fence,quality=.44+.31*share,
                evidence=dict(pockets=counts,narrowSealShare=share))


def _rank(candidate):
    m=candidate['mask']
    # Penalize proposals that classify most of the outside border as floor
    # and masks consisting of dust. Do not reward topology-changing bridges.
    rim=np.concatenate((m[0],m[-1],m[:,0],m[:,-1]))
    support=cv2.erode(m.astype('uint8'),np.ones((3,3),np.uint8)).sum()/max(1,m.sum())
    return float(candidate['quality']*(1-.65*rim.mean())*(.65+.35*support))


def ruled(rgb,g):
    """Recover flat, wall-enclosed runs only on a calibrated, bounded lattice."""
    h,w=rgb.shape[:2]
    nr,nc=g['rows'],g['cols']
    if nr*nc>65536 or min(g['dx'],g['dy'])<12:
        return
    if g['x']<0 or g['y']<0 or g['x']+nc*g['dx']>w+1 or g['y']+nr*g['dy']>h+1:
        return
    cells,proof=regional.digital(rgb,g,None,[])
    if not cells.any():
        cells,proof=regional.inset(rgb,g)
        proof['inset']=True
    if not cells.any():
        return
    # Work at normal contour resolution. Keep the original image intact for
    # material checks, cut probes and detection of narrow thresholds.
    image=working(rgb)
    size=list(image.shape[1::-1])
    def index(axis,length,scale):
        return np.floor(((np.arange(length)+.5)*scale-g[axis])/g['d'+axis]).astype(int)
    x=index('x',size[0],w/size[0])
    y=index('y',size[1],h/size[1])
    mask=cells[np.ix_(y.clip(0,nr-1),x.clip(0,nc-1))]
    mask &= ((y>=0)&(y<nr))[:,None]&((x>=0)&(x<nc))
    if not mask.any():
        return
    return _record({'palette':dict(mask=mask,quality=.65,evidence=dict(ruled=proof))},size,w,h)


def propose(rgb):
    """Store polygons in working pixels with an explicit transform to source."""
    h,w=rgb.shape[:2]
    image=working(rgb)
    size=list(image.shape[1::-1])
    candidates={}
    def add(name,proposal):
        if proposal is not None and proposal['mask'].any():
            candidates[name]=proposal
    # Nearest sampling retains discrete material IDs for large tile drawings.
    native=rgb if [w,h]==size else cv2.resize(rgb,tuple(size),interpolation=cv2.INTER_NEAREST)
    add('palette',_palette(native))
    if not candidates:
        add('ink',ink_regions.propose(image))
        if 'ink' in candidates or (np.ptp(image[::4,::4],axis=2)>22).mean()<.08:
            add('enclosure',_paper(image))
        if 'ink' not in candidates:
            add('paint',color_regions.propose(image))
            # A second, coarser independent fit reduces the influence of
            # individual stones, thin printed lines and texture.
            if min(size)>=260 and 'paint' in candidates:
                coarse=cv2.resize(image,None,fx=.55,fy=.55,interpolation=cv2.INTER_AREA)
                second=color_regions.propose(coarse)
                if second:
                    second['mask']=cv2.resize(second['mask'].astype('uint8'),tuple(size),
                                               interpolation=cv2.INTER_NEAREST)>0
                    add('paint-coarse',second)
    if not candidates:
        return
    return _record(candidates,size,w,h)


def _record(candidates,size,w,h):
    ranked=sorted(candidates,key=lambda k:_rank(candidates[k]),reverse=True)
    main=candidates[ranked[0]]
    mask=main['mask'].copy()
    barriers=main.get('barriers')
    disagreement=np.zeros_like(mask)
    summary=[]
    for name in ranked:
        sample=candidates[name]
        alt=sample['mask']
        iou=float((mask&alt).sum()/max(1,(mask|alt).sum()))
        summary.append(dict(method=name,score=round(_rank(sample),4),overlap=round(iou,4),
                            area=int(alt.sum()),evidence=sample['evidence']))
        disagreement |= mask!=alt
    # Keep uncertainty as evidence rather than opening the union of the masks.
    polygons=_rings(mask)
    if not np.array_equal(_fill(size,polygons),mask):
        raise ValueError('lossy floor contour')
    return dict(version=2,size=size,sourceSize=[w,h],sourcePerPixel=[w/size[0],h/size[1]],
                method=ranked[0],candidates=summary,polygons=polygons,
                barriers=_rings(barriers) if barriers is not None else [],
                disagreement=_rings(disagreement),floorPixels=int(mask.sum()))


def _coverage(mask,g,inset):
    # Integral images preserve subregions and interior holes and have
    # constant query cost per square, independent of original resolution.
    table=cv2.integral(mask.astype('uint8'),sdepth=cv2.CV_64F)
    def bounds(n,origin,step,lim):
        a=origin+step*np.arange(n)
        low,high=[np.rint(a+step*t).astype(int) for t in (inset,1-inset)]
        span=np.maximum(1,high-low)
        return low.clip(0,lim),high.clip(0,lim),span
    x,z,w=bounds(g['cols'],g['x'],g['dx'],mask.shape[1])
    y,b,h=bounds(g['rows'],g['y'],g['dy'],mask.shape[0])
    return (table[np.ix_(b,z)]-table[np.ix_(b,x)]-table[np.ix_(y,z)]+table[np.ix_(y,x)]) / np.outer(h,w)


def project(rgb,g,record):
    """Sample only after registration. Call again for an alternate lattice."""
    if record['version']!=2 or list(rgb.shape[1::-1])!=record['sourceSize']:
        raise ValueError('outline and art do not match')
    size=record['size']
    sx,sy=record['sourcePerPixel']
    frame=dict(g,x=g['x']/sx,y=g['y']/sy,dx=g['dx']/sx,dy=g['dy']/sy)
    if min(frame['dx'],frame['dy'])<5:
        return dict(rows=['#'*g['cols']]*g['rows'],walls=[],uncertain=[],
                    holds=['insufficient working resolution for crossing checks'],evidence={})
    mask=_fill(size,record['polygons'])
    barriers=_fill(size,record['barriers']) if record['barriers'] else None
    coverage=_coverage(mask,frame,.06)
    center=_coverage(mask,frame,.31)
    doubt=_coverage(_fill(size,record['disagreement']),frame,.15)
    solid=_coverage(barriers,frame,.31) if barriers is not None else np.zeros_like(center)
    floor=((coverage>=.45)&(center>=.50)|(coverage>=.70)&(center>=.36)) & (solid<.5)
    uncertain=((coverage>.12)&(coverage<.73)) | (doubt>.22) | ((coverage>.3)!=(center>.5))
    raw=[''.join(row) for row in np.where(floor,'.','#')]
    material=None
    if record['method']=='palette':
        # Flat digital drawings also encode individual props as material IDs.
        # Reuse the tile reader only to veto exclusions inside the outline.
        # Its ruling test cannot add any squares or exclude unruled paper.
        tiles=surfaces.analyze(rgb,g)
        support=np.array([list(row) for row in tiles['rows']])=='.'
        material=dict(mode=tiles['evidence'].get('mode'),rows=tiles['rows'],
                      holds=tiles['holds'],excluded=0)
        if not tiles['holds']:
            material['excluded']=int((floor&~support).sum())
            uncertain |= floor!=support
            floor &= support
    rows=regional.rows(floor)
    # Inspect all projected edges before any material veto, including those
    # that may later be independently confirmed by a repeated wall face.
    audit=boundaries.inspect(working(rgb,size),frame,mask,barriers,raw)
    def pct(x):
        return np.rint(100*x).astype(int).tolist()
    info=dict(mode='outline-'+record['method'],candidateRows=raw,coveragePct=pct(coverage),centerPct=pct(center),
              conflictPct=pct(doubt),crossings=audit['evidence'])
    if material:
        info['materialCheck']=material
    holds=list(audit['holds'])
    if not floor.any():
        holds.append('no supported interior cells')
    if len(record['candidates'])>1 and record['candidates'][1]['overlap']<.5:
        holds.append('competing region proposals disagree, inspect before use')
    walls=[e for e in audit['walls'] if all(floor[tuple(p)] for p in e)]
    return dict(rows=rows,walls=walls,uncertain=np.argwhere(uncertain).tolist(),holds=holds,evidence=info)
