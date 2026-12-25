"""Offline admission of a complete draw procedure and a bound reader.

No campaign or game state is loaded here. The caller retains the last host
receipt independently, in the same transaction as the private reader grant.
"""
from copy import deepcopy
from functools import lru_cache
from hmac import compare_digest
import re

from starts import fields, hash_of, require, select, token, validate, wire
from start_reader import StartReader


def eligible(policy, *, limit=65536):
    """Prove that every reachable selection can finish without a redraw.

    Distinguish any card tested later or named by a fixed step. Other cards
    in that pool are interchangeable until the end. Count their multiplicity
    without enumerating permutations. Discard spent tests at their last use.
    A complexity limit is a refusal to attest, never a partial approval.
    """
    validate(policy)
    require(type(limit) is int and 1 <= limit <= 65536)
    steps = policy['steps']
    pools = sorted(policy['pools'])
    definitions = {row['id']: row['pool'] for row in steps}
    tracked = {name: set() for name in pools}
    last = {}
    for i, row in enumerate(steps):
        if row['fixed'] is not None:
            tracked[row['pool']].add(row['fixed'])
        cond = row['when']
        if cond:
            tracked[definitions[cond['slot']]].add(cond['equals'])
            last[cond['slot']] = i
    indices = {name: i for i, name in enumerate(pools)}
    cards = [tuple(sorted(tracked[name])) for name in pools]
    # Set bits are the currently available named cards.
    initial = tuple(((1 << len(cards[i])) - 1, len(policy['pools'][name])-len(cards[i]))
                    for i, name in enumerate(pools))
    count = 0

    @lru_cache(maxsize=65536)
    def solve(i, stock, remembered):
        nonlocal count
        count += 1
        require(count <= limit)
        if i == len(steps):
            return 1, 0, 0
        row = steps[i]
        cond = row['when']
        keep = tuple((name, chosen) for name, chosen in remembered if last[name] > i)
        if cond and dict(remembered).get(cond['slot']) != cond['equals']:
            return solve(i+1, stock, keep)
        n = indices[row['pool']]
        mask, unknown = stock[n]
        choices = [(k, c, 1) for k, c in enumerate(cards[n]) if mask & (1 << k)]
        if unknown:
            choices.append((None, None, unknown))
        fixed = row['fixed']
        if fixed is not None:
            choices = [option for option in choices if option[1] == fixed]
        require(choices)
        outcomes = 0
        low, high = 65, 0
        for k, chosen, multiplicity in choices:
            still = stock
            if not row['replace']:
                remaining = (mask, unknown-1) if k is None else (mask ^ (1 << k), unknown)
                still = stock[:n] + (remaining,) + stock[n+1:]
            next_tests = keep + ((row['id'], chosen),) if row['id'] in last else keep
            branch, first, final = solve(i+1, still, next_tests)
            outcomes += multiplicity*branch
            low, high = min(low, first), max(high, final)
        cost = int(fixed is None)
        return outcomes, low+cost, high+cost

    try:
        outcomes, least, most = solve(0, initial, ())
        return dict(policy=hash_of(policy), outcomes=outcomes, states=count,
                    minimumDraws=least, maximumDraws=most)
    finally:
        solve.cache_clear()


def admit(reader, request, *, admission, draw, inherited=None, fault=lambda stage: None,
          current=None, reserve=None):
    """Require a complete fresh policy, a host admission and a ready reader.

    A previously fixed result must only be judged on the path it actually
    took. Never use a new-policy check to replace a valid inherited result.

    A host that can durably create a reader slot before publication passes
    reserve(slot). It must compare-and-create and return the exact retained
    slot, never replace a different one. An interrupted activation may leave
    this slot beside a sealed setup. Supply that slot as current to continue.
    This hook receives no choices and cannot publish a play on its own.
    """
    require(isinstance(reader, StartReader))
    fields(request, 'campaign','play','revision','request','writer','mode')
    request, policy, inherited = deepcopy((request, reader.policy, inherited))
    require(all(token(x) for x in request.values()) and request['mode'] in ('new','inherit'))
    require((request['campaign'],request['revision'],request['writer']) ==
            (reader.campaign,reader.revision,reader.writer))
    require(isinstance(admission,str) and compare_digest(
        admission, reader.db.admission(request,policy,inherited)))
    require((request['mode']=='inherit') == (inherited is not None))
    if inherited is None:
        eligible(policy)
    else:
        fields(inherited,'document','tag')
        doc = inherited['document']
        fields(doc,'schema','campaign','play','revision','policy','choices')
        require(type(doc['schema']) is int and doc['schema']==1 and doc['policy']==hash_of(policy))
        require(all(doc[k]==request[k] for k in ('campaign','play','revision')))
        require(type(inherited['tag']) is str and compare_digest(inherited['tag'],reader.db._seal(doc)))
        select(policy,prior=doc['choices'])
    # Once active, never silently reconstruct an earlier opening. The
    # authoritative writer retains its checkpoints outside this adapter.
    prior = reader.db.db.execute('SELECT head FROM issued WHERE play=?',
                                 (request['play'],)).fetchone()
    if prior is not None:
        known = reader.db._load(request['play'], prior[0])
        require(known['origin']==request and known['admission']['inherited']==
                (None if inherited is None else hash_of(inherited)))
        if known['phase']=='active':
            fields(current,'grant','anchor')
            require(current['grant']['play']==request['play'] and current['grant']['setup']==prior[0])
            grant,view,_=resume(reader,current['grant'],current['anchor'])
            return grant,view
    require(current is None or prior is not None)
    require(reserve is None or callable(reserve))
    # This read-only opening is an availability check only. The fixture
    # reader takes no choices, setup values or random stream as arguments.
    opening = reader.reader(request['play'],None,None)
    fields(opening,'basis','events','view','checkpoint')
    require(opening['basis']==reader.basis and not opening['events'] and
            opening['view']['play']==request['play'] and token(opening['view']['actor']))
    prepared = None
    def publish(stage):
        nonlocal prepared
        if stage=='before-publish' and (current is not None or reserve is not None):
            # Starts has written the proposed active successor in its
            # uncommitted transaction. The slot is inert until that commits.
            play=request['play']
            candidate,=reader.db.db.execute('SELECT head FROM issued WHERE play=?',(play,)).fetchone()
            provisional=reader._checkpoint(play,candidate,opening['checkpoint'])
            prepared=dict(grant=provisional,anchor=anchor(reader,provisional))
            if current is not None:
                require(wire(prepared)==wire(current))
            else:
                retained=reserve(deepcopy(prepared))
                require(wire(retained)==wire(prepared))
        fault(stage)
    head = reader.db.start(request,policy,admission=admission,inherited=inherited,
                           draw=draw,fault=publish)
    grant, view = reader.project(request['play'],head)
    require(wire(grant['reader'])==wire(opening['checkpoint']) and
            wire(view)==wire(dict(opening['view'],discoveries={})))
    if current is not None or reserve is not None:
        require(wire(prepared)==wire(dict(grant=grant,anchor=anchor(reader,grant))))
    return grant, view


def anchor(reader, grant):
    """Host-only token. Captures reader progress even if setup did not change."""
    require(isinstance(reader,StartReader))
    play, head, _ = reader._open(grant)
    reader._check(play,head)
    return reader.db._seal(['reader-position.1',reader.campaign,reader.revision,
                            reader.writer,reader.basis,hash_of(grant)])


def resume(reader, previous, expected, *, action=None, acknowledged=None):
    """Bind a transition to the last independently stored reader position.

    An acknowledgement lost after a reveal must restate the same action
    at the previous reader position and the current setup head.
    """
    play, head, _ = reader._open(previous)
    require(type(expected) is str and re.fullmatch('[a-f0-9]{64}', expected))
    proof=reader.db._seal(['reader-position.1',reader.campaign,reader.revision,
                           reader.writer,reader.basis,hash_of(previous)])
    require(compare_digest(proof,expected))
    if acknowledged is not None:
        require(action is not None and type(acknowledged) is str and acknowledged!=head)
        head=acknowledged
    result, view=reader.project(play,head,previous=previous,action=action)
    if action is None:
        require(wire(result)==wire(previous))
    return result, view, anchor(reader,result)
