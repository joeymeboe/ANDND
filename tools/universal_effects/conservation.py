"""Check retained field witnesses using ONLY the reviewed public schema index.

No save parsing, player input, field execution or data conversion. The caller
supplies opaque fingerprints independently collected before and after a copy.
This check has no power to declare either copy a valid game or issue a witness.
"""
from hashlib import sha256
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT/'evidence/production/universal-effects/r1'
MATRIX = BASE/'solo/preparation/preservation.json'
PIN = '6e14791d8c41ec53d04f1151186de8a3d2bef075d94c8821c33a3125f90d46c3'
GROUPS = ('omit', 'change', 'present-and-absent', 'mismatch')


def fingerprint(path):
    if path.resolve(strict=True)!=path or path.stat().st_nlink!=1:
        raise ValueError('Use isolated evidence')
    return sha256(path.read_bytes()).hexdigest()


def valid(pin):
    return type(pin) is str and len(pin)==64 and set(pin)<=set('0123456789abcdef')


def compare(spec, before, after):
    """Labels are atomic, never lookup paths. Presence and absence differ."""
    if type(before) is not dict or type(after) is not dict:
        return 'record'
    required = {(k,field) for k in GROUPS for field in spec['probes'][k]}
    def inspect(data):
        return (set(data)==required and
                all((tag=='present-and-absent' and pin is None) or valid(pin)
                    for (tag,field),pin in data.items()))
    if not inspect(before) or not inspect(after):
        return 'missing-or-unknown'
    return 'different' if before!=after else 'equal'


def probe():
    if not (sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode
            and len(sys.argv)==1):
        raise ValueError('Isolated usage only')
    if any((ROOT/'private/universal-effects-night'/n).exists() for n in ('RESERVE','PAUSE')):
        raise ValueError('Paused')
    decision=json.loads((BASE/'7.1/fields-review.json').read_bytes())
    if not (decision['accepted'] is True and decision['reviewer']=='chat4' and
            decision['source']==fingerprint(Path(__file__)) and decision['matrix']==PIN==fingerprint(MATRIX)):
        raise ValueError('Source decision missing or stale')
    matrix=json.loads(MATRIX.read_bytes())
    counts={k:0 for k in GROUPS}
    holds=set(matrix['unbound'])
    touched={}
    for name,spec in matrix['formats'].items():
        holds.update(spec['relatedHolds'])
        if set(spec['probes'])!=set(GROUPS):
            raise ValueError(name)
        full={(k,field):sha256(json.dumps([name,k,field]).encode()).hexdigest()
              for k,fields in spec['probes'].items() for field in fields}
        if compare(spec,full,dict(full))!='equal' or compare(spec,full,{**full,('new','field'):'f'*64})=='equal':
            raise ValueError('Baseline '+name)
        checks=0
        for key in full:
            tag,field=key
            altered=dict(full)
            if tag=='omit':
                del altered[key]
            elif tag=='present-and-absent':
                altered[key]=None
                if compare(spec,altered,dict(altered))!='equal' or compare(spec,altered,full)!='different':
                    raise ValueError('Presence '+name)
            else:
                altered[key]='b'*64
            if compare(spec,full,altered)=='equal':
                raise ValueError('Undetected loss '+name)
            counts[tag]+=1
            checks+=1
        touched[name]=checks
    if counts!=matrix['probeCounts'] or len(holds)!=30 or len(touched)!=89:
        raise ValueError('Unaccounted obligations')
    return dict(source=decision['source'],matrix=PIN,formats=touched,mutations=counts,
                holds=sorted(holds),gameplay=False,applied=False)


if __name__=='__main__':
    print(json.dumps(probe(),sort_keys=True))
