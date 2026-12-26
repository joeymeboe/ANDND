"""Additional trusted local examples selected by the central engine registry.

Only this module declares commands. A catalog entry may suggest an existing
engine ID, never supply an executable, argument, environment variable or path.
"""
from collections import defaultdict
from dataclasses import replace
import json
import os
from pathlib import Path
import re
import shutil
import sys

from automation_checks import selection
from automation_checks.scope import digest, encode
from engine_registry import registry

# The normal triggers continue to run even for overlapping fixtures. Each
# example also has an independent output contract, so an empty exit 0 fails.
GAME = ('campaign/*','game/*')
BROWSER = {'save-writer','pack-install','sound-switch'}
REGISTERED = {'contracts','save-snapshot','pack-install','action-grants','inventory-offers',
              'play-door','play-soul'}
EXAMPLES = {}
MARKERS = {}


def example(name, file, marker=b'PASS', inputs=GAME, args=(), triggers=()):
    if name in EXAMPLES:
        raise ValueError('Duplicate automation example')
    EXAMPLES[name] = selection.fixture(name, file, triggers,
                                      (*inputs, 'tools/automation_checks/parity.py'), args)
    MARKERS[name] = marker


example('parity-policy','automation-parity.py',inputs=('tools/automation_checks/*.py',
        'tools/engine_registry/*','tests/automation-runner.py'))
example('expectations','play-v2/expectations.cjs',inputs=('campaign/playtesting70/scenarios.cjs',))
example('contracts','play-v2/contracts.py',inputs=(*GAME,'tests/fixtures/gameplay67/*',
        'tests/playtesting70*.cjs','tests/engine-batch/quests.cjs','tests/play-v2/contract*',
        'tests/join63r-input.json','tests/join63r.cjs'),
        triggers=('tests/playtesting70.cjs','tests/engine-batch/quests.cjs','tests/join63r*','campaign/import63r/*'))
example('draft-inventory','build63.cjs',b'HELD unregistered journeys')
example('draft-repair','repair63.cjs',b'HELD goal search and replay')
example('draft-stage','ship63.cjs',b'HELD registration and installation')
example('draft-interpret','interpretation68.cjs',b'HELD draft playtest',(*GAME,'tests/interpretation68/*'))
for id_ in ('door','soul'):
    example('play-'+id_, 'play-v2/run.cjs', b'PLAY-V2 ', (*GAME,'tests/play-v2/*',
            'tests/room-journey.cjs','tools/architecture_audit/journey/*','tests/fixture53*',
            'tests/current-grid54.cjs','tests/house42-*.cjs','art/*'), (id_,),
            ('tests/play-v2/'+id_+'*.cjs','tests/play-v2/session.cjs'))
for family in ('gates','actors','packs','memory','cues','dice'):
    example('family-'+family, 'play-v2/families.cjs', b'PASS family '+family.encode(),
            (*GAME,'evidence/production/spells/1.6/*','ROADMAP.md'), (family,))
example('floor','floor-coverage.cjs',b'floor coverage controls passed',
        ('campaign/mapmaking/*','campaign/room-build/*'))
example('brief','autonomous63-brief.cjs',b'Cited inventory',('campaign/mapmaking/*',))
example('source-match','map_source63_match.py',b'matching 3.1',('campaign/mapmaking/source63/*',))
example('fit','map63-interiors.cjs',b'"digest"',(*GAME,'tests/map63-interiors-play.cjs'))
example('world-mesh','world74-art.cjs',b'emitters:')
example('sight','board-creature-sight.cjs',inputs=(*GAME,'tests/classes-board-fixture.cjs'))
example('mesh','room-mesh.cjs',b'Room mesh:',('game/room-mesh.js',))
example('compiler','compiler64.cjs',b'compiler64 alternate',('campaign/compiler64/*','campaign/consequences/*'))
example('authoring','interpretation68-numbering.cjs',b'68.1.2 safety',('campaign/interpretation68/*',))
example('events','consequence-core.cjs',b'Consequence core passed',('campaign/consequences/*',))
example('ask','ask-dm47.cjs')
example('reason','overnight-dm-answer.cjs',b'# fail 0',(*GAME,'tests/overnight-dm-evidence-pier.cjs'))
example('studio','character-studio.cjs',b'"catalogMatch":true',('game/hero-*',))
example('rig','character-rig-v2.cjs',inputs=('game/hero-*','game/room-hero.js','tools/character-assets/*'))
example('martial','production-growth-martial43.cjs',b'Martial growth',('game/creator-martial43.js',))
example('caster','production-growth-caster43.cjs')
example('origins','production-origins43.cjs',b'# fail 0',('game/creator-origins.js',))
example('imports','overnight-build-imports.cjs')
example('rolls','rules-expansion-math.cjs',b'# fail 0')
example('action-grants','action-economy58.cjs',b'"restored":"identical"',(*GAME,'tests/action-economy58-fixture.cjs'))
example('inventory-offers','room-inventory-actions.cjs')
example('timeline','magic-player.cjs',inputs=('game/magic*.js',),args=('--check-only',))
example('preferences','optional-rules.cjs',inputs=('game/optional-rules.js',))
example('pairs','engine-batch/preferences.cjs',b'Preference previews passed',
        ('campaign/engine-batch/preferences.cjs','game/optional-rules.js'))
example('sound-switch','overnight-sound-switch.cjs',inputs=('game/scene-*.js',))
example('save-writer','save-engine-writer.cjs',b'duplicateRejected: true',('campaign/offline/*',))
example('save-runtime','save-engine-runtime.cjs',b'"parity":true',(*GAME,'tests/offline-runtime.cjs'))
example('save-snapshot','offline-snapshot.cjs',b'pending: 0')
example('pack-install','offline-pack-install.cjs',b'"coldReopen":true')
example('diagnostic-input','diagnostics-input.cjs',inputs=(*GAME,'tools/diagnostics-coverage.cjs'))
example('incident-hints','diagnostics-report.cjs',b'"synchronousInputWrites":0',
        (*GAME,'tools/performance-report.cjs','tools/diagnostics-coverage.cjs'))
example('diagnostic-routes','diagnostics-coverage.cjs',b'client/worker modules',
        (*GAME,'tools/diagnostics-coverage.cjs','tests/diagnostics-surfaces.json','android/src/*','android/AndroidManifest.xml'))
example('batch','engine-batch/run.cjs')
example('claims','handoff_cycle.py',b'"workerApproval": "refused"',('tools/handoff.py','tools/handoffs/*'))
example('stop-hook','stop-hook.py',b'disable and restore passed',
        ('tools/stop_hook/*.py','tools/handoffs/*.py','tools/automation_checks/tree.py'),('activation',))

# Gate high-risk external actions independently. The publisher has a disposable
# rehearsal which knows nothing about the configured handset or signing key.
EXAMPLES['publish-meter'] = selection.Check('publish-meter',
    (*selection.PY,'tools/release/usage-test.py'),('tools/release/usage-test.py',),
    ('tools/release/usage.py','tools/automation_checks/parity.py'))
MARKERS['publish-meter'] = b'Release counter fixtures passed'

ROUTES = {
    'mapmaking':'floor', 'autonomous-mapmaking':'brief', 'map-interpretation':'source-match',
    'map-reconciliation':'family-gates', 'room-builder':'floor fit', 'interiors':'fit world-mesh',
    'world-generation':'world-mesh', 'navigation':'play-door family-gates', 'visibility':'sight',
    'renderer':'mesh play-door', 'camera':'play-door',
    'compiler':'compiler', 'campaign-loader':'family-packs contracts', 'shared-runtime':'contracts play-door play-soul',
    'adventure-interpretation':'authoring draft-interpret', 'gameplay-engine':'compiler', 'consequences':'events',
    'quest':'contracts', 'dm-decision':'ask', 'dm-reasoning':'reason', 'npc-memory':'family-memory',
    'forge':'contracts draft-inventory draft-repair draft-stage', 'character-builder':'studio imports', 'character-assets':'registry loadout',
    'rig':'rig', 'class-engine':'caster martial', 'race-builder':'origins family-actors', 'feats':'family-actors',
    'mystic':'play-soul', 'spells':'focus buffs play-soul', 'spell-builder':'caster focus',
    'character-import':'imports', 'content-packs':'family-packs', 'rules':'rolls',
    'combat':'action-grants play-soul', 'tactics':'sight action-grants', 'actions':'action-grants',
    'magic-animation':'timeline', 'movement':'play-door', 'inventory':'inventory-offers loadout',
    'progression':'caster martial', 'optional-rules':'preferences pairs', 'dice':'family-dice',
    'sound':'family-cues sound-switch', 'speech':'family-cues',
    'saves':'save-writer save-runtime', 'sync':'save-snapshot', 'diagnostics':'diagnostic-input diagnostic-routes incident-hints',
    'content-delivery':'pack-install', 'publishing':'publish-meter',
    'automation':'parity-policy', 'engine-batch':'batch pairs', 'playtesting':'expectations contracts play-door play-soul',
    'exceptions':'contracts', 'architecture-audit':'engine-index parity-policy', 'automation-report':'audit',
    'handoff':'claims', 'local-agents':'', 'stop-hook':'stop-hook'
}
# These describe remaining review work, even when a narrower example passes.
HOLDS = {
    'local-agents':'Paused by user. No local agent work or model calls.',
    'class-engine':'Class source comparison requires independent review of the changed runtime pin.',
    'character-import':'The saved export comparison has a changed spell selection. Review separately.',
    'content-packs':'Activation needs issuer approval. Only ordering and rejection are covered.',
    'magic-animation':'Reader mapping for knock needs review. Timeline checks cover playback only.',
    'speech':'Production cast is empty. Only synthetic cues can run.',
    'publishing':'Meter rehearsal only. Signing, activation and publication require the release workflow.',
    'architecture-audit':'Dependency checks do not authorize removals.',
    'npc-memory':'Audience isolation is local. Phone parity is unverified.',
    'forge':'Unregistered campaigns remain in authoring.',
    'playtesting':'Historical catalog UI is retired. Use the registered reader and inspect actual phone behavior separately.',
    'exceptions':'Frozen private pilot evidence needs separate permission. Automatic checks use disposable reports.',
    'quest':'Legacy goals are held until registered equivalents exist.'
}


def browser_env():
    """Use developer-provisioned tools. Never choose an executable from a report."""
    path = os.environ.get('NODE_PATH') or str(Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules')
    chrome = os.environ.get('CHROME') or os.environ.get('CHROMIUM') or shutil.which('chromium')
    if not chrome:
        cache = Path.home()/'.cache/ms-playwright'
        chrome = next((str(p) for p in sorted(cache.glob('chromium_headless_shell-*/chrome-*/headless_shell'),
                                               reverse=True) if os.access(p,os.X_OK)),None)
    if not chrome or not Path(chrome).is_absolute() or not os.access(chrome, os.X_OK):
        return {}
    if not all(Path(d).is_absolute() for d in path.split(os.pathsep)) or not any(
            (Path(d)/'playwright/package.json').is_file() for d in path.split(os.pathsep)):
        return {}
    return dict(NODE_PATH=path, CHROME=chrome, CHROMIUM=chrome)


def needs_browser(check):
    return check.name in BROWSER or '--controls' in check.argv


class Unavailable(Exception):
    """Missing prerequisite, never a pass or reusable cache entry."""


def environment(check, root):
    extras = []
    if check.name in REGISTERED:
        if str(root) not in sys.path:
            sys.path.insert(0,str(root))
        from campaign.exceptions71.coverage import reader_inputs
        try:
            extras.append(reader_inputs(root))
        except (ValueError, OSError) as error:
            raise Unavailable('Missing or invalid registered campaign inputs') from error
    if needs_browser(check):
        env = browser_env()
        if not env:
            raise Unavailable('Browser or Playwright missing')
        extras.append(env)
        for file in [Path(env['CHROME']),*(Path(p)/pkg/'package.json' for p in env['NODE_PATH'].split(os.pathsep)
                     for pkg in ('playwright','playwright-core') if (Path(p)/pkg/'package.json').is_file())]:
            stamp = file.stat()
            extras.append((stamp.st_size,stamp.st_mtime_ns))
    return extras


INCIDENTS = {
    'input': ('diagnostic-input','diagnostic-routes'),
    'arrival': ('play-door','diagnostic-input'),
    'combat': ('play-soul','action-grants'),
    'save': ('save-writer','save-runtime'),
    'sync': ('save-snapshot',),
    'resume': ('save-runtime','incident-hints')
}


def expand(data, changed, checks, uncovered, *, browser, incidents=()):
    """Preserve path rules. Add trusted examples for changed code and its consumers."""
    rows = {e['id']: e for e in data['engines']}
    source_paths = {p for p in changed if not p.startswith(('design/',registry.CATALOG)) and p!='TODO.md'}
    hits = registry.affected(data,source_paths)
    affected = hits['direct'] + hits['downstream']
    legacy = {c.name:c for c in selection.RULES}
    available = {**legacy,**EXAMPLES}
    reasons = defaultdict(list)
    for engine in affected:
        for name in ROUTES.get(engine,'').split():
            reasons[name].append(engine)
    for name,c in EXAMPLES.items():
        if any(selection.matches(p,c.triggers) for p in changed):
            reasons[name].append('fixture')
    for incident in sorted(set(incidents)):
        if incident not in INCIDENTS:
            raise ValueError('Unknown incident kind')
        for name in INCIDENTS[incident]:
            reasons[name].append('incident/'+incident)
    selected = {c.name:c for c in checks}
    for name in reasons:
        check = available[name]
        # A command reached via a different trigger still consumes the same inputs.
        versions = tuple((k,rows[k]['effective_revision']) for k in sorted(rows)
                         if name in ROUTES.get(k,'').split())
        if name in ('play-door','play-soul') and browser:
            check = replace(check,argv=(*check.argv,'--controls'))
        selected[name] = replace(check,revisions=versions)
    catalog = {id_:ROUTES.get(id_,'').split() for id_ in sorted(rows)}
    holds = {k: HOLDS.get(k,'No reviewed example for this engine') for k,v in catalog.items() if not v or k in HOLDS}
    covered = [rows[k] for k in hits['direct'] if catalog[k]]
    remainder = [p for p in uncovered if not any(selection.matches(p,c.triggers) for c in EXAMPLES.values())
                 and not any(selection.matches(p,r['sources']) for r in covered)]
    gaps = sorted(k for k in affected if not catalog[k])
    return list(selected.values()),remainder,dict(**hits,examples=catalog,holds=holds,gaps=gaps,
        reasons=dict(reasons),unavailableControls=[] if browser else sorted(set(reasons)&{'play-door','play-soul'}))


def validate(name,output,failed=False):
    if name in ('play-door','play-soul'):
        data=json.loads(output.split(b'PLAY-V2 ')[-1])
        if data.get('id')!=name[5:] or not re.fullmatch(name[5:]+'-[a-zA-Z0-9]{6}',data['directory']):
            raise ValueError('Unexpected playtest summary')
        counts=data['counts']
        if (set(counts)!={'passed','failed','blocked','unsupported','unavailable','unexplored'} or
            any(type(v)!=int or v<0 for v in counts.values()) or
            set(data['byLayer'])!={'session','controls','device'} or
            any(type(v)!=int or v<0 for v in data['byLayer'].values()) or
            sum(data['byLayer'].values())!=counts['passed'] or data['byLayer']['device'] or
            sum(counts.values())-counts['passed']!=len(data['exceptions']) or
            bool(counts['failed'])!=failed or (not failed and not data['byLayer']['session']) or
            data['outcome']!=('failed' if failed else 'partial' if data['exceptions'] else 'passed')):
            raise ValueError('Unverified scenario counts')
        for issue in data['exceptions']:
            if (issue['layer'] not in data['byLayer'] or issue['status'] not in counts or
                issue['status']=='passed' or not re.fullmatch('[0-9a-f]{64}',issue['cause']) or
                not re.fullmatch('[0-9a-f]{64}',issue['case'])):
                raise ValueError('Invalid evidence field')
        return {'playtest':data}
    if MARKERS[name] not in output or MARKERS[name]==b'# fail 0' and not re.search(rb'# pass [1-9]',output):
        raise ValueError('Missing proof from example')
    return {}


def proof_hash(root,relative):
    if not re.fullmatch(r'private/[\w.-]+/journeys/(door|soul)-[a-zA-Z0-9]{6}',relative):
        raise ValueError('Invalid proof path')
    path=root/relative
    if '..' in path.parts or path.resolve()!=path.absolute() or not (path/'observations.json').is_file():
        raise ValueError('Missing or linked playtest evidence')
    hashes={}
    for p in path.rglob('*'):
        if p.is_symlink():
            raise ValueError('Linked playtest evidence')
        if p.is_file():
            hashes[p.relative_to(path).as_posix()]=digest(p.read_bytes())
    return digest(encode(hashes))


def bind_proof(root,run,result):
    play=result.get('detail',{}).get('playtest')
    if play:
        relative=(run/'journeys'/play.pop('directory')).relative_to(root).as_posix()
        play.update(proof=relative,proofDigest=proof_hash(root,relative))


def proof_present(root,result):
    play=result.get('detail',{}).get('playtest')
    try:
        return not play or play['proofDigest']==proof_hash(root,play['proof'])
    except (OSError,KeyError,ValueError,TypeError):
        return False


def findings(rows,impact):
    """Use #71 identities. Raw errors, prompts, game text and commands stay out."""
    events=[]
    for row in rows:
        name=row['name']
        if name not in impact['reasons']:
            continue
        cases=row.get('detail',{}).get('playtest',{}).get('exceptions',[])
        if not cases and row['state'] in ('failed','unavailable'):
            cases=[dict(layer='fixture',case=digest(encode(name)),status=row['state'],
                        cause=digest(encode([name,row['reason']])))]
        for case in cases:
            events.append(dict(stage='replay',role='agent',source=row.get('key') or digest(encode(name)),
                reason=case['status'],missing='review-'+case['layer'],cause=case['cause'],
                location=case['case'],checks=[name],facts=[case['layer']]))
    if not events:
        return []
    root=str(Path(__file__).resolve().parents[2])
    if root not in sys.path:
        sys.path.insert(0,root)
    from campaign.exceptions71.intake import group
    return list(group(events))
