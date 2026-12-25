"""Index the existing local eleven-page extraction. Print only aggregate results."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import re
import sys

BASE = Path(__file__).resolve().parents[1] / 'private' / 'player-content'
TRACE = BASE / 'pugilist-35-source-trace.json'
PAGES = 'e8833e3fbbccd712660565d435f3060e82f26ab44cb643e5e28801e0aafd2049'
PACK = '7d6d83c6126c720ef2ae2f8b2732bdf8f5c939c9a96524e06748c13a052a9acc'


def check(value):
    if not value:
        raise ValueError('review source index')


def inventory():
    raw = [(BASE / f'p{n:02}.txt').read_bytes() for n in range(1, 12)]
    check(hashlib.sha256(b'\0'.join(raw)).hexdigest() == PAGES)
    source = {n: page.decode().splitlines() for n, page in enumerate(raw, 1)}
    data = (BASE / 'Pugilist-3.5.json').read_bytes()
    check(hashlib.sha256(data).hexdigest() == PACK)
    pack = json.loads(data)
    cls, club = pack['options']
    result = dict(edition=pack['edition'], revision=pack['revision'], sourceHash=pack['digest'],
                  extractionHash=PAGES, packHash=PACK, release='0.25', activeLevels=[5, 6],
                  legend={'lines': 'Inclusive, one-based pNN.txt coordinates. Headings stay private.',
                          'trial': 'Enabled for the current unarmed build only. Earlier levels are unavailable.',
                          'partial': 'An explicit part is available. See limit for the missing pieces.',
                          'unsupported': 'No selectable implementation. Never use a preset class as a substitute.',
                          'signals': 'Search aids only. Verify timing, cost and exceptions at the source before coding.',
                          'checks': 'tests/production-source-eligibility.cjs plus tests/pugilist.cjs',
                          'handoff': '01 creator, 02 calculations, 03 combat, 04 equipment, 05 progression'},
                  progression=[], rows=[], sideMaterial=[])
    rows = result['rows']

    def text(page, first, last):
        check(1 <= first <= last <= len(source[page]))
        return ' '.join(s.strip() for s in source[page][first-1:last]).replace('T wo', 'Two')

    def entry(key, page, first, last, level, status, limit, owners, parent='base',
              heading=None, increments=None, evidence=None):
        body = text(page, first, last)
        if heading is None:
            heading = text(page, first, first)
        watch = ['moxie', 'rest', 'bonus action', 'reaction', 'attack', 'skill', 'proficiency',
                 'temporary', 'save', 'saving throw', 'check', 'exhaustion', 'advantage',
                 'disadvantage', 'speed', 'feet', 'armor', 'weapon', 'grapple', 'shove',
                 'magic', 'damage', 'hit points', 'prone', 'unconscious', 'companion']
        cue = [w for w in watch if w in body.lower()]
        costs = re.findall(r'(\d+)\s+moxie\s+points?', body.lower())
        row = dict(id=key, title=heading, page=page, lines=[first, last], requires=parent,
                   firstLevel=level, status=status, limit=limit, owners=owners.split(),
                   signals=cue, explicitMoxieAmounts=[int(x) for x in costs])
        if increments:
            row['alsoAt'] = increments
        if evidence:
            row['proof'] = evidence
        if level:
            row['eligibleExample'] = ('verified-trial' if level in (5, 6) and status != 'unsupported'
                                      else 'open')
            row['previousLevel'] = ('none' if level == 1 else 'trial-boundary-only' if level == 5
                                    and status != 'unsupported' else 'verified-trial' if level == 6
                                    and status != 'unsupported' else 'open')
        rows.append(row)

    caps = [77, 78, 79, 81, 84, 86, 88, 90, 92, 93, 95, 96, 98, 99, 100, 101, 103, 104, 105, 107, 109]
    for level, (first, end) in enumerate(zip(caps, caps[1:]), 1):
        numbers = re.match(r'(\d+)(?:st|nd|rd|th) \+(\d+) 1d(\d+) (—|\d+)', text(2, first, end-1))
        check(numbers)
        row = [int(x) if x != '—' else 0 for x in numbers.groups()]
        check(row[0] == level and row == cls['progression'][level-1])
        result['progression'].append(dict(page=2, lines=[first, end-1], level=level,
            proficiency=row[1], die=row[2], points=row[3],
            gate='start' if level == 5 else 'award required' if level == 6 else 'table only'))

    for key, first, last, status, note, owner in [
        ('health', 32, 36, 'trial', 'Fixed gains, d8, Constitution, no rolled advancement.', '02 05'),
        ('armor', 38, 38, 'partial', 'Fixed light armor. No general proficiency resolver for other armor.', '01 04'),
        ('weapons', 39, 40, 'unsupported', 'No additional weapon proficiencies or selections.', '01 04'),
        ('tools', 41, 42, 'unsupported', 'No training choice.', '01 04'),
        ('saves', 43, 43, 'trial', 'Strength and Constitution only.', '01 02'),
        ('skills', 44, 46, 'trial', 'Two distinct skills after removing background overlaps.', '01 02'),
        ('start-armor', 50, 50, 'partial', 'Fixed leather armor. No starting equipment picker.', '01 04'),
        ('start-pack', 51, 51, 'partial', 'Fixed explorer bundle. No starting bundle picker.', '01 04'),
        ('start-tool', 52, 53, 'partial', 'Fixed tools. No starting tool picker or full tool checks.', '01 04'),
        ('unarmed', 54, 70, 'partial', 'Unarmed only. Bundle includes the scaling die and conditional bonus strike or grapple.', '02 03 04')]:
        entry(key, 2, first, last, 1, status, note, owner, heading=key,
              evidence='profile' if status != 'unsupported' else None)
    base = [
        (3, 1, 'trial', 'Armor Class 12 plus Constitution with fixed light armor and no shield.', '02 04'),
        (7, 2, 'trial', 'Points cap by level. Short or long rest restores the pool.', '02 03 05'),
        (21, 2, 'trial', 'Bonus action and one point. Die plus level plus Constitution gives temporary HP.', '03 05'),
        (26, 2, 'trial', 'Immediate bonus after attacking. One point for two attempts.', '03'),
        (30, 2, 'partial', 'One point and bonus action. Dash and shove prone only.', '03'),
        (33, 2, 'unsupported', 'Urban downtime and route knowledge unavailable.', '02 05'),
        (41, 3, 'partial', 'Reaction below or at half HP from supported hits. Short or long rest restores it. Other damage sources need review.', '03 05'),
        (48, 3, 'partial', 'One fixed club. Missing a general club picker and later grants.', '01 03 05'),
        (55, 4, 'unsupported', 'Preset scores only. No free assignment at any listed increase.', '01 02 05'),
        (61, 4, 'partial', 'Bonus action for ten rounds. Expiry adds fatigue. Repeat use and general exhaustion rules remain open.', '02 03 05'),
        (67, 5, 'trial', 'Two ordinary attacks per Attack action. No third attack.', '03'),
        (70, 5, 'partial', 'Unarmed mode only. Must start without disadvantage. Other weapons remain unavailable.', '03 04'),
        (78, 6, 'partial', 'Unarmed magical flag. Synthetic target only for resistance. Immunity and additional loadouts remain open.', '02 03 04'),
        (82, 7), (84, 7), (88, 9), (95, 10), (101, 13)]
    for page, table in [(3, base), (4, [(3, 14), (8, 15), (14, 18), (20, 20)])]:
        for i, (start, level, *spec) in enumerate(table):
            last = table[i+1][0]-1 if i+1 < len(table) else (106 if page == 3 else 25)
            moxie = page == 3 and start in (21, 26, 30)
            check(re.search(rf'\b{level}(?:st|nd|rd|th) ', text(page, 8 if moxie else start+1, last)))
            status, limit, owners = spec or ('unsupported', 'Outside trial. No resolver or earlier-level pair.', '02 03 05')
            repeat = {48: [6, 11, 17], 55: [8, 12, 16, 19]}.get(start)
            entry(f'core-{page}-{start}', page, start, last, level, status, limit, owners,
                  parent='core-3-7' if moxie else 'base',
                  increments=repeat, evidence='trial' if status != 'unsupported' else None)

    # Topic intervals split by printed page. Multiple rows at one class level
    # are independent grants. Named subchoices get their own unresolved rows.
    clubs = [
        (4, 34, [(4, 44, 48, 3), (4, 49, 67, 3), (4, 68, 79, 6), (4, 80, 83, 11), (4, 84, 98, 17)]),
        (4, 99, [(4, 108, 112, 3), (4, 113, 119, 3), (5, 3, 10, 6), (5, 11, 28, 11), (5, 29, 34, 17)]),
        (5, 35, [(5, 41, 45, 3), (5, 46, 68, 3), (5, 69, 80, 3), (5, 81, 84, 6), (5, 85, 89, 6),
                 (5, 90, 94, 11), (5, 95, 100, 17)]),
        (5, 101, [(5, 110, 119, 3), (6, 3, 19, 3), (6, 20, 25, 6), (6, 26, 38, 11), (6, 39, 59, 17)]),
        (6, 60, [(6, 65, 68, 3), (6, 69, 82, 3), (6, 83, 102, 6), (6, 103, 110, 11), (6, 111, 125, 17)]),
        (7, 3, [(7, 9, 23, 3), (7, 24, 31, 6), (7, 32, 36, 11), (7, 37, 43, 17)]),
        (7, 44, [(7, 50, 59, 3), (7, 60, 66, 6), (7, 67, 71, 11), (7, 72, 79, 17)])]
    result['clubs'] = []
    for idx, (page, start, grants) in enumerate(clubs, 1):
        key = f'club-{idx}'
        title = text(page, start, start)
        enabled = idx == 7
        if enabled:
            check(title == club['name'] and club['parent'] == cls['id'])
        check({item[3] for item in grants} == {3, 6, 11, 17})
        result['clubs'].append(dict(id=key, page=page, start=start, title=title,
                                    enabled=enabled, requires='core-3-48', firstLevel=3))
        for p, a, b, level in grants:
            check(re.search(rf'\b{level}(?:st|nd|rd|th) ', text(p, a+1, b)))
            use = enabled and level <= 6
            why = ('Reaction, 2 points. Reduce eligible melee damage by d10 plus Strength plus level. Optional strike if fully blocked.'
                   if use and level == 3 else
                   'Both bonus strikes must hit the same surviving foe. Spend 1 more point. A hit also leaves the target prone.'
                   if use else 'Not in the selected club.' if not enabled else 'Outside the level range.')
            entry(f'{key}-{p}-{a}', p, a, b, level, 'trial' if use else 'unsupported', why,
                  '01 02 03 05', parent=key, evidence='trial' if use else None)
    for p, parent, level, starts in [(5, 'club-2-5-11', 11, [18,20,21,25,26,29]),
                                    (5, 'club-3-5-69', 3, [73,76,79,81]),
                                    (6, 'club-4-6-3', 3, [9,12,15,18]),
                                    (6, 'club-5-6-83', 6, [88,93,98,103]),
                                    (7, 'club-6-7-9', 3, [12,16,20,24])]:
        for first, end in zip(starts, starts[1:]):
            heading = 'bullet' if p == 5 and first < 29 or p == 6 and first < 18 else text(p, first, first).split('.')[0]
            entry(f'option-{p}-{first}', p, first, end-1, level, 'unsupported',
                  'Requires unimplemented parent option.', '01 02 03 05', parent=parent, heading=heading)

    # Side matter is indexed separately. Item variants stay with their owner.
    side = result['sideMaterial']
    def side_row(kind, page, first, last, title=None):
        side.append(dict(kind=kind, page=page, lines=[first, last], title=title or text(page, first, first),
                         status='reference' if kind in ('credit', 'flavor') else 'unsupported'))
    for p, first, last in [(1,3,119), (2,3,29), (2,109,122)]:
        side_row('flavor', p, first, last)
    side_row('multiclass', 7, 80, 83)
    side[-1].update(prerequisites=[dict(page=7, lines=[106,108], minimum={'str':13, 'con':13})],
                    training=[7,109,111])
    side_row('equipment', 7, 84, 102)
    for n in range(103,106):
        side_row('stock', 7, n, n, 'table row')
    for p, edges in [(8, [7,34,44,60,66,79,87,91,103,116]), (9, [3,8,17,25,30,41,53,66,83,96,106,114]),
                     (10, [3,11,24,33,47])]:
        for first, end in zip(edges, edges[1:]):
            side_row('magic item', p, first, end-1)
            side[-1]['attunementMentioned'] = 'attunement' in text(p, first, end-1).lower()
    for p, first, last in [(10,50,68), (10,69,93), (11,21,43)]:
        side_row('NPC', p, first, last)
    side_row('credit', 11, 3, 20, 'credits and notices')
    keys = {'base'} | {c['id'] for c in result['clubs']} | {r['id'] for r in rows}
    check(len(keys) == len(rows)+8 and all(r['requires'] in keys for r in rows))
    for step in result['progression']:
        step['grants'] = [r['id'] for r in rows if step['level'] in [r['firstLevel'], *r.get('alsoAt', [])]]
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--write-private', action='store_true')
    args = parser.parse_args()
    trace = inventory()
    data = json.dumps(trace, ensure_ascii=False, indent=2).encode() + b'\n'
    if args.write_private and not TRACE.exists():
        with TRACE.open('xb') as out:
            TRACE.chmod(0o600)
            out.write(data)
    check(TRACE.read_bytes() == data and TRACE.stat().st_mode & 0o077 == 0)
    rows = trace['rows']
    print('PASS 11 extracted pages bound to the existing reviewed class pack. All 20 numeric rows match.')
    print('Class rows', len(rows), 'including', sum(r['id'].startswith('option-') for r in rows), 'nested options.',
          dict(collections.Counter(r['status'] for r in rows)))
    print('Clubs', len(trace['clubs']), 'with', sum(c['enabled'] for c in trace['clubs']), 'fixed trial selection.')
    print('Outside class rows', dict(collections.Counter(r['kind'] for r in trace['sideMaterial'])))
    print('PASS private index matches reconstruction. Trial counts refer only to levels 5 and 6.')


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        # Never print a parser error that could include a source line or a private path.
        tb = exc.__traceback__
        while tb.tb_next and tb.tb_next.tb_frame.f_code.co_name != 'check':
            tb = tb.tb_next
        print('FAIL local trace check at script line', tb.tb_lineno, file=sys.stderr)
        raise SystemExit(1)

