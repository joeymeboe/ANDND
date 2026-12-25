"""Require scoped evidence when a handoff can change the playable game."""
from pathlib import Path
import json
import subprocess
from .store import digest, require

ROOT = Path(__file__).resolve().parents[2]
GATE = ROOT / 'tools/architecture_audit/guidance/gate.cjs'


def applicable(paths):
    # Include test callers referenced in the architecture contract.
    if any(p.startswith('tests/') for p in paths):
        contract=ROOT/'private/architecture-audit/5.1/contracts.json'
        if not contract.exists():
            return True
        tests=json.loads(contract.read_text())['checkFindings']
        if any(p in tests or (p.endswith('/') and any(t.startswith(p) for t in tests)) for p in paths):
            return True
    return any(p.startswith(('game/', 'campaign/', 'android/', 'tools/handoffs/',
                             'tools/architecture_audit/guidance/')) and
               (p.endswith('/') or Path(p).suffix in {
                   '.js','.cjs','.mjs','.py','.sh','.html','.css','.java','.xml','.json','.notes','.svg','.service','.kt','.ts','.wasm','.c','.cpp'})
               for p in paths)


def guard(root, paths, task, writer, doc=None, reviewer=None):
    if not applicable(paths):
        return
    # Standalone temporary ledgers have no project release or runtime gates.
    if Path(root).resolve() != ROOT:
        require(not (Path(root)/'game/build.cjs').exists(),
                'Run the matching architecture controls from the target checkout')
        return
    require(GATE.is_file() and GATE.resolve()==GATE,'Missing architecture control')
    if doc is None:
        stage, body = 'preflight', {}
    else:
        changed=set(paths)
        covered={p for row in doc['checks'] if row['valid'] for p in row['paths']}
        require(changed <= covered, 'Missing changed-file checks')
        stage='handoff'
        body=dict(task=task,writer=writer,reviewer=reviewer,manifest=digest(doc['files']),
                  proof=digest([doc['base'],doc['dependencies'],doc['version'],doc['checks']]))
    result=subprocess.run(['node',str(GATE),stage],input=json.dumps(body),text=True,capture_output=True,cwd=ROOT)
    require(result.returncode==0,'Shared gameplay control refused '+stage+'. Check scope, evidence and independent approval.')
