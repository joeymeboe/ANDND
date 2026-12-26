"""Map changed public sources to known, disposable local checks. No commands from notes."""
from dataclasses import dataclass
from fnmatch import fnmatchcase
import re
import os
from pathlib import Path
import sys


HERE = 'tools/automation_checks/'
PY = (sys.executable, '-I', '-B')
NODE = ('node',)
COMMON = ('tools/automation.py', HERE+'scope.py', HERE+'run.py', HERE+'selection.py', HERE+'guard.py')
METER = (HERE+'meter.py', 'tools/release/usage.py')
ASSETS = ('tools/character-assets/*', 'game/creator-gear.js', 'game/hero-assets.js')
LOADOUT = (*ASSETS, 'game/hero-*.js', 'game/room-hero.js', 'campaign/session-desktop40.cjs',
           'campaign/dm-house43.cjs', 'campaign/dm-house-rooms43.cjs', 'tests/class-board54.cjs')
YARD = ('tests/yard-encounter.cjs', 'campaign/session-powers43.cjs', 'campaign/session-senses43.cjs',
        'campaign/session-effects43.cjs', 'campaign/session-extended-buffs.cjs', 'campaign/session-aid43.cjs')


@dataclass(frozen=True)
class Check:
    name: str
    argv: tuple
    triggers: tuple
    extra: tuple = ()
    revisions: tuple = ()

    def inputs(self, files):
        patterns = (*COMMON, *self.triggers, *self.extra)
        return {k: v for k, v in files.items() if matches(k, patterns)}


def matches(name, patterns):
    return any(fnmatchcase(name, pattern) for pattern in patterns)


def fixture(name, test, triggers, extra=(), args=()):
    file = 'tests/' + test
    interpreter = PY if file.endswith('.py') else NODE
    return Check(name, (*interpreter, file, *args), (file, *triggers), extra)


# A trigger selects a check. Extra dependencies bound reuse even when they do
# not by themselves justify running the check. Include dynamically loaded modules.
RULES = (
    fixture('engine-progress', 'engine-progress.py', ('tools/engine_registry/progress.py',)),
    fixture('engine-index', 'engine-registry.py', ('tools/engines.py', 'tools/engine_registry/*'),
            (HERE+'scope.py', HERE+'tree.py')),
    fixture('runner', 'automation-runner.py', ('tools/automation.py', HERE+'run.py', HERE+'scope.py',
            HERE+'selection.py', HERE+'parity.py', 'tools/engine_registry/*.py'), (HERE+'*.py', HERE+'frames.cjs',
                                  'tests/engine-registry.py', 'tools/handoffs/files.py',
                                  'tools/repository/check.py', *METER)),
    fixture('guard', 'automation-guard.py', (HERE+'guard.py',)),
    fixture('meter', 'automation-meter.py', (*METER, HERE+'recent.py')),
    fixture('audit', 'automation-review.py', ('tools/automation.py', HERE+'recent.py',
            HERE+'effect.py', HERE+'membership.py', HERE+'tree.py', *METER)),
    fixture('triage', 'automation-triage.py', (HERE+'triage.py',)),
    fixture('staging', 'automation-stage.py', (HERE+'stage.py','tools/handoffs/files.py',
            'tools/repository/check.py'), ('tools/handoffs/*.py',)),
    fixture('history', 'automation-history.cjs', ('campaign/dm-house43.cjs',
            'campaign/offline/runtime/entry.cjs', 'campaign/offline/sync/desktop.cjs')),
    fixture('journey', 'automation-journey.cjs', (HERE+'journey-*.cjs', 'tests/house42-play.cjs',
            'tests/room-journey.cjs', 'tests/local-first-journey.cjs', 'tests/room-hero.cjs',
            'game/room-hero.js', 'game/house-offline.js', 'campaign/offline/worker.js', 'tests/house41-*.cjs')),
    fixture('frames', 'automation-frames.cjs', (HERE+'frames.cjs', 'tests/house42-catalog.cjs',
            'tests/house42-frame.cjs', 'tests/connected-floor-journeys.cjs')),
    fixture('registry', 'character-equipment-v2.cjs', ASSETS, ('game/hero-*.js',)),
    fixture('loadout', 'hero-loadout-v2.cjs', LOADOUT, ('game/*', 'campaign/*')),
    fixture('captures', 'automation-gear-proof.cjs', (HERE+'gear*.cjs', 'tests/automation-gear.cjs'),
            ('tools/character-assets/*', 'game/*', 'campaign/*')),
    fixture('impact', 'automation-gear-impact.cjs', (HERE+'gear*.cjs', *ASSETS),
            ('tools/character-assets/*','game/*','campaign/*')),
    fixture('gear', 'automation-gear.cjs', (HERE+'gear*.cjs', *LOADOUT),
            ('game/*', 'campaign/*', 'tools/character-assets/*'), ('--json',)),
    fixture('focus', 'overnight-focus-bridge.cjs', YARD, ('game/*', 'campaign/*')),
    fixture('buffs', 'overnight-buffs.cjs', YARD, ('game/*', 'campaign/*')),
)


def schedule(root, files, changed, specs):
    """Use declared dimensions. Never guess a missing child from the shape under test."""
    plans = {}
    for spec in specs:
        label, n, m, path = spec.split(':', 3)
        if (not re.fullmatch('[A-Za-z0-9_-]+', label) or not n.isdecimal() or not m.isdecimal()
                or path not in files or not path.startswith('design/') or not path.endswith('.md')
                or path in plans):
            raise ValueError('Expected a unique ID:N:M:design/...md plan')
        plans[path] = spec
    for path in sorted(changed):
        if path in plans or not path.startswith('design/') or not path.endswith('.md') or path not in files:
            continue
        text = (root / path).read_text()
        dims = re.search(r'\bN\s*=\s*([0-9]+)\s*,?\s*M\s*=\s*([0-9]+)\b', text)
        if dims and re.search(r'^\|\s*ID\s*(?:\|[^\n|]*)*\|\s*(Depends|Needs)\s*\|', text, re.M):
            label = re.sub('[^a-zA-Z0-9_-]', '-', Path(path).stem)
            plans[path] = ':'.join([label, *dims.groups(), path])
    if not plans:
        return
    for spec in plans.values():
        _, n, m, _ = spec.split(':', 3)
        # The independent validator allocates a child set per join. Never
        # allocate more children or levels than there are rows in this plan.
        rows = (root / spec.split(':', 3)[3]).read_bytes().count(b'\n') + 1
        if max(int(n), int(m)) > rows:
            raise ValueError('More declared branches or levels than lines in plan')
    return Check('schedule', (*PY, HERE+'tree.py', *sorted(plans.values())), tuple(plans), (HERE+'tree.py',))


def select(root, files, changed, specs=()):
    selected = [c for c in RULES if any(matches(k, c.triggers) for k in changed)]
    plan = schedule(root, files, changed, specs)
    if plan:
        selected.append(plan)
    uncovered = sorted(k for k in changed if not any(matches(k, c.triggers) for c in selected))
    return selected, uncovered


def handoffs(root, run, includes):
    """Recognize evidence only at an explicitly supplied handoff, never its script list."""
    locations = []
    for path in (run, *includes):
        if not path.is_dir():
            continue
        absolute = path.absolute()
        if not absolute.is_relative_to(root/'private') or absolute == root/'private':
            continue
        if '..' in absolute.parts or any(p.is_symlink() for p in (absolute, *absolute.parents)):
            raise ValueError('Invalid handoff folder')
        if absolute not in locations:
            locations.append(absolute)
    stages = {}
    for path in locations:
        relative = path.relative_to(root).as_posix()
        if (path/'integration.patch').exists() or ((path/'hashes.json').is_file() and (path/'staged').is_dir()):
            from automation_checks import stage
            fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY)
            try:
                with stage.unit(fd, relative) as unit:
                    manifest = stage.manifest(unit)
            finally:
                os.close(fd)
            args = [*PY, HERE+'stage.py', 'check', relative]
            for key, names in [('--file', [k for k,v in manifest['files'].items() if v['before'] is not None]),
                               ('--new', [k for k,v in manifest['files'].items() if v['before'] is None]),
                               ('--freeze', list(manifest.get('frozen',{})))]:
                if names:
                    args.extend([key,*names])
            stages[relative] = args
        frames = [path/name for name in ('frames-before.json', 'frames-after.json')]
        if any(p.exists() for p in frames):
            if not all(p.is_file() and not p.is_symlink() for p in frames):
                raise ValueError('Incomplete or linked frame pair in '+relative)
            yield Check('frames/'+relative, (*NODE, HERE+'frames.cjs', *(str(p.relative_to(root)) for p in frames)), ())
    for unit, args in stages.items():
        for other in stages:
            if other != unit:
                args.extend(['--against',other])
        yield Check('stage/'+unit, tuple(args), ())
