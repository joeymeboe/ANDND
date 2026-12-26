"""Prepare a project-only hooks.json for review. Never edit Codex trust or user settings."""
import argparse
import hashlib
import json
from pathlib import Path
import shlex

ROOT = Path(__file__).resolve().parents[2]
FILES = ('stop_hook/main.py', 'stop_hook/session.py', 'stop_hook/policy.py',
         'stop_hook/sources.py', 'automation_checks/tree.py', 'handoffs/__init__.py',
         'handoffs/queue.py', 'handoffs/store.py', 'handoffs/files.py')
EVENTS = ('UserPromptSubmit', 'SubagentStart', 'Stop', 'SubagentStop', 'Interrupt', 'SessionEnd')


def config(root):
    paths = [root / 'tools' / path for path in FILES]
    if any(path.resolve(strict=True) != path or not path.is_file() for path in paths):
        raise ValueError('Unexpected hook source path')
    # The trusted command pins all project code loaded by event processing.
    # Use absolute paths so a nested working directory cannot substitute a different script.
    lines = ''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p}\n' for p in paths)
    pin = hashlib.sha256(lines.encode()).hexdigest()
    files = shlex.join(list(map(str,paths)))
    command = (f'if [ "$(/usr/bin/sha256sum {files} | /usr/bin/sha256sum)" = "{pin}  -" ]; '
               f'then /usr/bin/python3 -I -B -S {shlex.quote(str(paths[0]))} event; '
               'else /usr/bin/printf \'%s\\n\' \'{"systemMessage":"ANDND stop hook source changed. Review before use."}\'; fi')
    entry = dict(type='command', command=command, timeout=3)
    return {'hooks': {event: [{'hooks': [entry]}] for event in EVENTS}}


def stage(root, existing=None):
    """Keep unrelated definitions. Reject overlapping project entries for manual reconciliation."""
    fragment = config(root)
    if existing is None:
        return fragment
    original = json.loads(existing)
    hooks = original.setdefault('hooks', {})
    for name, rows in fragment['hooks'].items():
        matches = hooks.setdefault(name, [])
        if rows == matches:
            continue
        if matches:
            raise ValueError('Existing event handlers require manual review')
        hooks[name] = rows
    return original


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    path = ROOT / '.codex' / 'hooks.json'
    if path.resolve() != path:
        raise SystemExit('Unsafe project configuration path')
    raw = path.read_bytes() if path.exists() else None
    data = stage(ROOT, raw)
    if args.check:
        if not raw or data != json.loads(raw):
            raise SystemExit('Project hook definitions are missing')
        print('Project definitions match. Trust and event delivery require separate verification.')
    else:
        print(json.dumps(data, indent=2))
