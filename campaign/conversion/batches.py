"""Private reviewed mechanics. Publication is restricted to the disposable workspace."""
from hashlib import sha256
from functools import lru_cache
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

from . import compile as src

require = src.require
BANDS = dict(a=(1, 86), b=(87, 130), c=(131, 178), d=(179, 258))
SKILLS = {
    'str': {'Athletics'}, 'dex': {'Acrobatics', 'Stealth', 'Sleight of Hand'},
    'int': {'Arcana', 'History', 'Investigation', 'Nature', 'Religion'},
    'wis': {'Animal Handling', 'Insight', 'Medicine', 'Perception', 'Survival'},
    'cha': {'Deception', 'Intimidation', 'Performance', 'Persuasion'}
}
PARTIAL = {'Perception','Insight','Persuasion','Deception','Stealth','Investigation','Survival'}
KEY = re.compile(r'[a-z][a-z0-9]*(?:-[a-z0-9]+)*')
FORMAT = 'andnd.private.outcomes.2'


def fingerprint(data):
    return sha256(src.encoded(data)).hexdigest()


def token(value):
    return isinstance(value, str) and 2 <= len(value) <= 64 and KEY.fullmatch(value)


def sealed(directory, name):
    file, seal = directory/(name+'.json'), directory/(name+'.sha256')
    src.ensure_private(file)
    src.ensure_private(seal)
    blob = file.read_bytes()
    pin = sha256(blob).hexdigest()
    require(seal.read_text().strip() == pin)
    return pin, json.loads(blob, object_pairs_hook=src.unique)


def read_reviews():
    src.ensure_private(src.PRIVATE, True)
    batches = {}
    for name in BANDS:
        directory = src.PRIVATE/name
        src.ensure_private(directory, True)
        src.ensure_private(directory/'inspection', True)
        pin, review = sealed(directory, 'review')
        _, conditions = sealed(directory, 'conditions')
        require(conditions['review'] == pin)
        batches[name] = (review, conditions)
    return batches


@lru_cache(maxsize=1)
def _authority():
    blob = (src.STAGE/'queue/review-queue.json').read_bytes()
    require(sha256(blob).hexdigest() == src.BASE)
    return json.loads(blob,object_pairs_hook=src.unique)


def verify_inputs():
    from pypdf import PdfReader
    pilot, queue, prior = src.intake()
    src.compile_reviews(pilot, queue, prior)
    batches = read_reviews()
    anchor = src.PRIVATE/'batch-basis.sha256'
    src.ensure_private(anchor)
    require(anchor.read_text().strip() == fingerprint([src.BASE, pilot, batches]))
    loc = Path(src.read(src.SOURCE/'manifest.json')['sources'][0]['locator'])
    require(src.digest(loc) == queue['source'])
    reader = PdfReader(loc)
    pages = {}
    for review, _ in batches.values():
        for row in review['rows']:
            n = row['pdf']
            require(type(n) is int and 1 <= n <= len(reader.pages))
            pages[n] = reader.pages[n-1].extract_text().replace('\xad\n', '').replace('\xad','')
    return pilot, queue, pages, batches


def cue_for(spec, requirements):
    kind, ability = spec['kind'], spec['ability']
    if kind in ('skill','passive'):
        skill = spec['skill']
        require(skill in SKILLS.get(ability, set()))
    if kind == 'skill':
        family = 'check.bounded' if skill in PARTIAL else 'check.other'
    else:
        family = {'passive':'check.passive', 'ability':'check.ability','save':'check.save'}[kind]
    require(family in requirements)
    require(kind == 'passive' or 'check.difficulty' in requirements)
    return src.check_cue(spec)


def check_gates(gate, key):
    require(set(gate) == {'id','all'} and gate['id'] == key)
    checks = gate['all']
    require(type(checks) is list and 1 <= len(checks) <= 8)
    seen = set()
    for p in checks:
        require(set(p) == {'subject','key','is'} and type(p['is']) is bool)
        require(token(p['key']) and p['subject'] in ('actor','scene'))
        pair = p['subject'], p['key']
        require(pair not in seen)
        seen.add(pair)
    return checks


def compile_batch(pilot, queue, pages, batches):
    require(queue == _authority())
    require(set(batches) == set(BANDS))
    occupied = {r['pdf'] for r in pilot['rows']}
    triggers = {r['trigger'] for r in pilot['rows']}
    ids = {r['id'] for r in pilot['rows']}
    facts, items = set(), []
    for name, (low, high) in BANDS.items():
        book, conditions = batches[name]
        require(set(book) == {'format','id','rows'} and set(conditions) == {'format','id','review','gates'})
        for obj, field, version in [(book,'rows',2), (conditions,'gates',1)]:
            require(type(obj['format']) is int and obj['format'] == version and obj['id'] == name)
            require(type(obj[field]) is list and 1 <= len(obj[field]) <= 32)
        for i, (r, gate) in enumerate(zip(book['rows'], conditions['gates'], strict=True), 1):
            require(set(r) == {'id','pdf','pageHash','offset','cue','stripHash','check','trigger','limit','onPass','onFail'})
            key, trigger, n = r['id'], r['trigger'], r['pdf']
            require(key == f'{name}{i:02d}' and key not in ids)
            require(token(trigger) and trigger not in triggers)
            require(type(n) is int and low <= n <= high and n not in occupied)
            require(isinstance(r['limit'], str) and len(r['limit'].strip()) >= 32)
            ids.add(key)
            triggers.add(trigger)
            occupied.add(n)
            page = queue['pages'][f'u.pdf{n:03}']
            require(page['pdf'] == n and page['active'] is False and page['approved'] is False)
            require(page['authority'] == 'review-only')
            require(sha256(pages[n].encode()).hexdigest() == page['pageText'] == r['pageHash'])
            strip = src.PRIVATE/name/'inspection'/(key+'.png')
            src.ensure_private(strip)
            require(src.digest(strip) == r['stripHash'])
            offset, cue = r['offset'], cue_for(r['check'], page['requirements'])
            normalized = ' '.join(pages[n].split())
            require(type(offset) is int and offset >= 0 and cue == r['cue'])
            require(normalized.startswith(cue, offset))
            end = offset+len(cue)
            require(not normalized[end:end+1].isalnum() and not (offset and normalized[offset-1].isalnum()))
            for fact in [r['onPass']] + ([] if r['onFail'] is None else [r['onFail']]):
                require(set(fact) == {'audience','fact'} and fact['audience'] in ('actor','present'))
                label = fact['fact']
                require(token(label) and label.startswith(name+'-') and label not in facts)
                facts.add(label)
            items.append({k:r[k] for k in ('id','trigger','check','onPass','onFail')} |
                         {'all': check_gates(gate, key), 'proof':fingerprint([queue['source'],r,gate])})
    require(len(items) >= 16)
    # Verify independent review identity even for valid replacements of a fact or predicate.
    anchor = src.PRIVATE/'batch-basis.sha256'
    src.ensure_private(anchor)
    basis = fingerprint([src.BASE, pilot, batches])
    require(basis == anchor.read_text().strip())
    require(src.encoded(batches) == src.encoded(read_reviews()))
    # A separately reviewed observation can be deliberately recounted. A
    # pair is a continuity exercise only. Neither visit authorizes the other.
    pin, links = sealed(src.PRIVATE,'links')
    require(set(links) == {'format','basis','observations','pairs','trained'})
    require(type(links['format']) is int and links['format'] == 1 and links['basis'] == basis)
    permitted = links['observations']
    require(type(permitted) is list and len(permitted) == len(set(permitted)) == 3)
    cases = {item['id']: item for item in items}
    require(type(links['trained']) is list and len(links['trained']) == 1)
    tool = cases[links['trained'][0]]
    require(tool['check']['kind']=='ability')
    require(sum(p['subject']=='actor' and p['is'] for p in tool['all'])>=2)
    for key in permitted:
        item = cases[key]
        require(item['onPass']['audience'] == 'actor' and item['onFail'] is None)
        require(item['check']['kind'] != 'save')
    require(type(links['pairs']) is list and len(links['pairs']) == 2)
    require(all(type(p) is list and len(p) == 2 for p in links['pairs']))
    require(len({frozenset(p) for p in links['pairs']}) == 2)
    for first, second in links['pairs']:
        require(first in cases and second in cases and first != second)
    authority = src.PRIVATE/'trial-basis.sha256'
    src.ensure_private(authority)
    trial_basis = fingerprint([basis,pin])
    require(trial_basis == authority.read_text().strip())
    return {'format':FORMAT, 'scope':'disposable-only', 'basis':trial_basis,
            'reportable':permitted, 'trained':links['trained'], 'items':items}


def validate_export(raw, inputs):
    require(src.digest(src.STAGE/'queue/review-queue.json') == src.BASE)
    expected = src.encoded(compile_batch(*inputs))
    require(raw == expected)
    return sha256(expected).hexdigest()


def _write(name, raw):
    require(name in ('outcomes.json','outcome-trials.json'))
    src.ensure_private(src.PRIVATE, True)
    final = src.PRIVATE/name
    if final.exists() or final.is_symlink():
        src.ensure_private(final)
    with NamedTemporaryFile(dir=src.PRIVATE,delete=False) as temp:
        try:
            temp.write(raw)
            temp.flush()
            os.fsync(temp.fileno())
            os.replace(temp.name,final)
        finally:
            Path(temp.name).unlink(missing_ok=True)


def publish_export(raw, inputs):
    head = validate_export(raw, inputs)
    _write('outcomes.json',raw)
    return head


def build():
    inputs = verify_inputs()
    batch = compile_batch(*inputs)
    publish_export(src.encoded(batch), inputs)
    return len(batch['items'])


if __name__ == '__main__':
    try:
        print('PASS',build(),'additional verified decisions across four private batches. Zero promotions.')
    except Exception:
        raise SystemExit('FAIL private verification. Recheck inputs before proceeding.') from None
