#!/usr/bin/env python3
"""Join decisions to an immutable recent.py inventory. Never infer completion by fuzzy match."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import os

ROOT = Path(__file__).resolve().parents[2]
LABEL = {'existing':'Already covered', 'added':'Implemented during review',
         'partial':'Partial implementation', 'held':'Needs a separate decision or input'}
FRESH_REVIEW = ('Keep the original files. Prepare a new draft from the intended audit, '
                'review its decisions and export to a new folder.')


def document(value):
    """Pin the exact file bytes on the CLI and the complete JSON value for in-memory callers."""
    if isinstance(value, bytes):
        data, raw = json.loads(value), value
    else:
        data, raw = value, json.dumps(value, sort_keys=True, allow_nan=False).encode()
    if not isinstance(data, dict):
        raise ValueError('Expected a JSON object')
    return data, sha256(raw).hexdigest()


def prepare(audit):
    """Pre-fill every observed domain and request a decision for each distinct proposal."""
    audit, digest = document(audit)
    draft = dict(auditSha256=digest, areas=[], decisions=[])
    for tree, stats in audit['trees'].items():
        tasks = set()
        for row in stats['solutions']:
            tasks.update(src['task'].split('.')[0] for src in row['sources'])
            if row['status'] == 'proposed':
                draft['decisions'].append([row['id'], '', row['repeat'], '', ''])
        for task in sorted(tasks):
            draft['areas'].append([tree, task, '', '', ''])
    return draft


def join(audit, review, root=ROOT):
    audit, inventory = document(audit)
    review, choices = document(review)
    if not review.get('auditSha256'):
        raise ValueError('Unpinned decision file. ' + FRESH_REVIEW)
    if review['auditSha256'] != inventory:
        raise ValueError('Audit differs from the draft. ' + FRESH_REVIEW)
    paths, decisions, subjects, descriptions = {}, {}, {}, {}
    def pin(name):
        source = Path(name)
        if (source.is_absolute() or not source.parts or '..' in source.parts or
                any((root / path).is_symlink() for path in (source,*source.parents))
                or not (root / source).is_file()):
            raise ValueError('Missing or unsafe reference ' + name)
        if name not in paths:
            paths[name] = sha256((root/source).read_bytes()).hexdigest()

    def required(*fields):
        if not all(isinstance(field,str) and field.strip() for field in fields):
            raise ValueError('Empty review field')

    for id_, state, title, reference, reason in review['decisions']:
        required(id_, state, title, reference, reason)
        if id_ in decisions or state not in LABEL:
            raise ValueError('Duplicate proposal or invalid disposition')
        pin(reference)
        decisions[id_] = dict(state=state, title=title, evidence=reference, reason=reason)
    for tree, prefixes, title, refs, scope in review['areas']:
        required(tree, prefixes, title, refs, scope)
        if title in descriptions:
            raise ValueError('Duplicate workstream')
        for ref in refs.split():
            pin(ref)
        descriptions[title] = dict(tree=tree, prefixes=prefixes.split(), refs=refs.split(), scope=scope,
                                  solutions=[])
        for prefix in prefixes.split():
            key = tree, prefix
            if key in subjects:
                raise ValueError('Ambiguous workstream')
            subjects[key] = title
    expected = set()
    for tree, stats in audit['trees'].items():
        for s in stats['solutions']:
            if s['status'] == 'proposed':
                expected.add(s['id'])
            for src in s['sources']:
                topic = tree,src['task'].split('.')[0]
                if topic not in subjects:
                    raise ValueError('Unreviewed branch ' + '.'.join(topic))
                bucket = descriptions[subjects[topic]]['solutions']
                if s['id'] not in bucket:
                    bucket.append(s['id'])
    if expected != decisions.keys():
        raise ValueError('Missing or stale decisions ' + str(sorted(expected ^ decisions.keys())))
    return dict(auditSha256=inventory, decisionsSha256=choices,
                areas=descriptions, proposals=decisions, evidence=paths,
                results=dict(Counter(d['state'] for d in decisions.values())))


def markdown(result, output, root=ROOT):
    def link(path):
        return '['+Path(path).name+']('+os.path.relpath(root/path,output)+')'
    yield '# Review by proposal and workstream\n'
    yield 'Only reviewed proposals are categorized below. Existing implementation notes remain contributor reports.'
    for key, label in LABEL.items():
        count = result['results'].get(key,0)
        yield f'\n## {label} ({count})\n'
        for id_, row in result['proposals'].items():
            if row['state'] == key:
                yield f"- **{row['title']}** · {row['reason']} {link(row['evidence'])} · {id_[:8]}"
    yield '\n## Workstream coverage\n'
    for name, area in result['areas'].items():
        refs = ' · '.join(link(f) for f in area['refs'])
        yield f"- **{name}** · {area['scope']} {refs}"


def recheck(audit, decisions, dest):
    prior = json.loads((dest/'review.json').read_bytes())
    if not isinstance(prior, dict) or not all(prior.get(k) for k in ('auditSha256', 'decisionsSha256')):
        raise ValueError('Legacy or unpinned review. Original inputs cannot be verified. ' + FRESH_REVIEW)
    if sha256(audit).hexdigest() != prior['auditSha256']:
        raise ValueError('Audit differs from the reviewed inventory. ' + FRESH_REVIEW)
    if sha256(decisions).hexdigest() != prior['decisionsSha256']:
        raise ValueError('Decisions differ from the reviewed input. ' + FRESH_REVIEW)
    result = join(audit, decisions)
    if result['evidence'] != prior['evidence']:
        old, new = prior['evidence'], result['evidence']
        moved = sorted(k for k in set(old) | set(new) if old.get(k) != new.get(k))
        raise ValueError('Evidence paths with new or missing hashes: ' + str(moved))
    if document(result)[1] != document(prior)[1]:
        raise ValueError('Saved review differs from checked decisions')
    if (dest/'review.md').read_bytes() != ('\n'.join(markdown(result, dest))+'\n').encode():
        raise ValueError('Rendered review differs from checked decisions')
    return result


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('inventory',type=Path)
    ap.add_argument('decisions',type=Path,nargs='?',help='Omit to prepare the decision template')
    ap.add_argument('output',type=Path,help='A new private output folder')
    ap.add_argument('--check',action='store_true',help='Recheck an existing review and its evidence, read only')
    args=ap.parse_args()
    try:
        dest=args.output.resolve()
        if (ROOT/'private').is_symlink() or not dest.is_relative_to(ROOT/'private'):
            raise ValueError('Use a private output folder')
        audit=args.inventory.read_bytes()
        decisions=args.decisions.read_bytes() if args.decisions else None
        if args.check:
            if not args.decisions:
                raise ValueError('Recheck requires the completed decision file')
            result=recheck(audit,decisions,dest)
            print('PASS audit, decisions, review and',len(result['evidence']),'evidence hashes')
            return
        result=join(audit,decisions) if args.decisions else prepare(audit)
        os.umask(0o077)
        dest.mkdir(parents=True,exist_ok=False)
        if not args.decisions:
            (dest/'review-input.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
            print('Prepared', len(result['decisions']), 'proposals for review')
            return
        (dest/'review.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
        (dest/'review.md').write_text('\n'.join(markdown(result,dest))+'\n')
        print(json.dumps(result['results']))
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as exc:
        ap.error(str(exc))


if __name__=='__main__':
    main()
