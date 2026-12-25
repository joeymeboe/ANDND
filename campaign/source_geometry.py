"""Audit one source-map panel against an independent printed distance.

A frame records grid boundaries (one more mark than intervals), in the
original pixel space, with no rotation baked into the coordinates. Orientation
and crop remain explicit. Calibration does not establish floor connectivity.
"""
from dataclasses import dataclass
from math import isfinite
from .source_review import require


def numeric(x):
    return type(x) in (float, int) and isfinite(x)


@dataclass(frozen=True)
class Frame:
    level: str
    dimensions: tuple
    cols: tuple
    rows: tuple
    north: str
    feet: int
    tolerance: float

    def pixel(self, q, r):
        return (self.cols[0] + q * self.dx, self.rows[0] + r * self.dy)

    def grid(self, x, y):
        return ((x - self.cols[0]) / self.dx, (y - self.rows[0]) / self.dy)

    @property
    def dx(self):
        return (self.cols[-1]-self.cols[0])/(len(self.cols)-1)

    @property
    def dy(self):
        return (self.rows[-1]-self.rows[0])/(len(self.rows)-1)

    def verify(self, reference, expected, level):
        """Each reference line gives observed pixel span and stated feet."""
        require(self.level == level and level, 'floor disagreement')
        require(self.north in ('left','right','up','down'), 'orientation not verified')
        require(numeric(self.feet) and self.feet > 0, 'unscaled diagram')
        require(numeric(self.tolerance) and 0 < self.tolerance <= 4, 'invalid source tolerance')
        require(len(self.dimensions) == 2 and all(type(v) is int and v > 0 for v in self.dimensions),
                'unknown source size')
        require(len(reference) == 2, 'missing independent reference')
        for marks, bound in zip((self.cols, self.rows), self.dimensions):
            require(len(marks) >= 3 and all(numeric(x) and 0 <= x <= bound for x in marks)
                    and all(y-x >= 8 for x, y in zip(marks, marks[1:])), 'invalid interval')
        nx, ny = len(self.cols)-1, len(self.rows)-1
        require((nx,ny) == expected, 'changed extent')
        residuals = [abs(self.dx-self.dy)*max(nx,ny)]
        for (measured, feet), step in zip(reference, (self.dx, self.dy)):
            require(numeric(measured) and numeric(feet) and measured>0 and feet>0, 'missing reference')
            residuals.append(abs(measured-feet/self.feet*step))
        for q in range(nx+1):
            for r in range(ny+1):
                x,y = self.pixel(q,r)
                col,row = self.grid(x,y)
                residuals.extend([abs(self.cols[q]-x),abs(self.rows[r]-y),
                                  abs(col-q)*self.dx, abs(row-r)*self.dy])
        require(max(residuals) <= self.tolerance,'reference or interval error')
        return dict(level=level, origin=self.pixel(0,0), extent=[nx,ny],
                    residual=round(max(residuals),6), feet=self.feet, tolerance=self.tolerance,
                    pixelSize=[self.dx,self.dy], north=self.north)

    def crop(self, q0, r0, q1, r1):
        require(0 <= q0 < q1 < len(self.cols) and 0 <= r0 < r1 < len(self.rows), 'bad crop')
        def axis(m, first, last):
            return [last-first, m[last]-m[first], (last-first)*self.feet]
        return {'x':axis(self.cols,q0,q1), 'y':axis(self.rows,r0,r1), 'tolerance':self.tolerance}
