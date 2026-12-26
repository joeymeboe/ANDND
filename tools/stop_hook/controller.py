"""Read-only return check for an already authorized V2 controller. Never dispatch a worker."""
import argparse
import json
import sys
from pathlib import Path

from .policy import controller_return, Decision


def inspect(home, approved, supervisor):
    a = supervisor.a
    batch = a.read(home/'batch.json')
    if batch['batch'] != home.name or batch['trial'] or approved != supervisor.digest(batch):
        return Decision('approval')
    a.validate(batch)
    _, pin = supervisor.sources(batch['jobs'])
    a.guard(batch, approved, home, pin)
    status = a.read(home/'status.json')
    if (status['batch'] != home.name or status['state'] != 'exhausted' or status['deferred']
            or (home/'DRAIN').exists() or (home/'PAUSE').exists()):
        return Decision('controller-held')
    ids, finished = [], {}
    for job in batch['jobs']:
        key = job['id']
        ids.append(key)
        output = home / 'results' / (key + '.json')
        if output.is_file():
            row = a.read(output, 8_000_000)
            supervisor.verify_result(row, approved, job)
            finished[key] = row['revision']
        elif (home/'intent'/(key+'.json')).exists():
            return Decision('unsettled')
    if set(status['finished']) != set(finished):
        return Decision('receipt-mismatch')
    a.guard(batch, approved, home, pin)
    return controller_return(ids, finished, authorized=True, state=status['state'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('batch')
    parser.add_argument('--approve', required=True)
    opts = parser.parse_args()
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from tools.local_agents import supervisor
    try:
        decision = inspect(supervisor.batch_path(opts.batch), opts.approve, supervisor)
    except (ValueError, KeyError, RuntimeError, OSError, TypeError):
        decision = Decision('controller-held')
    print(json.dumps({'decision': decision.code,
                      'reconcile': decision.step.key if decision.step else None}))


if __name__ == '__main__':
    main()
