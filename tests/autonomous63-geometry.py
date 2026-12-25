"""Offline projective grid, conservative passage and island checks."""
from campaign.mapmaking.autonomous63.geometry import analyze, components, cv2, np

grid = np.full((96, 96), 245, np.uint8)
grid[32:64, 32:64] = 0
quad = np.float32([[50, 10], [140, 16], [170, 145], [10, 125]])
forward = cv2.getPerspectiveTransform(np.float32([[0,0],[96,0],[96,96],[0,96]]), quad)
photo = cv2.warpPerspective(grid, forward, (180,160))
result = analyze(photo, quad, 3, 3)
assert len(result['floor']) == 8 and [1,1] not in result['floor']
assert np.allclose(result['pixelFromRectified'], forward * result["pixelFromRectified"][2][2])
try:
    analyze(photo, quad[[0,2,1,3]], 3, 3)
    raise AssertionError('accepted crossed quadrilateral')
except ValueError:
    pass
assert analyze(grid, [[-32,0],[64,0],[64,32],[-32,32]],1,3)['excluded'] == [[0,0]]

for vertical in (True, False):
    for label, spans in [('door', [(0,7),(25,32)]), ('wall', [(0,32)]),
                         ('unknown', [(10,22)]), ('open', [])]:
        a = np.full((32,64), 240, np.uint8)
        for lo, hi in spans:
            a[lo:hi,28:36] = 0
        a = a if vertical else a.T
        h, w = a.shape
        out = analyze(a, [[0,0],[w,0],[w,h],[0,h]], h//32, w//32)
        assert out['edges'][0][-1] == label
        assert len(out['components']) == (1 if label == 'open' else 2)
        assert len(out['withDoors']) == (1 if label in ('open','door') else 2)
assert components([[0,0],[1,1],[1,2]], [[0,0,1,1,'open'],[1,1,1,2,'open']]) == [[[1,1],[1,2]],[[0,0]]]
print('Perspective, clipping, 8 crossing cases and diagonal isolation passed')
