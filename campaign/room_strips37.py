"""Authoring-only check for a bounded strategic grid with an unfit whole.

Every translated rectangle uses the frozen native endpoint estimator and
independent written controls. A bounded fit never changes a measured line,
establishes a height, or makes an unmeasured part of the drawing usable.
"""
from bisect import bisect_left, bisect_right
from fractions import Fraction
from itertools import product
from .panel_axes31 import native_fit
from .panel_review31 import check


def _ranges(n):
    return [(i,j) for i in range(n-2) for j in range(i+3,n+1)]


def _projection(axis, interval, k):
    lo,hi=interval
    return axis[lo]+Fraction((k-lo)*(axis[hi]-axis[lo]),hi-lo)


def _witness(marks, interval, reference):
    """One independent mark beyond each edge, plus the complete bracketed
    control and intervening lines. Never extrapolate a playable square.
    """
    lo,hi=interval
    start,end,_=reference
    first=min(lo-1,bisect_right(marks,start)-1)
    last=max(hi+1,bisect_left(marks,end))
    errors=[abs(_projection(marks,interval,k)-v) for k,v in enumerate(marks)]
    outside=[k for k,error in enumerate(errors) if error>3]
    supported=0<=first<last<len(marks)
    local=max(errors[first:last+1]) if supported else None
    return dict(interval=[first,last] if supported else None,
                residual=float(local) if supported else None,
                passes=supported and local<=3,
                wholeResidual=float(max(errors)),outside=outside)


def _agreement(marks, previous, current):
    lo=max(previous[0],current[0])
    hi=min(previous[1],current[1])
    if hi<lo:
        return None
    # The difference of the two affine transforms is linear.
    return max(abs(_projection(marks,previous,k)-_projection(marks,current,k))
               for k in (lo,hi))


def survey(level, dimensions, cols, rows, north, feet, controls):
    """Compare all contiguous rectangles having >=3 measured intervals on
    each axis. A tie between largest surviving rectangles defers selection.
    Controls are (start pixel, end pixel, stated feet) in original axes.
    """
    check(type(level) is str and level and type(feet) is int and feet>10)
    check(north in ('left','right','up','down') and len(controls)==len(dimensions)==2)
    for axis,dim,ref in zip((cols,rows),dimensions,controls):
        check(type(dim) is int and dim>0 and 6<=len(axis)<=25)
        check(all(type(v) is int and 0<=v<=dim for v in axis))
        check(all(v-u>=8 for u,v in zip(axis,axis[1:])))
        check(len(ref)==3 and all(type(v) is int for v in ref))
        check(axis[0]<=ref[0]<ref[1]<=axis[-1] and ref[2]>0)
    references=[(end-start,length) for start,end,length in controls]
    trials=[]
    eligible=[]
    whole=[0,len(cols)-1,0,len(rows)-1]
    for x,y in product(_ranges(whole[1]),_ranges(whole[3])):
        cut=[*x,*y]
        trial=dict(cut=cut,passes=False)
        trials.append(trial)
        try:
            fit=native_fit(level,dimensions,cols[x[0]:x[1]+1],rows[y[0]:y[1]+1],
                           north,feet,references)
        except ValueError as error:
            if str(error)!='reference or interval error':
                raise
            continue
        check(cut!=whole)  # Reassess a newly viable whole rather than subdividing.
        witnesses=[_witness(axis,interval,ref) for axis,interval,ref in
                   zip((cols,rows),(x,y),controls)]
        trial.update(passes=True,frame=fit,witnesses=witnesses)
        if all(w['passes'] for w in witnesses):
            eligible.append(trial)

    spread=Fraction(0)
    for i,first in enumerate(eligible):
        for second in eligible[:i]:
            dx=_agreement(cols,first['cut'][:2],second['cut'][:2])
            dy=_agreement(rows,first['cut'][2:],second['cut'][2:])
            if dx is not None and dy is not None:
                spread=max(spread,dx,dy)
    def area(row):
        a,b,c,d=row['cut']
        return (b-a)*(d-c)
    best=max(map(area,eligible),default=0)
    winners=[t for t in eligible if area(t)==best]
    # Conflicting interpretations or a tie must not silently select a fit.
    selected=winners[0] if len(winners)==1 and spread<=3 else None
    summary=dict(trials=len(trials),passing=sum(t['passes'] for t in trials),
                 supported=len(eligible),maximal=len(winners),spread=float(spread),
                 assigned=area(selected) if selected else 0)
    return dict(trials=trials,selected=selected,summary=summary,whole=False,
                permissions=[],seams=[],elevation=None,surveyed=False)
