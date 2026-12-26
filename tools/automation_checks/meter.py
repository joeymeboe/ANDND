#!/usr/bin/env python3
"""Per-contributor development counters. No release commands or conversation records."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from uuid import UUID

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from automation import slug
from release.usage import boundary, validate

COUNTS = ('calls', 'fresh', 'cached', 'out')


def unavailable():
    return {'status': 'unavailable', 'provisional': True}


def measurement(row, *, historical=False):
    """Keep only verified counters. Older run summaries may omit gap and provisional flags."""
    if not isinstance(row, dict):
        return unavailable()
    if type(row.get('gaps')) is int and row['gaps'] > 0:
        return dict(unavailable(), gaps=row['gaps'])
    if row.get('status', 'available') != 'available' or 'error' in row:
        return unavailable()
    if not historical and ('gaps' not in row or row.get('provisional') is not True):
        return unavailable()
    fields = {key: row[key] for key in (*COUNTS, 'gaps', 'provisional') if key in row}
    if any(type(v) is not int or v < 0 for k, v in fields.items() if k != 'provisional'):
        return unavailable()
    if type(fields.get('provisional', True)) is not bool:
        return unavailable()
    if not all(k in fields for k in COUNTS):
        # Older rosters sometimes listed calls alone. Retain that historical context
        # without treating an incomplete row as a measured interval.
        return {**fields, **unavailable()} if historical else unavailable()
    if not fields['calls'] or not any(fields[k] for k in ('fresh', 'cached', 'out')):
        return unavailable()
    return fields


def create(path, data):
    with path.open('x') as out:
        json.dump(data, out, sort_keys=True, indent=2)
        out.write('\n')


def counter_folder(root):
    folder=root/'counters'
    if root.parent.is_symlink() or root.is_symlink() or not root.is_dir() or folder.is_symlink():
        raise ValueError('Use a dedicated existing project run folder')
    if folder.exists() and not folder.is_dir():
        raise ValueError('Invalid counter directory')
    return folder


def start_record(path):
    record = json.loads(path.read_bytes())
    mark = record['mark']
    if ('error' in record or 'error' in mark or not re.fullmatch('[a-f0-9]{64}', record['identity']) or
            not re.fullmatch('[a-f0-9]{64}', mark['anchor']) or
            type(mark['offset']) is not int or mark['offset'] < 0 or
            not isinstance(mark['tokens'], list) or len(mark['tokens']) != 4):
        raise ValueError('Invalid counter start')
    validate(mark['tokens'])
    return record


def summary(root):
    """Read the local run's counter pairs without creating files or reopening sessions."""
    folder = counter_folder(root)
    owners = {p.name[:-len(suffix)] for suffix in ('.start.json', '.finish.json')
              for p in folder.glob('*' + suffix)}
    readings = {}
    for owner in sorted(owners):
        try:
            slug(owner)
        except argparse.ArgumentTypeError as exc:
            raise ValueError('Invalid contributor name') from exc
        start = folder/(owner+'.start.json')
        finish = folder/(owner+'.finish.json')
        if start.is_symlink() or finish.is_symlink():
            raise ValueError('Linked counter file')
        readings[owner] = unavailable()
        if start.is_file() and finish.is_file():
            try:
                start_record(start)
                readings[owner] = measurement(json.loads(finish.read_bytes()))
            except (ValueError, KeyError, TypeError, OSError):
                # A missing or partially written boundary cannot establish usage.
                continue
    return readings


def run(root, mode, name):
    if mode=='collect':
        readings=summary(root)
        if not readings:
            raise ValueError('No counter records')
        create(root/'implementation-usage.json',readings)
        return readings
    if not name or mode not in ('start', 'finish'):
        raise ValueError('Provide the current contributor name')
    name=slug(name)
    folder=counter_folder(root)
    thread=str(UUID(os.environ.get('CODEX_THREAD_ID','')))
    identity=sha256(thread.encode()).hexdigest()
    start=folder/(name+'.start.json')
    if mode=='start':
        mark=boundary(thread)
        if 'error' in mark:
            raise ValueError('No complete counter available')
        folder.mkdir(exist_ok=True, mode=0o700)
        create(start,dict(identity=identity,mark=mark))
        return dict(started=True)
    if start.is_symlink():
        raise ValueError('Linked counter file')
    prior=start_record(start)
    if prior['identity']!=identity:
        raise ValueError('Different contributor thread')
    sample=boundary(thread,prior['mark'])
    if 'error' in sample:
        return unavailable()
    data=dict(calls=sample['calls'],fresh=sample['uncached_input'],cached=sample['cached_input'],
              out=sample['output'],gaps=0,provisional=True)
    data=measurement(data)
    if data.get('status')!='unavailable':
        create(folder/(name+'.finish.json'),data)
    return data


if __name__=='__main__':
    os.umask(0o077)
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('mode',choices=['start','finish','collect'])
    ap.add_argument('run',type=slug)
    ap.add_argument('--agent',type=slug)
    args=ap.parse_args()
    try:
        data=run(Path('private')/args.run,args.mode,args.agent)
        print(json.dumps(data))
        if data.get('status')=='unavailable':
            sys.exit(1)
    except (ValueError,KeyError,AttributeError,OSError,TypeError):
        ap.error('Check the run folder, original thread, available counters and existing records')
