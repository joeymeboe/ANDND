"""Attach consumer context and narrow dispositions. No claim of gameplay conformance."""
from publish_results import *
import re
directory=base/'3.5'
def decision(rec,src,matched,proof,legacy):
    path=rec['path']; g=rec['group']; ext=Path(path).suffix
    if path in ('AGENTS.md','design/production/architecture-audit.md'):return 'keep controlling instructions','Review current root and audit obligations. No historic game authorization.'
    if path in ('README.md','PROJECT_LOG.md','TESTING.md','ROADMAP.md','TODO.md'):
        return 'scope historical or scheduling reference','Retain achieved state. Supersede misleading launch commands and one-way completion criteria only. See range proposals.'
    if path.startswith('evidence/'):
        if ext in ('.patch','.diff','.sh','.py','.cjs','.js'):
            return 'exclude from restore or executable examples','Review separately if invoked. Original proof may survive, its embedded code has no active approval.'
        if ext in ('.json','.csv','.txt','.sha256'):
            return 'retain result or pin','No code activation by this proof. Bind proof to historical inputs and disallow completion inference.'
        return 'retain scoped prior observation','Results describe original fixture. Exclude historic commands and unreviewed claims from new task inputs.'
    if path in proof:return 'narrow active decision at specific ranges',proof[path]
    if path.startswith('draft/') or path.endswith('.html'):
        return 'refer copy to provenance owner','Trace packed and draft scripts before restoration. Historical artifact alone is not current deployment.'
    if g=='legacy':
        if 'game-runtime.cjs' in matched and 'game-runtime.cjs'!=Path(path).name:
            if legacy:
                return 'report missing legacy dependency','Current game-runtime exports House canBuild and character only. Old gameplay methods or non-exported stores are unresolved consumers, never restore demo to satisfy them.'
            if 'AreaPlay' in matched and re.search(r'\bAreaPlay\b',src) and not re.search(r'\.(?:canBuild|character)\b',src):
                return 'check indirect adapter use','Header imports an adapter. No direct implemented method observed, inspect indirect calls.'
            return 'keep shared adapter or provenance reference','game-runtime.cjs:4–15 loads house-members.js:2–14. Character and grid references alone do not select game/area-play.js.'
        if path.startswith('tests/'):
            if re.search(r'assert[^\n]*(?:!|doesNotMatch|throws|rejects)|forbidden|retired',matched,re.I):
                return 'evaluate negative assertion separately','Rejecting a retired launcher is useful. Check assertion direction and mutation coverage before interpreting absence.'
            return 'retire demo hookup from acceptance','Legacy fixture or browser command addresses removed control. Preserve scenario facts and decoder-only coverage.'
        if path.startswith('design/production/') and re.search(r'/\d\d\.md$',path):
            return 'retain scoped schedule evidence','Old production row. Check actual unmet dependency when imported, no current authorization from a plan.'
        if ext=='.md':return 'retire legacy recipe from recommendations','Retain original scenario behavior and historic tests. Shared rules and migration replace demo calls.'
        return 'refer gameplay or generator to code owner','Compare registration and runtime path with 2.4 older players. No activation inference from comments.'
    if g=='promotion':
        if path.startswith('tests/'):
            return 'keep bounded verification','Rollback, status and identity fixtures may protect recovery. No gameplay or release authority from this test.'
        if ext=='.md':return 'retain process history subject to current gates','Current root release scope controls. A previous procedure has no promotion authority.'
        return 'route to promotion owner','Check sink and rollback or reactivation path under 2.5. Do not remove general safety checks.'
    if g=='field':
        if any(w in path for w in ('retention','owner','compat','transfer','install','offline-runtime-inventory')):
            return 'retain authority and retention safeguards','Verify identity, pin and retained input separately. Disallow recreating pilot gameplay during restore.'
        if path.startswith('tests/'):return 'exclude pilot gameplay from acceptance','Keep permit and corruption protections. Pilot actor and discrete step expectations cannot approve shared play.'
        return 'refer field controller to code owner','Trace owner and host under open-field.1. Isolate data verification from playable branch.'
    if g=='desktop':
        if ext=='.md':return 'retain compiler and scope facts only','Injected local desktop execution is no evidence for packaged behavior.'
        return 'exclude injected runtime from acceptance','Inspect LocalAdventure and runtime64 aliases. Preserve compiler and recorded inputs.'
    if path.startswith('tests/'):
        if 'sync' in path or 'worker' in path or 'slots' in path or 'pins' in path:
            return 'keep migration and integrity tests','Protect corruption checks, previous revisions, isolation and retry. Do not require legacy playable reducer.'
        if re.search(r'(art|land|objects|source|compare|lod|geometry)',path):
            return 'keep scoped rendering or source evidence','Visual and source checks do not establish common rules. Rebind to shared reader.'
        return 'limit old reducer acceptance','Preserve scenario assertions. A passing alternate reader cannot authorize deployment.'
    if ext=='.md':return 'retain scoped authoring or historical document','Check referenced rule before reusing. Prior compiler support cannot justify separate current execution.'
    return 'route to catalog and gameplay owner','Data, generation and runtime separated in 2.4. Review owner and serialized version before disposition.'
def run():
    rr=list(p.read(directory/'guidance-unresolved.jsonl'))
    manifest=json.loads((base/'4.1/guidance.json').read_text())
    proof={r['path']:'Consult 4.1 exact ranges, preserve unrelated facts.' for r in manifest['proposed']}
    counts=collections.Counter(); pins={};consumers=[]
    with (directory/'guidance-context.jsonl').open('w') as dest:
        for r in rr:
            path=r['path'];m=p.metadata(path);data=p.content(m,provenance.audit_policy)
            if digest(data)!=r['sha256']:
                assert path in ['design/production/architecture-audit.md','PROJECT_LOG.md']
                r['drift']=True
            src=data.decode(); lines=src.splitlines();matched='\n'.join(lines[n-1] for n in r['lines'] if n<=len(lines))
            uses=[]
            for imp in re.finditer(r'\{([^{}]{0,500})\}\s*=\s*require\([^)]*game-runtime\.cjs[^)]*\)',src):
                for token in imp[1].split(','):
                    key,_,sym=token.strip().partition(':')
                    if key not in ('AreaStore','AreaPlay','DMTactics','AreaDM'):continue
                    methods=sorted(set(re.findall(r'\b'+re.escape(sym or key)+r'\.(\w+)',src)))
                    if key!='AreaPlay' or set(methods)-{'canBuild','character'}:uses.append([key,methods])
            if uses:consumers.append(dict(path=path,missing=uses))
            choice,reason=decision(r,src,matched,proof,uses)
            counts[choice]+=1
            rows(dest,{**r,'status':'proposed scope only','recommendation':choice,'basis':reason,'adapterGaps':uses,'approved':False})
    (directory/'guidance-context.json').write_text(json.dumps(dict(total=len(rr),counts=counts,adapterConsumers=consumers,open='Scope proposals only. Dynamic activation, secondary consumers and altered files require review.'),indent=1))
    print(len(rr),len(consumers),counts)
if __name__=='__main__':run()
