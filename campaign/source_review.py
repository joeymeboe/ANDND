"""Reconcile a reviewed single-volume source with its independent reading logs.

Accept only trusted local preparation folders. Never invoke this module on a
player import. It knows nothing about save locations or live play and performs
no writes. The caller decides where a private audit may be retained.
"""
from collections import Counter, defaultdict
import csv
import hashlib
import json
from pathlib import Path


def require(ok, why):
    if not ok:
        raise ValueError(why)


def digest(file):
    h = hashlib.sha256()
    with Path(file).open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def read_json(file):
    def unique(pairs):
        result = {}
        for k, v in pairs:
            require(k not in result, 'duplicate JSON key')
            result[k] = v
        return result
    with Path(file).open(encoding='utf-8') as f:
        return json.load(f, object_pairs_hook=unique)


def table(file):
    with Path(file).open(encoding='utf-8', newline='') as f:
        reader = csv.DictReader(f, delimiter='\t')
        require(reader.fieldnames and len(set(reader.fieldnames)) == len(reader.fieldnames),
                'invalid tabular headings')
        rows = list(reader)
    require(all(None not in row and None not in row.values() for row in rows),
            'wrong column count')
    return rows


def index(rows, key):
    result = {row[key]: row for row in rows}
    require(len(result) == len(rows) and all(result), 'missing or repeated identity')
    return result


def links(records, references):
    """Check direct and reverse dependency sets against an independent log."""
    refs = index(references, 'id')
    require(records.keys() == refs.keys(), 'incomplete reference log')
    reverse = defaultdict(set)
    for k, r in records.items():
        declared = set(r['refs'])
        require(len(declared) == len(r['refs']) and declared <= records.keys(), 'bad outgoing references')
        for v in declared:
            reverse[v].add(k)
        row = refs[k]
        require(row['kind'] == r['kind'] and row['basis'] == r['basis']
                and set(row['units'].split()) == set(r['evidence'])
                and set(row['refers_to'].split()) == declared, 'source or link mismatch')
    require(all(reverse[k] == set(row['used_by'].split()) for k, row in refs.items()),
            'stale reverse references')
    return {k: sorted(reverse[k]) for k in sorted(records)}


def reconcile(folder):
    folder = Path(folder)
    manifest = read_json(folder / 'manifest.json')
    package = read_json(folder / 'package.json')
    checkpoint = read_json(folder / 'checkpoint.json')
    baseline = read_json(folder / 'pilot/baseline.json')
    require(all(package[key] == manifest[key] == checkpoint[key] for key in ('campaign', 'revision')),
            'preparation revision disagreement')
    require(len(package['sources']) == 1 and manifest['sources'] == package['sources'],
            'scope changed')
    source, = package['sources']
    require(source['enabled'] is True and source['layer'] == 'base', 'inactive source')
    fingerprint = digest(source['locator'])
    require(fingerprint == baseline['book'] == source['fingerprint'] == checkpoint['source'],
            'primary source changed')
    base = manifest['baseline']
    sequence = [n for part in base['pageSequence'] for n in range(part['first'], part['last'] + 1)]
    require(sequence == list(range(1, base['pages'] + 1)) and len(sequence) == baseline['pageCount'],
            'reading sequence gap')
    pages = index(table(folder / 'page-baseline.tsv'), 'unit')
    read = index(table(folder / 'reading/pages.tsv'), 'unit')
    units = index(package['units'], 'id')
    records = index(package['records'], 'id')
    require(units.keys() == pages.keys() == read.keys() == set(checkpoint['orientation'])
            and len(units) == len(sequence), 'missing physical page')
    ordered = sorted(units, key=lambda u: int(pages[u]['pdf']))
    output = []
    for n, unit in zip(sequence, ordered):
        p, r, u = pages[unit], read[unit], units[unit]
        require(int(p['pdf']) == int(r['pdf']) == n and p['source'] == u['source'] == source['id'],
                'locator mismatch')
        require(r['method'] in ('image', 'text', 'both') and r['observation'].strip(), 'unread unit')
        if int(p['text_characters']) <= 100 or p['contents_visual']:
            require(r['method'] in ('both', 'image'), 'missing visual inspection')
        require(u['reason'].strip() and u['status'] == r['pilot_status']
                and u['status'] in ('excluded', 'reviewed', 'blocked'), 'no unit decision')
        output.append(dict(unit=unit, pdf=n, section=p['section'], method=r['method'],
                           pilot=u['status'], reason=u['reason'], review=r['review_note']))
    reviewed = {u for u in units if units[u]['status'] == 'reviewed'}
    require(reviewed == set(checkpoint['reviewed']) == {s for r in records.values() for s in r['evidence']},
            'evidence scope changed')
    require(all(r['access'] == 'gm' and r['evidence'] for r in records.values()),
            'unreviewed or player-exposed preparation row')
    reverse = links(records, table(folder / 'references.tsv'))
    inventory = table(folder / 'inventory.tsv')
    pages_logged = index([x for x in inventory if x['kind'] == 'page'], 'unit')
    require(pages_logged.keys() == units.keys(), 'inventory coverage')
    mentions = table(folder / 'pilot/mentions.tsv')
    mentions_logged, keys = [], []
    for x in inventory:
        require(x['unit'] in units and x['source'] == source['id'] and x['observed'],
                'unmapped inventory observation')
        if x['kind'] == 'page':
            require(x['disposition'] == units[x['unit']]['status'] and x['target'] == x['unit'],
                    'inventory status differs')
            continue
        require(x['kind'] in ('map-key','area','repeated-key','S','T','X','decision','mention'),
                'unknown observation category')
        if x['disposition'] == 'linked':
            require(x['target'] and set(x['target'].split()) <= records.keys(), 'missing link')
        else:
            require(x['kind'] == 'mention' and x['disposition'] == 'excluded' and not x['target']
                    and x['locator'].strip(), 'unexplained exclusion')
        if x['kind'] == 'map-key':
            place = records[x['target']]
            require(place['kind'] == 'place' and place['data']['key'] == x['observed']
                    and place['data']['level'] == x['locator'], 'wrong map key context')
            keys.append((x['locator'], x['observed']))
        if x['kind'] == 'mention':
            mentions_logged.append((x['unit'], x['locator'], x['observed'], x['target'] or '-'))
    require(Counter(keys) == Counter((level, k) for level, group in baseline['levels'].items() for k in group),
            'lost or duplicate map key')
    expected = [(r['unit'], r['section'] + ' · ' + r['context'], r['name'], r['candidates']) for r in mentions]
    require(Counter(expected) == Counter(mentions_logged) and len(set(expected)) == len(expected),
            'mention context discrepancy')
    issue_rows = index(package['issues'], 'id')
    require(all(r['reason'] and r['disposition'] in ('resolved', 'limited', 'excluded', 'blocked')
                for r in issue_rows.values()), 'missing issue disposition')
    require(set(checkpoint['open']) == {k for k,x in issue_rows.items() if x['disposition']!='resolved'},
            'issue discrepancy')
    aliases = [dict(m, candidates=m['candidates'].split()) for m in mentions if m['candidates'] != '-']
    require(aliases == checkpoint['aliases'], 'alias discrepancy')
    illustrations = table(folder / 'illustrations.tsv')
    metrics = dict(physical=len(output), notes=sum(p['review'] != '-' for p in output),
                   sparse=sum(int(p['text_characters'])<=100 for p in pages.values()),
                   reviewed=len(reviewed), excluded=sum(u['status']=='excluded' for u in units.values()),
                   blocked=sum(u['status']=='blocked' for u in units.values()),
                   records=len(records), edges=sum(map(len,reverse.values())),
                   directedRoutes=sum(1+int(r['data']['twoWay']) for r in records.values() if r['kind']=='route'),
                   observations=len(inventory), keys=len(keys), mentions=len(mentions), linkedMentions=len(aliases),
                   illustrations=len(illustrations), issues=len(issue_rows))
    return dict(format=1, revision=package['revision'], fingerprint=fingerprint, coverage=output,
                recordOwners=reverse, issueRegister=issue_rows, metrics=metrics,
                issuesByDecision=Counter(x['disposition'] for x in issue_rows.values()),
                observations=Counter(x['kind'] for x in inventory),
                imageCoverage=Counter(x['type'] for x in illustrations))
