"""Compare whole, grid-aligned fills with the perimeter of each enclosed run."""
import cv2
import numpy as np

from . import surfaces


def rows(bits):
    return [''.join(row) for row in np.where(bits,'.','#')]


def digital(rgb, grid, incoming, walls):
    """Exact material, independent enclosure, repeated faces, no diffusion."""
    discover=incoming is None
    if discover:
        incoming=np.zeros((grid["rows"],grid["cols"]),bool)
    height,width=incoming.shape
    empty=np.zeros_like(incoming)
    if min(width,height)<4:
        return empty,dict(reason='insufficient perimeter')
    def samples(axis,n,limit):
        p=grid[axis]+grid['d'+axis]*(np.arange(n)[:,None]+np.linspace(.08,.92,7))
        return np.floor(p).astype(int).clip(0,limit-1).ravel()
    y=samples('y',height,len(rgb))
    x=samples('x',width,rgb.shape[1])
    data=rgb[np.ix_(y,x)].reshape(height,7,width,7,3)
    flat=(data==data[:,3:4,:,3:4]).all(axis=(1,3,4))
    if flat.mean()<.90:
        return empty,dict(reason='no repeated flat lattice')
    colors,ids=np.unique(data[:,3,:,3].reshape(-1,3),axis=0,return_inverse=True)
    ids=ids.reshape(incoming.shape)
    rim=empty.copy()
    rim[[0,-1],:]=True
    rim[:,[0,-1]]=True
    votes=np.bincount(ids[rim&flat],minlength=len(colors))
    exterior=int(votes.argmax())
    if votes[exterior]<.65*rim.sum():
        return empty,dict(reason='ambiguous perimeter material')
    # A flat paper pocket can have an outline just like a room. Require a
    # separate enclosing material with a repeated outer and inner face.
    outside=(ids==exterior)&flat
    cross=cv2.getStructuringElement(cv2.MORPH_CROSS,(3,3))
    face=cv2.dilate(outside.astype(np.uint8),cross).astype(bool)&~outside&flat&~incoming
    counts=np.bincount(ids[face],minlength=len(colors))
    shell=int(counts.argmax())
    if counts[shell]<max(6,.75*face.sum()):
        return empty,dict(reason='no consistent outer wall')
    if discover:
        incoming=~face
    body=incoming&flat&~rim&~outside&(ids!=shell)
    cuts=np.zeros((*body.shape,4),bool)
    cuts[:,:-1,1]=ids[:,1:]!=ids[:,:-1]
    cuts[:-1,:,3]=ids[1:]!=ids[:-1]
    for a,b in walls:
        (r,c),(u,v)=sorted((a,b))
        cuts[r,c,1 if r==u else 3]=True
    n,labels=cv2.connectedComponents(surfaces._expanded(body,cuts),connectivity=4)
    labels=labels[::2,::2]
    sizes=np.bincount(labels.ravel(),minlength=n)
    contacts=np.zeros(n,int)
    perimeter=np.zeros(n,int)
    for axis in (0,1):
        for step in (-1,1):
            edge=body&(labels!=np.roll(labels,step,axis))
            wall=edge&np.roll((ids==shell)&flat,step,axis)
            contacts+=np.bincount(labels[wall],minlength=n)
            perimeter+=np.bincount(labels[edge],minlength=n)
    accept=(sizes>=3)&(contacts>=4)&(contacts>=.65*perimeter)
    accept[0]=False
    runs=[dict(size=int(sizes[i]),wallSides=int(contacts[i]),sides=int(perimeter[i]),
               accepted=bool(accept[i])) for i in range(1,n)]
    return accept[labels],dict(rimRGB=colors[exterior].tolist(),wallRGB=colors[shell].tolist(),
                               flatCells=int(flat.sum()),runs=runs)


def inset(rgb,g):
    """Look for repeated wall strokes inside flat cells along exposed faces."""
    nr,nc=g['rows'],g['cols']
    empty=np.zeros((nr,nc),bool)
    if min(nr,nc)<5:
        return empty,{}
    def sample(axis,n,limit):
        steps=np.arange(n)[:,None]+np.linspace(.31,.69,5)
        return np.floor(g[axis]+g['d'+axis]*steps).astype(int).clip(0,limit-1)
    x=sample('x',nc,rgb.shape[1])
    y=sample('y',nr,len(rgb))
    data=rgb[np.ix_(y.ravel(),x.ravel())].reshape(nr,5,nc,5,3)
    flat=(data==data[:,2:3,:,2:3]).all(axis=(1,3,4))
    if flat.mean()<.90:
        return empty,{}
    colors,ids=np.unique(data[:,2,:,2].reshape(-1,3),axis=0,return_inverse=True)
    ids=ids.reshape(flat.shape)
    rim=empty.copy()
    rim[[0,-1],:]=True
    rim[:,[0,-1]]=True
    votes=np.bincount(ids[rim&flat],minlength=len(colors))
    outside=int(votes.argmax())
    if votes[outside]<.8*rim.sum() or len(colors)>32:
        return empty,{}
    # Count only a uniform band across the middle of each side. Ignore
    # painted tile centers and compare against identical probes on rim fill.
    def bands(r,c,dr,dc):
        axis='x' if dc else 'y'
        pos=(c if dc else r)[:,None]+(.0 if dc+dr<0 else 1.)
        offsets=(dc+dr)*np.linspace(.06,.21,6)
        k=np.floor(g[axis]+g['d'+axis]*(pos-offsets)).astype(int)
        patch=rgb[y[r,None,:],k[:,:,None]] if dc else rgb[k[:,:,None],x[c,None,:]]
        uniform=(patch==patch[:,:,:1]).all(axis=(2,3))
        return patch[:,:,0],uniform
    def packed(values):
        return values.astype(np.int32)@np.array([65536,256,1],np.int32)
    valid=flat&~rim
    outer=flat&(ids==outside)
    directions=((1,0),(-1,0),(0,1),(0,-1))
    exclude={}
    for dr,dc in directions:
        # Rulings can be asymmetric. Reject ordinary exterior bands sampled
        # in the same direction and all known center materials.
        br,bc=np.where(outer&np.roll(outer,(-dr,-dc),(0,1))&~rim)
        if len(br)<4:
            return empty,{}
        base,common=bands(br,bc,dr,dc)
        exclude[dr,dc]=np.union1d(packed(colors),packed(base)[common])
    accepted=empty.copy()
    remaining=512
    runs=[]
    for material in np.unique(ids[valid&~outer]):
        body=valid&(ids==material)
        n,labels=cv2.connectedComponents(body.astype('uint8'),connectivity=4)
        remaining-=n-1
        if remaining<0:
            return empty,{}
        for label in range(1,n):
            region=labels==label
            if region.sum()<4:
                continue
            sides=[]
            for dr,dc in directions:
                r,c=np.where(region&np.roll(outer,(-dr,-dc),(0,1)))
                if not len(r):
                    break
                a,steady=bands(r,c,dr,dc)
                values=packed(a)
                steady &= ~np.isin(values,exclude[dr,dc])
                sides.append(np.where(steady,values,-1))
            if len(sides)!=4:
                continue
            all_bands=np.vstack(sides)
            tones=np.unique(all_bands[all_bands>=0])
            if len(tones)>16:
                continue
            for tone in tones:
                hits=[int((side==tone).any(axis=1).sum()) for side in sides]
                if min(hits)>0 and sum(hits)>=.75*len(all_bands):
                    accepted |= region
                    runs.append(dict(size=int(region.sum()),faces=len(all_bands),
                                     contacts=hits,wall=int(tone),fill=colors[material].tolist()))
                    break
    return accepted,dict(rimRGB=colors[outside].tolist(),runs=runs)
