"""Join authenticated, hypothetical route histories to explicit event receipts.

Only the private review host retains the latest journey head and fixture secret.
The alias substitution below never establishes a playable actor or route.
"""
from pathlib import Path
from subprocess import run
from copy import deepcopy
import json

from connection_journey import Journey, PEOPLE, OTHER
from connection_records import load, program, push, require, seal, encode, BASE
from outcome_program import checked

ROUTES = '541d88d46f3b4998bb9044f8a0a5378e4c2db697e7c02dd861bfb468a16e6cce'
ACTORS = 'c4e7cb427f9c5db8f6d27919f7bcf5057672f85a9373a77f1dac75e9f4838487'
ALIASES = dict(first='hero', second='ally')


def gather(edition, trial, secret, saved, latest):
    """Only use predicates in signed commands from a full, retained-head replay."""
    tape = Journey(ROUTES, edition, trial, secret).reopen(saved, latest)
    status = tape.status()
    require(status['scope'] == 'comparison-only' and not status['permissions'])
    directory = load(ROUTES, edition)
    content = program(edition)
    q = directory['quest']
    locations = {who:q['entry'] for who in PEOPLE}
    owners = {k:d['site'] for k,d in directory['items'].items()}
    together = True
    frames, milestones, reports, seen = [], [], [], {}
    pending = None
    for entry in tape.save()['steps']:
        cmd = entry['command']
        request = cmd['action']
        stage = cmd['stage']
        actor, event, kind = (request[k] for k in ('actor','record','kind'))
        if kind == 'event':
            record = content['records'][event]
            require(record['source'] == cmd['terms'][0])
            data = {}
            if event == q['access']:
                options = [k for k in q['items'] if owners[k] == actor]
                require(options)
                # The proof needs any qualifying item. No consumption is implied.
                data = dict(item=options[0],custodian=ALIASES[actor])
            if stage == 'preview':
                require(pending is None)
                pending = 'r'+str(cmd['revision'])
            require(pending)
            grant = dict(id=pending,event=event,actor=ALIASES[actor],audience=[ALIASES[actor]],
                         at=locations[actor],source=record['source'],data=data,
                         testimony=[dict(claim=c,value=True) for c in cmd['terms'][1:]])
            frames.append(dict(stage=stage,permit=grant,revision=cmd['revision'],receipt=seal(entry)))
            if stage == 'confirm':
                require(event not in seen)
                milestones.append(event)
                seen[event] = actor
            if stage != 'preview':
                pending = None
            continue
        if stage != 'confirm':
            continue
        if kind == 'compare':
            destination = push(directory, locations[actor], event)
            locations[actor] = destination
            if together:
                locations[OTHER[actor]] = destination
        elif kind in ('separate','rejoin'):
            together = kind == 'rejoin'
        elif kind == 'take':
            require(owners[event] == locations[actor])
            owners[event] = actor
        elif kind == 'give':
            require(owners[event] == actor and locations[actor] == locations[OTHER[actor]])
            owners[event] = OTHER[actor]
        elif kind == 'report':
            require(seen.get(event) == actor and locations[actor] == locations[OTHER[actor]])
            reports.append(dict(revision=cmd['revision']+1,event=event,sender=ALIASES[actor],
                                recipient=ALIASES[OTHER[actor]],receipt=seal(entry)))
    require(locations == status['positions'] and owners == status['custody'])
    require(milestones == status['milestones'] and status['grouped'] == together)
    for actor in PEOPLE:
        observations = status['observations'][actor]
        direct = [r['record'] for r in observations if r['via']=='direct' and r['record'] in seen]
        require(direct == [e for e in milestones if seen[e]==actor])
        delivered = [(r['record'],r['revision']) for r in observations if r['via']=='report']
        require(delivered == [(r['event'],r['revision']) for r in reports if r['recipient']==ALIASES[actor]])
    require(bool(pending) == bool(status['pending'] and status['pending']['kind']=='event'))
    return dict(play='review-'+seal([trial,saved['basis']])[:32],source=latest,
                pending=pending,milestones=milestones,reports=reports,frames=frames)


def adjudicate(cases):
    """Verify the corresponding second ledger in an isolated local process."""
    require(type(cases) is list and 1<=len(cases)<=128)
    checked(BASE/'actor-cast-v1.json', ACTORS)
    rows = [gather(**params) for params in cases]
    bundle = dict(program=(BASE/'outcome-program.json').read_text(),
                  actors=(BASE/'actor-cast-v1.json').read_text(),rows=rows)
    child = run(['node',str(Path(__file__).with_name('outcome-continuity.cjs'))],
                input=encode(bundle),capture_output=True,check=False,
                timeout=90,env={'PATH':'/usr/bin:/bin'})
    require(child.returncode == 0 and not child.stderr)
    output = json.loads(child.stdout)
    require(len(output) == len(rows))
    for saved, result in zip(rows,output,strict=True):
        require(result['source'] == saved['source'] and not result['permissions'])
        require(result['direct']==len(saved['milestones']) and result['reports']==len(saved['reports']))
    return deepcopy(output)
