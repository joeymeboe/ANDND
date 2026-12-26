"""Check the R1 instruction split using the live files and the reviewed source.
Read-only by default. No host callbacks, agent launches or mutations of policy.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

BASE = '609a438c5c4e230bbc711f34104e55b9f3257364'
PIN = 'bb5d0a3d9b8c5742a94596f197213b7a8a9b13545c647a89c32e4b3e512cd31a'
ROOT = 'AGENTS.md'
GUIDES = 'tools/instructions/'
LINK = re.compile(r'\]\(([^)]+)\)')
STARTS = [1,9,22,35,46,56,64,72,84,90,96,112,118,134,138,142,146,154,162,166,170,174,178,182,187]
# Inclusive source spans. R13 retains the eligibility, timing and local-time clauses at root.
ROUTES = {
    'planning': (90,95,'Before planning, assigning or using local workers, read the [planning and staffing rules]'),
    'batch': (96,111,'Every role, including reviewers and administrators, must read the [automation and reporting rules]'),
    'delivery': (124,131,'Before any Android build, delivery, activation, update or release report, read the [delivery procedure]'),
    'audit': (142,145,'Before a project progress audit read the [usage and progress procedure]'),
    'interaction': (154,161,'Before designing, changing or reviewing controls, navigation or in-game interactions, read the [interaction rules]'),
    'roadmap': (162,181,'For any roadmap step 1–9 read the [stage instructions]'),
    'campaign': (182,186,'Before in-world play, including returning to a campaign after compaction, read the [chat campaign procedure]'),
}
EXTRA = {'batch':' before work and again at handoff. Report repeated work and automation opportunities even on standalone tasks.',
         'delivery':'. Keep delivery decisions with their designated owners. Only Chat 1 may issue manual release approvals.',
         'campaign':'. Maintenance and out-of-game questions leave play paused.'}
ROUTING = ('## Required procedures\n\n'
           'These guides are binding parts of this file. At pickup, after compaction, on resume and when scope or instructions change, read the current root and every applicable guide before acting. Use all matching routes, including on delegated work. Apply the same authority, exceptions and holds throughout. If a required source is missing, truncated, stale or ambiguous, preserve work and hold the affected action until resolved.\n\n'
           + ''.join('- '+trigger+'('+GUIDES+key+'.md)'+EXTRA.get(key,'.')+'\n'
                     for key,(_,_,trigger) in ROUTES.items())
           + '- Before scoping, accepting, committing or transferring source changes, use the [repository procedure](tools/repository/README.md). Preserve ownership at pickup. At accepted handoff use the bounded integration command for the authorized scope. Never infer transfer permission from a test, checkpoint, local publication or Stop hook.\n\n')
DELIVERY = '## Playtest delivery\n\n'
DAY = 'Read the [delivery procedure](tools/instructions/delivery.md) before any build or delivery.\n\n'


def demand(ok, reason):
    if not ok:
        raise ValueError(reason)


def original(repo):
    raw = subprocess.check_output(['git','-C',str(repo),'show',BASE+':AGENTS.md'])
    demand(sha256(raw).hexdigest() == PIN, 'original source changed')
    return raw.decode().splitlines(True)


def guide(key):
    return GUIDES + key + '.md'


def section(n):
    return 'R%02d' % sum(start <= n for start in STARTS)


def layout(lines):
    """Map every original occurrence to a file and physical line, with reversible relative links."""
    files = {ROOT: []}
    mapping = []
    pos = 0
    for n,line in enumerate(lines,1):
        if n == 9:
            files[ROOT].extend(ROUTING.splitlines(True))
        if n == 124:
            files[ROOT].extend(DAY.splitlines(True))
        key = next((k for k,(a,b,_) in ROUTES.items() if a <= n <= b),None)
        path = guide(key) if key else ROOT
        if path not in files:
            files[path] = DELIVERY.splitlines(True) if key == 'delivery' else []
        out = LINK.sub(r'](../../\1)',line) if key else line
        files[path].append(out)
        length = len(line.encode())
        if line.strip():
            # A sentence may contain multiple duties. The linked original always governs.
            mapping.append(dict(id=section(n)+'.'+str(n), byte=[pos,pos+length], source=n,
                                heading=line.startswith('#'), file=path, line=len(files[path]),
                                sha256=sha256(line.encode()).hexdigest(), links=LINK.findall(line),
                                route=key or 'all', clauses=[section(n)+'.'+str(n)+'.'+str(i+1)
                                for i,_ in enumerate(re.split(r'(?<=[.!?]) (?=[A-Z])',line.strip()))]))
        pos += length
    return files,mapping


def read(root,path):
    p=root/path
    demand(p.resolve()==p and p.is_file(),'missing or linked guide '+path)
    return p.read_bytes().decode().splitlines(True)


def inspect(repo,root,*,budget=32768):
    old=original(repo)
    expected,mapping=layout(old)
    loaded={name:read(root,name) for name in expected}
    demand(set((root/GUIDES).glob('*.md'))=={root/k for k in expected if k!=ROOT},'unmapped guide')
    for row in mapping:
        name,i=row['file'],row['line']-1
        demand(len(loaded[name])>i and loaded[name][i]==expected[name][i],row['id']+' changed or missing')
    for path in expected:
        demand(loaded[path]==expected[path], 'routing, order or extra content changed in '+path)
    # Reassemble from the *active* files. Never take a missing line from the old file.
    back=iter(''.join(loaded[ROOT]).replace(ROUTING,'',1).replace(DAY,'',1).splitlines(True))
    spans={a:(k,b) for k,(a,b,_) in ROUTES.items()}
    rebuilt=[]
    while len(rebuilt)<len(old):
        at=len(rebuilt)+1
        if at in spans:
            key,b=spans[at]
            block=loaded[guide(key)][2 if key=='delivery' else 0:]
            demand(len(block)==b-at+1,section(at)+' span size')
            rebuilt.extend(LINK.sub(r'](\1)',s.replace('](../../','](')) for s in block)
        else:
            rebuilt.append(next(back,''))
    digest=sha256(''.join(rebuilt).encode()).hexdigest()
    demand(next(back,None) is None and digest==PIN,'instruction reconstruction mismatch')
    size=sum(len(s.encode()) for s in loaded[ROOT])
    demand(size<=budget,'instruction budget exceeded')
    for path,body in loaded.items():
        for target in LINK.findall(''.join(body)):
            rel,_,anchor=target.partition('#')
            name=(Path(path).parent/rel)
            location=(root/name).resolve()
            if location.is_relative_to(root) and location.is_file():
                f=location
            else:
                f=(repo/name).resolve()
                demand(root!=repo and f.is_relative_to(repo) and f.is_file() and not target.startswith(GUIDES),
                       'missing link in '+path)
            if anchor:
                headings=re.findall(r'^#+ (.+)$',f.read_text(),re.M)
                demand(anchor in [re.sub(r'[^\w -]','',h).lower().replace(' ','-') for h in headings],
                       'missing anchor in '+path)
    return dict(original=digest, rootBytes=size, sections=24, body=sum(not r['heading'] for r in mapping),
                guides=len(ROUTES), links=sum(len(r['links']) for r in mapping),
                files={n:sha256(''.join(lines).encode()).hexdigest() for n,lines in loaded.items()})


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--root',type=Path,default=Path.cwd())
    cli.add_argument('--map',action='store_true',help='print occurrence map instead of checking active instructions')
    args=cli.parse_args()
    repo=Path.cwd().resolve()
    print(json.dumps(layout(original(repo))[1] if args.map else inspect(repo,args.root.resolve()),indent=2))
