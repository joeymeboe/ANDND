"""Register page-pixel axes independently from explicitly verified world scale."""
from math import isfinite
from collections import Counter
from .panel_review31 import check,point,inside
BASIS={'up':((1,0),(0,-1)), 'down':((-1,0),(0,1)),
       'left':((0,-1),(-1,0)), 'right':((0,1),(1,0))}

def world_axes(box):
    check(box['north'] in (*BASIS,None))
    check(not box['measured'] and not box['permissions'])
    basis=BASIS.get(box['north'])
    x,y,r,b=box['crop']
    check(point([x,y]) and point([r,b]) and r>x and b>y)
    return dict(origin=[x,y],limit=[r,b],basis=basis,units='page-pixels',scale=None,
                orientation='known' if basis else 'drawing-only')

def project(axis,p,inverse=False):
    check(point(p) and axis['units']=='page-pixels' and axis['scale'] is None)
    m=axis['basis'] or ((1,0),(0,1))
    check(m in BASIS.values() or axis['basis'] is None)
    if inverse:
        return [sum(m[j][i]*p[j] for j in (0,1))+axis['origin'][i] for i in (0,1)]
    return [sum(row[i]*(p[i]-axis['origin'][i]) for i in (0,1)) for row in m]

def register(index):
    check(index['authority']=='authoring-only' and index['permissions']==[])
    axes={};stats=Counter()
    def roundtrip(name,pos):
        axis=axes[name]
        local=project(axis,pos)
        check(all(isfinite(x) for x in local))
        back=project(axis,local,True)
        check(max(abs(a-b) for a,b in zip(back,pos))<1e-8)
    for name,box in index['frames'].items():
        axes[name]=world_axes(box)
        stats[axes[name]['orientation']]+=1
        x,y,r,b=box['crop']
        for u,v in [(x,y),(x,b),(r,y),(r,b)]:
            roundtrip(name,[u,v]);stats['corners']+=1
    for row in index['references'].values():
        for obs in row['observations']:
            f=obs['frame']
            check(inside(obs['pixel'],index['frames'][f]['crop']))
            roundtrip(f,obs['pixel']);stats['marks']+=1
    return axes,dict(stats)


def native_fit(name, dimensions, cols, rows, north, feet, references):
    """Verify whole-pixel marks against the existing three-pixel limit.

    Use rational grid intervals through the residual check. Two intervals
    can differ by exactly 3/n even when their floating difference is a
    few ulps larger. Serialize only the validated result as ordinary JSON.
    """
    from fractions import Fraction
    from .source_geometry import Frame

    class IntegerFrame(Frame):
        @property
        def dx(self):
            return Fraction(self.cols[-1]-self.cols[0], len(self.cols)-1)

        @property
        def dy(self):
            return Fraction(self.rows[-1]-self.rows[0], len(self.rows)-1)

    check(all(type(v) is int for axis in (cols,rows) for v in axis))
    frame=IntegerFrame(name,dimensions,cols,rows,north,feet,3)
    fit=frame.verify(references,(len(cols)-1,len(rows)-1),name)
    fit['origin']=[int(v) for v in fit['origin']]
    fit['pixelSize']=[float(v) for v in fit['pixelSize']]
    fit['residual']=float(fit['residual'])
    return fit
