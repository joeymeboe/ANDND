"""Reduce counter-only BG75 traces from isolated Android checks. No access to saves."""
from collections import namedtuple
from hashlib import sha256
from pathlib import Path
import argparse
import json

Point = namedtuple('Point', 'name ms count visible scheduled lit')
LIMIT, FRAME = 12288, 128


def require(condition, why):
    if not condition:
        raise ValueError(why)


def parse(data):
    points = []
    for row in data.decode('ascii').splitlines():
        if row.startswith('--------- beginning of '):
            continue
        name, *rest = row.split()
        p = Point(name, *map(int, rest))
        require(not points or points[-1].ms <= p.ms, 'mixed boots or event ordering')
        require(set(p[3:]) <= {0, 1}, 'invalid flags')
        points.append(p)
    return points


def check(part, mode):
    def one(name):
        found = [i for i, p in enumerate(part) if p.name == name]
        require(len(found) == 1, 'expected exactly one ' + name)
        return found[0]

    worker = [p for p in part if p.name in ('CHECKING', 'PREPARED')]
    require([p.count for p in worker] == list(range(FRAME, LIMIT+1, FRAME)), 'skipped or repeated work')
    prep, returned = one('PREPARED'), one('RETURN')
    require(one('PREPARING') < one('SOURCE') < part.index(worker[0]) and worker[-1] == part[prep],
            'invalid staging or final counter')
    require(returned > prep and part[returned].visible and part[returned].count == LIMIT, 'invalid return')
    info = dict(verified=LIMIT, attachToPreparedMs=part[prep].ms-part[1].ms)
    require(part[1].name == 'ATTACH' and part[1].visible, 'missing attachment')
    if mode == 'control':
        require(all(p.visible for p in part), 'hidden control')
        require(returned < one('REATTACH') < one('WARM') and part[-1].name == 'WARM'
                and part[-1].count == LIMIT and one('ATTACH') == 1, 'missing warm reuse')
        info['warmAttachToReturnMs'] = part[-1].ms-part[one('REATTACH')].ms
    else:
        stop = max(i for i, p in enumerate(part) if p.name == 'STOP')
        resume = next(i for i, p in enumerate(part) if i and p.name == 'START_'+mode)
        before = [p for p in part[:stop] if p.name == 'CHECKING']
        hidden = part[stop+1:resume]
        require(before and stop < prep < resume and not part[stop].visible, 'missing hidden finish')
        require(len(hidden) >= 2 and all(p in worker and not p.visible and p.scheduled
                and p.lit == int(mode == 'away') for p in hidden), 'unproven hidden work')
        require(part[stop].ms < hidden[0].ms and hidden[-1].ms < part[resume].ms,
                'ambiguous visibility transition')
        require(resume+2 == returned == len(part)-1 and part[resume+1].name == 'ATTACH',
                'unexpected reattachment')
        info.update(beforeLastStop=before[-1].count, hiddenAdvances=len(hidden),
                    hiddenMinimumAfterDiscountingOneFrame=LIMIT-hidden[0].count,
                    lastStopToPreparedMs=part[prep].ms-part[stop].ms,
                    returnAttachToResultMs=part[returned].ms-part[resume+1].ms)
    return info


def measure(folder):
    file = (folder/'stages.txt').read_bytes()
    points = parse(file)
    starts = [i for i, p in enumerate(points) if p.name.startswith('START_')]
    require([points[i].name for i in starts] ==
            ['START_control','START_away','START_away','START_lock','START_lock'] and starts[0] == 0,
            'unexpected repeated or omitted journey')
    require(all(p.name.startswith('START_') or p.name in ('SOURCE', 'ATTACH', 'STOP', 'PREPARING',
            'CHECKING','PREPARED','RETURN','REATTACH','WARM') for p in points), 'unrecognized event')
    require([p.count for p in points if p.name == 'SOURCE'] == [1,2,3], 'repeat or process boundary')
    return dict(build=json.loads((folder/'build.json').read_text()), countersSha256=sha256(file).hexdigest(),
                control=check(points[:starts[1]],'control'), away=check(points[starts[1]:starts[3]],'away'),
                lock=check(points[starts[3]:],'lock'))


def restart(folder, first):
    """Compare the checkpoint with its next confirmed job after a recorded process boundary."""
    file = (folder/'stages.txt').read_bytes()
    points = parse(file)
    markers = [p for p in points if p.name != 'CHECKING']
    require([p.name for p in markers] == ['START_checkpoint','ATTACH','PREPARING','SOURCE',
            'STALE_CANCEL','START_recover','ATTACH','RESTORED','PREPARED','FENCED','RETURN'],
            'expected one open, joined subscribers and one protected result')
    _, _, _, source, cancel, split, _, restored, ready, fenced, returned = markers
    old = [p.count for p in points if p.name == 'CHECKING' and p.ms < split.ms]
    new = [p.count for p in points if p.name == 'CHECKING' and p.ms >= split.ms]
    require(source.count == 1 and old and new and cancel.ms < split.ms, 'no partial stop')
    require(old == list(range(FRAME,old[-1]+1,FRAME)) and old[-1] <= restored.count <= old[-1]+FRAME,
            'unproven checkpoint')
    require(0 < restored.count < LIMIT and restored.count % FRAME == 0 and
            new == list(range(restored.count+FRAME,LIMIT,FRAME)), 'repeated or skipped suffix')
    require(ready.count == fenced.count == returned.count == LIMIT, 'missing final result')
    build = json.loads((folder/'build.json').read_text())
    initial = json.loads(first.read_text())['build']
    for path in ['tests/background75/src/TraceApp.java','android/background75/assets/receipt-slice.js']:
        require(initial['files'][path] == build['files'][path], 'fixture or verifier changed')
    require(initial['libraries'] == build['libraries'], 'library mismatch')
    return dict(build=build,countersSha256=sha256(file).hexdigest(),previousPrinted=old[-1],
                resumed=restored.count,nextVerified=new[0],finalVerified=returned.count,
                reopens=0,attachToCheckpointMs=restored.ms-markers[6].ms,stream=stream_manifest())


def stream_manifest():
    """Independently derive the expected fixture bytes and pinned final head, never play data."""
    def digest(s):
        return sha256(s.encode('ascii')).hexdigest()
    size, h = 0, sha256()
    prior = start = digest('begin')
    for n in range(1,LIMIT+1):
        head = digest(f'head.{n}')
        row = dict(actor='seat.one', after=head, before=prior, command=f'order.n{n}',
                   outcome='committed', payload=digest('disposable'), revision=n,
                   transaction=f'change.n{n}', writer='session')
        line = (json.dumps(row, sort_keys=True, separators=(',',':'))+'\n').encode('ascii')
        size += len(line)
        h.update(line)
        prior = head
    return dict(rows=LIMIT, bytes=size, expectedSha256=h.hexdigest(), first=start, last=prior)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('--restart',type=Path,metavar='FIRST_MEASUREMENTS')
    args=parser.parse_args()
    result=restart(args.folder,args.restart) if args.restart else measure(args.folder)
    print(json.dumps(result,indent=2))
