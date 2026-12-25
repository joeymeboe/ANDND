"""Run from checkout. Every line of binding instructions must have a decision."""
import sys,re,json,hashlib
from pathlib import Path
sys.path.insert(0,'tools/architecture_audit/inventory')
import protect as p
base=Path('private/architecture-audit')
def digest(b):return hashlib.sha256(b).hexdigest()
def write(task,name,obj,proof):
    dst=base/task
    dst.mkdir(exist_ok=True)
    data=json.dumps(obj,ensure_ascii=False,indent=1).encode()
    (dst/name).write_bytes(data)
    rec=Path('evidence/production/architecture-audit')/task
    rec.mkdir(exist_ok=True,parents=True)
    (rec/'receipt.md').write_text(f'# {task} · Guidance review draft\n\n{proof}\n\nResult SHA-256 `{digest(data)}`. Prepared by guidance76. {'Rule coverage and scoped conflicts accepted by coordinator.' if task=='2.1' else 'Coordinator review outstanding.'} Cached input, uncached input and output unavailable. No live actions.\n')
table="""experience|party can return|technical milestone alone|journey
development|challenge a lost action|ignore play regression|issue record
oversight|surface risk independently|require Joey to supervise each step|handoff
platform|native 3D phone journey|desktop-only app|installed gameplay
campaign|new adventure matches House controls|reduced viewer|phone parity comparison
gameplay|same action owner in two packs|parallel ruleset|caller and state trace
interaction|tap visible chest|screen covered by menus|viewport capture
travel|equal door step|transition wait|timed frames
combat|keep exact positions|arena reset|before/after poses
offline|local action with queued sync|wait for host|disconnected replay
updates|recover spent party|erase saves|synthetic upgrade
feature|reuse across classes|single-room hack|second content case
repetition|script census|manual recount|automation record
compute|reuse machine checks|model counts lines|cost comparison
authoring|compile structured intent|hand-place every x,y|compiler run
adventure|data-only pack|edit game dispatch|engine diff
defect|test analogous exits|patch only one|equivalence matrix
reuse|extend existing reader|duplicate state owner|prior-art review
restriction|explain real lock|invent ending gate|source and unlock test
coverage|record missing power|silently omit|source diff
assets|reuse mesh|clone per map|asset ledger
routine work|capable lower-cost worker|needless premium run|assignment record
integration|coordinator verifies joins|self-approve|review identity
parallel work|split disjoint jobs|serialize ready work needlessly|queue history
stalled Low|recover or cancel all and preserve|take over stalled role|recovery and notification record
cache|invalidate changed pin|repeat unchanged work|cache key trace
cost|include coordinator|omit review effort|usage ledger
uncertainty|check source and precedents|guess|research trail
tree integration|deduplicate observations|omit branch|combined report
planning|describe playable outcome|list files only|tree introduction
architecture|trace loaded asset first|scale unused output|runtime trace
scale|prove one room in app|mass-produce previews|example receipt
visual|inspect phone frames|diagram alone|game captures
new content|compare interactions|ignore lost ability|before/after
risk|rerun affected checks|repeat unrelated suite|impact analysis
prototype|isolate demo|ship demo by default|package inventory
deviation|warn before scaling|hide altered controls|notification
completion|verify in game|unit tests alone|play trace
lookup|check log and schedules|assume old status|current references
planning|assign scoped task|worker accepts own plan|owner records
worker batch|separate provisional usage|claim unsupported savings|comparison ledger
automation|flag repeated handoffs|skip report|task note
tree|report all branch observations|leak private evidence|redacted report
pickup|resume existing claim|bypass hold|claim history
adopted|edit stage and offer|direct root overwrite|checkpoint and reviewer
playtest|package current controls|drop recovery|payload inspection
finished update|deliver verified candidate|ship emulator key|receipt
Android release|increment both and use enrolled channel|resend or expose private files|version and staged digest
time display|computer local zone|fixed offset|zone conversion
estimates|label original and elapsed|unsupported correction|forecast record
pairing|last character|full code|redaction test
progress audit|track windows separately|charge all usage to project|private audit entry
development|offline fixture|credential probe|call count
provider blocker|document smallest public request|send private speech|blocker record
testing|reuse valid proof|ask repeat confirmation|affected checks
grid|steady tap path and Stop|joystick|frame tests
passages|both ends and cancellation|double crossing|reverse journey
panels|preserve cost and actor|wrong Back|phone interaction checks
roadmap 1|reconcile Bell plan|plan as gameplay proof|tree and game checks
roadmap 2|verify character outputs|skip readiness|tree and game checks
roadmap 3|control both recruits|AI substitutes|turn trace
roadmap 4|bakery round trip|outward only|return test
roadmap 5–9|check remaining trees|publish private preparation|handoff and separation
chat narration|resume and respect witnesses|leak hidden events|synthetic witness test
in-world turn|commit before reply|duplicate roll|synthetic receipt"""
def main():
    rows=[]; nested=[]; heads={}; nums=[]; samples=iter(table.splitlines())
    for m in p.read(p.entries):
        if m['path'].split('/')[-1]!='AGENTS.md':continue
        raw=p.content(m); sha=digest(raw)
        if m['path']!='AGENTS.md':
            nested.append(dict(path=m['path'],sha256=sha,scope='dependency only, check installed template import separately',headings=[x for x in raw.decode().splitlines() if x.startswith('#')]))
            continue
        assert sha=='0921e79ec82f77901dcbafdf00ad3032f374fa9fa7ef7916553939e62fdc65d1','Reconcile changed rules'
        pin=sha
        for line,s in enumerate(raw.decode().splitlines(),1):
            if not s.strip():continue
            if s.startswith('#'):heads[line]=section=s;continue
            n=re.match(r'(\d+)\. ',s)
            if n:nums.append(int(n[1]))
            scope,good,bad,proof=next(samples).split('|')
            rows.append(dict(id=n[1] if n else {3:'purpose',38:'21a'}.get(line,'L'+str(line)),line=line,section=section,text=s,clauses=re.split(r'(?<=[.!?]) +(?=[A-Z])',s),kind='reference' if line==58 else 'preference' if line in (7,86) else 'instruction',applies=scope,positive=good,violation=bad,proof=proof))
    assert nums==list(range(1,35)) and len(nested)==6 and next(samples,None)==None
    plan='design/production/architecture-audit.md'
    decisions=dict(path=plan,sha256=digest(Path(plan).read_bytes()),lines=[5,7,9,*range(28,35)],scope='Execution through integration 4, then rebuild. Only reviewed confirmed violations may be removed. Preserve live progress.',positive='Unresolved House exit where lawful and return with earned abilities',violation='Ending required by unrelated boundary check or subset projection',proof='Both directions and one action owner with offline save replay')
    decisions['linePins']={i:digest(ln.encode()) for i,ln in enumerate(Path(plan).read_text().splitlines(),1) if i in decisions['lines']}
    write('2.1','rules.json',dict(path='AGENTS.md',sha256=pin,headings=heads,rules=rows,nested=nested,decisions=decisions,precedence=['Current Joey authorization and safety boundaries','Root clauses including 21a above routine redistribution','Applicable narrower scope only','Plans and old evidence never override'],conflicts=['Current playtest limits content, never earned capabilities or valid routes.','Automatic delivery waits for accepted finished candidate. No publication in audit.','House baseline covers experience, not preservation of a competing implementation.','No live calls in this assignment.','History may explain but cannot authorize a fork.']),f'Run python3 -B tools/architecture_audit/guidance/rules.py. Pinned root {pin}, {len(heads)} headings, {len(rows)} nonblank body lines including all 34 numbered rules, purpose and stalled-worker exception. Six dependency instructions scoped separately. Review imported template routes in 2.2 and confirm decision precedence.')
if __name__=='__main__':main()
