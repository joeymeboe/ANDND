#!/usr/bin/env python3
"""Compare an offline effect receipt to an independently specified case and candidate."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
CASE = {'id', 'cls', 'seat', 'level', 'context', 'method'}
PINS = {'desktop', 'fixture', 'test', 'matchedInputs'}


def candidate(number):
    """Read only reviewed artifact identities and input hashes. Never launch the release tool."""
    if type(number) is not int or number <= 0:
        raise ValueError('Expected a positive version code')
    folder = ROOT / 'private' / f'release{number}'
    manifest = json.loads((folder / 'desktop/candidate.json').read_bytes())
    receipt = json.loads((folder / 'review/signed.json').read_bytes())
    delta = json.loads((folder / 'delta.json').read_bytes())
    artifacts, inputs = manifest['artifacts'], manifest['inputs']
    if receipt['approved'] is not True or not inputs:
        raise ValueError('Missing reviewed input set')
    for key, actual in [('desktop','desktop'), ('worker','house-worker.js'), ('html','ANDND-Play.html')]:
        pin = artifacts[actual]
        if not re.fullmatch('[0-9a-f]{64}', pin) or pin != receipt[key] or pin != delta['artifacts'][actual]:
            raise ValueError('Candidate identity mismatch')
    if any(not re.fullmatch('[0-9a-f]{64}', h) or delta['sources'].get(k) != h for k, h in inputs.items()):
        raise ValueError('Candidate inputs differ from reviewed sources')
    return artifacts['desktop'], inputs


def compare(receipt, expected, pins):
    """Match only the case requested. A match is evidence for review, never automatic approval."""
    if not CASE <= expected.keys() or PINS & expected.keys():
        raise ValueError('Specify the case and expectations independently of source hashes')
    if (expected['seat'] not in ('hero', 'ally') or type(expected['level']) is not int
            or not 1 <= expected['level'] <= 20
            or any(not isinstance(expected[k], str) or not expected[k].strip() for k in CASE - {'level'})):
        raise ValueError('Invalid expected actor or case')
    if expected.get('coldRestored') is not True or expected.get('staleRefused') is not True:
        raise ValueError('Require cold restoration and stale input refusal')
    effects = expected.keys() - CASE - {'coldRestored', 'staleRefused'}
    if not effects or any(type(expected[k]) not in (str, bool, int) for k in effects):
        raise ValueError('Require an observable case-specific effect')
    if pins.keys() != PINS or type(pins['matchedInputs']) is not int or pins['matchedInputs'] < 1 or any(
            not re.fullmatch('[0-9a-f]{64}', pins[k]) for k in PINS - {'matchedInputs'}):
        raise ValueError('Missing source identity')
    differences = sorted(k for k,v in {**expected, **pins}.items()
                         if type(receipt.get(k)) is not type(v) or receipt.get(k) != v)
    return {'state':'needs-evidence' if differences else 'matches-recorded-case', 'different':differences}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('receipt',type=Path)
    ap.add_argument('expectations',type=Path)
    ap.add_argument('--test',type=Path,required=True)
    ap.add_argument('--fixture',type=Path,required=True)
    ap.add_argument('--release',type=int,nargs='+',required=True)
    args = ap.parse_args()
    try:
        case = json.loads(args.receipt.read_bytes())
        expected = json.loads(args.expectations.read_bytes())
        hashes = {key:sha256(getattr(args,key).read_bytes()).hexdigest() for key in ('test','fixture')}
        results = {}
        for number in args.release:
            digest, inputs = candidate(number)
            result = compare(case, expected, dict(hashes, desktop=digest, matchedInputs=len(inputs)))
            results[number] = result
        print(json.dumps(results,indent=2))
        return int(any(r['different'] for r in results.values()))
    except (ValueError, KeyError, OSError, TypeError, AttributeError) as exc:
        ap.error(str(exc))


if __name__ == '__main__':
    raise SystemExit(main())
