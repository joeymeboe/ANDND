"""Trusted GM operations on an ordered play journal. No model, chat or network calls."""
from copy import deepcopy
from secrets import randbelow

from .recall import Recall
from .state import combat_view, rebuild, sheet, deadlines
from .store import JournalError


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def _text(s):
    return isinstance(s, str) and bool(s.strip())


def _check_draw(draw):
    require(isinstance(draw, dict) and set(draw)=={'sides','dice','modifier','total'}, 'Invalid draw fields')
    sides, dice, mod = draw['sides'], draw['dice'], draw['modifier']
    require(type(sides) is int and 2 <= sides <= 1000000 and type(mod) is int
            and isinstance(dice, list) and 1 <= len(dice) <= 1000
            and all(type(d) is int and 1 <= d <= sides for d in dice)
            and type(draw['total']) is int and sum(dice) + mod == draw['total'], 'Invalid draw')


def _validate(events):
    require(events and events[0]['kind']=='opening', 'Missing opening')
    outstanding = {}
    for i, e in enumerate(events):
        k = e['kind']
        require((i==0) == (k=='opening') and k in ('opening','turn','roll','note'), 'Invalid event kind')
        require(_text(e['request']) and _text(e['actor']) and _text(e['inputs']), 'Missing request, actor or input')
        require(isinstance(e['narration'], str) and isinstance(e['draws'],list)
                and isinstance(e['rolls'],list), 'Invalid turn')
        for draw in e['draws']:
            _check_draw(draw)
        if k=='roll':
            require(i and e['tick']==events[i-1]['tick'] and len(e['draws'])==1 and
                    not any(e[field] for field in ('changes','memories','narration','rolls')), 'Invalid roll')
            outstanding[e['request']] = e
        elif k=='note':
            require(i and e['tick']==events[i-1]['tick'] and not e['narration'] and not e['draws']
                    and not e['rolls'] and (e['changes'] or e['memories']), 'Invalid correction')
        else:
            require(_text(e['narration']), 'Save the full response before narration')
            require(all(_text(r) for r in e['rolls']) and len(set(e['rolls']))==len(e['rolls'])
                    and set(e['rolls'])==outstanding.keys(), 'Link each pending roll once')
            outstanding.clear()
    return outstanding


def entry(**values):
    """Public input is explicit. Never forward raw entries to any player."""
    fields = {'kind','tick','request','actor','inputs','narration','changes','memories','draws','rolls','source'}
    require(not values.keys()-fields, 'Unexpected event fields')
    data = dict(kind='turn',actor='pc',narration='',changes={},memories=[],draws=[],rolls=[])
    data.update(values)
    require(all(k in data for k in ['tick','request','inputs']), 'Missing event fields')
    return data


class Story:
    """Rebuild from the authoritative events. No summaries are required for replay."""

    def __init__(self, events):
        self.events = events
        self.unresolved = _validate(events)
        self.state = rebuild(events)
        self.memory = Recall(events)
        for who in self.state['scene']['party'] + self.state['scene']['present']:
            require(who!='gm', 'GM cannot be a scene actor')
            self.memory.query(who, limit=0)
        self.head = events[-1]['seq']
        self.tick = events[-1]['tick']
        self.last = next(e for e in reversed(events) if e['kind'] in ('turn','opening'))
        self.by_request = {e['request']: e for e in events}

    def search(self, text, viewer='gm', limit=12, history=False):
        """Search the original strings, even if no one tagged that phrase."""
        require(_text(text) and type(limit) is int and limit>0, 'Specify a search and a positive limit')
        result = {'memories':self.memory.query(viewer,text=text,limit=limit,history=history)}
        if viewer in ('gm','pc'):
            hits = []
            for e in reversed(self.events):
                fields = ('inputs','narration') if viewer=='gm' else ('narration',)
                matched = {key:e[key] for key in fields if text.casefold() in e[key].casefold()}
                if matched:
                    if viewer=='gm':
                        matched.update(seq=e['seq'],tick=e['tick'])
                    hits.append(matched)
                    if len(hits)>=limit:
                        break
            result['transcript'] = hits
        return result

    def packet(self, viewer='gm', focus=(), limit=12):
        require(type(limit) is int and limit>0, 'Invalid result limit')
        s = self.state
        scene = s['scene']
        local = [scene['location'], *scene['present']]
        if viewer!='gm':
            result = {'memories':self.memory.query(viewer,focus=focus,limit=limit),
                      'open':self.memory.open(viewer)}
            if viewer=='pc':
                result.update(character=sheet(s),narration=self.last['narration'])
            visible = combat_view(s, viewer)
            if visible is not None:
                result['combat'] = visible
            return result

        tags = list(dict.fromkeys([*local,*focus]))
        people = list(dict.fromkeys([*scene['present'], *scene['party']]))
        # Store tags and place keys privately. NPC context never contains the GM scene.
        actors = {who:dict(state=s.get('npcs',{}).get(who,{}),
                           memories=self.memory.query(who,focus=focus,limit=5),
                           commitments=self.memory.open(who)) for who in people if who!='pc'}
        items = {k:v for k,v in s.get('items',{}).items()
                 if k in tags or v.get('holder') in (*people,*tags) or v.get('location') in tags}
        quests = {k:v for k,v in s.get('quests',{}).items()
                  if k in tags or v.get('status','open') in ('active','open','pending')}
        # The packet is an index and working set. "state" and "turn" return unabridged originals.
        def preview(value):
            return value if len(value)<=4000 else value[:1800]+' … [use turn for full text] … '+value[-1800:]
        result = dict(head=self.head, tick=self.tick, pending=s['pending'], pc=s['pc'], scene=scene,
                    places={k:v for k,v in s.get('places',{}).items() if k in tags},
                    actors=actors, items=items, quests=quests, clocks=deadlines(s,self.tick),
                    commitments=self.memory.open(), recall=self.memory.query(focus=tags,limit=limit),
                    pendingRolls=list(self.unresolved.values()),
                    last=dict(seq=self.last['seq'],inputs=preview(self.last['inputs']),
                              narration=preview(self.last['narration'])),
                    recent=[{'seq':e['seq'],'inputs':preview(e['inputs']),'narration':preview(e['narration'])}
                            for e in [x for x in self.events if x['kind'] in ('opening','turn')][-3:-1]],
                    otherStateKeys=sorted(set(s)-{'pc','scene','pending','npcs','items','places','quests','clocks','combat'}))
        if s.get('combat') is not None:
            result['combat'] = deepcopy(s['combat'])
        return result


def commit(journal, data, expected_head, *, importing=False):
    """Check the whole candidate transition before exposing its receipt."""
    e = entry(**deepcopy(data))
    require(e['kind'] in (('opening',) if importing else ('turn','note')), 'Wrong operation')
    events = journal.events()
    if any(old['request']==e['request'] for old in events):
        return journal.append(e, expected_head)  # compares every field including narration
    require(type(expected_head) is int and (not events or events[-1]['seq']==expected_head), 'Stale journal head')
    Story(events + [dict(e,seq=expected_head+1)])
    return journal.append(e, expected_head)


def roll(journal, expected_head, request, reason, count=1, sides=20, modifier=0):
    """A retry reuses the original random values, including after a process restart."""
    require(_text(reason) and type(count) is int and 1<=count<=1000 and type(sides) is int
            and 2<=sides<=1000000 and type(modifier) is int, 'Invalid roll specification')
    def prior_event(story):
        prior = story.by_request.get(request)
        if prior:
            require(prior['kind']=='roll' and reason==prior['inputs'], 'Roll request conflict')
            draw = prior['draws'][0]
            require((sides, count, modifier)==(draw['sides'],len(draw['dice']),draw['modifier']),
                    'Roll parameters changed')
        return prior

    story = Story(journal.events())
    prior = prior_event(story)
    if prior:
        return prior
    require(story.head==expected_head, 'Stale journal head')
    dice = [1+randbelow(sides) for _ in range(count)]
    draw = dict(sides=sides,dice=dice,modifier=modifier,total=sum(dice)+modifier)
    e = entry(kind='roll', request=request, actor='gm', inputs=reason, tick=story.tick, draws=[draw])
    try:
        return journal.append(e,expected_head)
    except JournalError:
        prior = prior_event(Story(journal.events()))
        if not prior:
            raise
        return prior
