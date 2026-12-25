"""Read a fresh native source packet or an independent atlas trace."""
import json
import sys
from pathlib import Path

from ..atlas63 import intake
from ..source63 import native


def load(mode, paths):
    if mode == 'trace':
        from .geometry import observe
        result = intake.read(paths, supplement=observe)
        result['modelCalls'] = 0
        for sheet in result['sheets']:
            cal = sheet['calibration']
            if cal.get('rotation') is None:
                result['holds'].append(sheet['id']+' heading unproven')
            grid = cal.get('grid')
            surface = sheet.get('surface')
            if not surface or not grid:
                continue
            sheet['transform'] = dict(origin=[grid['x'], grid['y']],
                                      pitch=[grid['dx'], grid['dy']], units='pixel',
                                      inverse='subtract origin, divide by pitch')
            uncertain = set(map(tuple, surface['uncertain']))
            sheet['decisions'] = [
                dict(id=f"{sheet['id']}/{r}/{c}", source=[r, c],
                     evidence='surface.evidence',
                     status='unresolved' if (r, c) in uncertain else
                     'supported' if v == '.' else 'rejected')
                for r, row in enumerate(surface['rows']) for c, v in enumerate(row)]
            links = sheet['edgeDecisions'] = []
            barriers = {frozenset(map(tuple, e)) for e in surface['walls']}
            doors = {frozenset((tuple(d['a']), tuple(d['b']))): d
                     for d in sheet['passages']['doors']}
            rows = surface['rows']
            for r, row in enumerate(rows):
                for c, first in enumerate(row):
                    for y, x in ((r+1, c), (r, c+1)):
                        if y >= len(rows) or x >= len(row):
                            continue
                        edge = frozenset(((r, c), (y, x)))
                        door = doors.get(edge)
                        unknown = bool(edge & uncertain)
                        open_pair = first == rows[y][x] == '.'
                        allowed = door['open'] if door else edge not in barriers
                        status = ('unresolved' if unknown else 'supported'
                                  if open_pair and allowed else 'rejected')
                        links.append(dict(id=f"{sheet['id']}/{r}/{c}/{y}/{x}",
                                          status=status, evidence='passages.doors' if door
                                          else 'surface.evidence.crossings'))
    elif mode == 'native':
        result = native.read(paths)
    else:
        raise ValueError('unsupported extraction request')
    if result['modelCalls'] or {'onnxruntime', 'pytesseract', 'torch'} & sys.modules.keys():
        raise RuntimeError('native extraction invariant')
    return result


if __name__ == '__main__':
    json.dump(load(sys.argv[1], [Path(p) for p in sys.argv[2:]]), sys.stdout,
              separators=(',', ':'), allow_nan=False)
