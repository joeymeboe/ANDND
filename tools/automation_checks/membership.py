#!/usr/bin/env python3
"""Compare historical reviewed desktop inputs by membership and content. No builds."""
import argparse
import json
from effect import candidate


def diff(before, after):
    common = before.keys() & after.keys()
    return dict(added=sorted(after.keys() - before.keys()), removed=sorted(before.keys() - after.keys()),
                modified=sorted(name for name in common if before[name] != after[name]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('versions', nargs='+', type=int)
    data = parser.parse_args()
    if len(data.versions)<2:
        parser.error('Provide at least two reviewed version codes in comparison order')
    try:
        prior = None
        results = []
        for version in data.versions:
            digest, inputs = candidate(version)
            if prior:
                previous, old_digest, old = prior
                results.append(dict(previous=previous, version=version, sameDigest=digest==old_digest,
                                    before=len(old), after=len(inputs), **diff(old,inputs)))
            prior = version,digest,inputs
        print(json.dumps(results, indent=2))
    except (ValueError, KeyError, OSError, TypeError, AttributeError) as exc:
        parser.error(str(exc))
