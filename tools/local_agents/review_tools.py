"""Reviewed pure reducers for public/synthetic reports. No game or ledger authority."""
import argparse
import json
import sys


# Reviewed 30B draft J05, bdfb44ff21867fff
def preview_delta(data):
    pending = {}
    for item in data:
        cast = item['cast']
        phase = item['phase']
        cost = item['cost']
        if phase == 'preview':
            pending[cast] = cost
        elif phase == 'outcome':
            if cast in pending:
                preview_cost = pending.pop(cast)
                if preview_cost != cost:
                    return {'cast': cast, 'preview': preview_cost, 'outcome': cost}
    return None


# J08, 258d406dc81fed2b, with two unused temporaries removed after review.
def replay_diff(data):
    remaining = data['actual'][:]
    missing = []
    for event in data['expected']:
        try:
            remaining.remove(event)
        except ValueError:
            missing.append(event)
    return {'missing': missing, 'extra': remaining}


# Reviewer correction after J07. Stop at completion, not the end of the stream.
def evidence_pair(data):
    runs = {}
    for run, revision, kind, ref in data['rows']:
        if revision != data['revision']:
            continue
        refs = runs.setdefault(run, {})
        refs[kind] = ref
        if 'reader' in refs and 'replay' in refs:
            return [refs['reader'], refs['replay']]
    return None


if __name__ == "__main__":
    functions = {"preview": preview_delta, "replay": replay_diff, "evidence": evidence_pair}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=functions)
    args = parser.parse_args()
    print(json.dumps(functions[args.command](json.load(sys.stdin)), allow_nan=False))
