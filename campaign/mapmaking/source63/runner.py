"""Compose offline source evidence without granting travel or play permissions."""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import tempfile
import time
import uuid

from . import callouts, detect, extract, match, reconcile

FORMAT = 'andnd.map-sources.native.1'
_SUFFIXES = {'.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff', '.pdf', '.txt', '.md'}


def _bytes(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()


def _hash(value):
    return hashlib.sha256(_bytes(value)).hexdigest()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def _write(path, data):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(_bytes(data) + b'\n')
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


def _fingerprint():
    files = sorted(Path(__file__).parent.glob('*.py'))
    return _hash(dict(method=FORMAT, code={p.name:digest(p) for p in files}))


def _validate(page):
    w, h = page['width'], page['height']
    if not (w > 0 and h > 0 and page['page'] >= 1):
        raise ValueError('invalid page')
    panels = {p['id'] for p in page['panels']}
    if len(panels) != len(page['panels']):
        raise ValueError('repeated panel')
    for kind in ('labels', 'panels', 'captions', 'legends'):
        for item in page[kind]:
            l,t,r,b = item['box']
            if not (0 <= l < r <= w and 0 <= t < b <= h):
                raise ValueError('invalid region')
            if kind == 'labels':
                if item['panel'] not in panels or not 0 <= item['confidence'] <= 1:
                    raise ValueError('unbound label')


def _read(cache, token, doc):
    record = json.loads((cache / 'record.json').read_bytes())
    pages = record['pages']
    if record['seal'] != _hash([token, pages]) or not pages:
        raise ValueError('invalid cached pages')
    for p in pages:
        if p['doc'] != doc:
            raise ValueError('stale document')
        if p['image'] or p['method'] != FORMAT:
            raise ValueError('not native evidence')
        _validate(p)
    return pages


def _prepare(path, source, output, engine):
    doc = source['doc']
    token = _hash([FORMAT, engine, doc, source['sha256'], source['type']])
    cache = output / 'cache' / token
    try:
        pages = _read(cache, token, doc)
        reused = True
    except (OSError, ValueError, KeyError, TypeError):
        reused = False
        cache.parent.mkdir(mode=0o700, exist_ok=True)
        stage = Path(tempfile.mkdtemp(dir=cache.parent))
        try:
            pages = list(extract.extract(path, doc, stage))
            if not pages or len({p['page'] for p in pages}) != len(pages):
                raise ValueError('missing or repeated pages')
            for page in pages:
                if page['doc'] != doc:
                    raise ValueError('wrong document')
                page.update(detect.detect(page), method=FORMAT, semantic=[], layout=[])
                page['sourceLines'] = list(page['lines'])
                if page['segments'] and page['lines']:
                    callouts.annotate(page)
                page['id'] = f"{doc}p{page['page']}"
                page['sourceSHA'] = source['sha256']
                if page.get('textRecovery'):
                    page['diagnostics'].append(page['textRecovery'])
                _validate(page)
                if page['image']:
                    img = Path(page['image']).resolve()
                    img.relative_to(stage)
                    page['raster'] = digest(img)
                    img.unlink()
                    page['image'] = None
                page['pageSHA'] = _hash([source['sha256'], page['page'], page['sourceLines'],
                                         page['segments'], page.get('raster')])
            if digest(path) != source['sha256']:
                raise ValueError('input changed during read')
            _write(stage / 'record.json', {'pages': pages, 'seal': _hash([token,pages])})
            if cache.exists():
                # Quarantine a stale cache. Neither the original nor any result is rewritten.
                cache.rename(cache.with_name(token + '.stale-' + uuid.uuid4().hex))
            stage.rename(cache)
        finally:
            if stage.exists():
                shutil.rmtree(stage)
    for page in pages:
        page['priority'] = source['priority']
    return pages, token, reused


def _feedback(request, fingerprint, pages):
    if request is None:
        return []
    if request.get('sourceSet') != fingerprint or not isinstance(request.get('exclude'), list):
        raise ValueError('feedback requires a matching sourceSet and exclude list')
    for item in request['exclude']:
        if set(item) != {'doc','page','panel','key','reason'} or not str(item['reason']).strip():
            raise ValueError('invalid exclusion')
        if not any((p['doc'], p['page'], panel['id']) == (item['doc'],item['page'],item['panel'])
                   for p in pages for panel in p['panels']):
            raise ValueError('unrecognized feedback panel')
    return request['exclude']


def _summary(page):
    return dict(lines=page['sourceLines'], **{k:page.get(k) for k in ('id','sourceSHA','pageSHA','method','segments','doc','page','width','height','image','raster','panels','labels',
                                    'legends','captions','layout','semantic','conventions',
                                    'recovery','diagnostics','textRecovery','independent')})


def _check_links(result, pages):
    seen = {(p['doc'],p['page']):p for p in pages}
    for loc in result['locations']:
        p = seen[(loc['doc'], loc['page'])]
        desc = loc['description']
        if not any(x['id']==loc['panel'] for x in p['panels']) or (desc['doc'],desc['page']) not in seen:
            raise ValueError('missing reference')
        if not (math.isfinite(loc['confidence']) and 0 <= loc['confidence'] <= 1 and loc['reasons']):
            raise ValueError('missing match evidence')
        if not any(tuple(label['box'])==tuple(loc['box']) and label['panel']==loc['panel'] for label in p['labels']):
            raise ValueError('location has no source label')


def interpret(paths, output, *, prefer=(), feedback=None, profile=None):
    """Prepare pages once. Re-evaluate associations for every source mix and contradiction."""
    if profile is not None:
        raise ValueError('native interpretation does not accept learned profiles')
    start = time.monotonic()
    paths = [Path(p).resolve() for p in paths]
    output = Path(output).resolve()
    if not paths or len(paths) != len(set(paths)) or any(p.is_relative_to(output) for p in paths):
        raise ValueError('pass distinct original files outside the result directory')
    if any(p.suffix.lower() not in _SUFFIXES for p in paths):
        raise ValueError('unsupported source format')
    prefer = [Path(p).resolve(strict=True) for p in prefer]
    if len(set(prefer)) != len(prefer) or not set(prefer).issubset(paths):
        raise ValueError('only supplied sources can have explicit priority')
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    sources = [dict(doc='s'+str(i),name=p.name,sha256=digest(p) if p.is_file() else None,type=p.suffix.lower(),
                    priority=(prefer.index(p)+1 if p in prefer else 0)) for i,p in enumerate(paths,1)]
    fingerprint = _hash([[s['doc'],s['sha256'],s['type']] for s in sources])
    engine = _fingerprint()
    pages, failures, events = [], [], []
    for path, source in zip(paths, sources):
        tick = time.monotonic()
        try:
            if source['sha256'] is None:
                raise FileNotFoundError('missing original')
            part, ref, reused = _prepare(path, source, output, engine)
            pages.extend(part)
            source.update(cache=ref,pages=len(part))
            op = 'reuse' if reused else 'extract'
        except Exception as exc:
            op='failed'
            failures.append(dict(doc=source['doc'],reason='source-read-failed',error=type(exc).__name__,detail=str(exc)[:250]))
        events.append(dict(doc=source['doc'],stage=op,seconds=round(time.monotonic()-tick,3)))
    exclusions = _feedback(feedback, fingerprint, pages)
    tick = time.monotonic()
    result = match.match(pages, feedback=exclusions)
    _check_links(result,pages)
    plates = reconcile.illustrations(pages, result['locations'])
    events.append(dict(stage='match',seconds=round(time.monotonic()-tick,3)))
    issues = result['unresolved'] + failures + [dict(plate,reason='uncertain illustration') for plate in plates if plate['state']!='linked']
    for page in pages:
        reasons = list(page['diagnostics'])
        if not page['lines'] and not reasons:
            reasons.append('no native text')
        issues.extend(dict(doc=page['doc'], page=page['page'], reason=r) for r in reasons)
    holds = [f"{item['doc']}p{item.get('page','?')} {item['reason']}"
             for item in issues + result['conflicts']]
    state = 'partial' if issues or result['conflicts'] else 'matched'
    if not result['locations']:
        state = 'unresolved'
    counts = dict(modelCalls=0,documents=len(sources),failed=len(failures),pages=len(pages),
                  cached=sum(e['stage']=='reuse' for e in events),feedback=len(exclusions),
                  semanticRegions=sum(len(p['semantic']) for p in pages),
                  visualCrops=sum(len(r.get('attempts',[])) for p in pages for r in p.get('conventions',[])),
                  resolutionRetries=sum(len(p.get('recovery',[])) for p in pages),
                  priorityOverrides=len(prefer),locations=len(result['locations']),illustrations=len(plates),
                  unresolved=len(issues),conflicts=len(result['conflicts']))
    for k in ('panels','labels','captions','legends'):
        counts[k] = sum(len(p[k]) for p in pages)
    for k in ('proposals','paddleVotes','tesseractVotes','agreements','disputes','adjudicated',
              'supported','templateMatches','merged','added','replaced','withheld'):
        counts[k] = sum(p.get('independent',{}).get('counts',{}).get(k,0) for p in pages)
    counts['excludedTables'] = sum(r['decision']=='exclude table' for p in pages for r in p['semantic'])
    record = dict(format=FORMAT,sourceSet=fingerprint,engine=engine,sources=sources,authority='authoring-only',
                  regionProfile=None,holds=holds,
                  permissions=[],state=state,pages=[_summary(p) for p in pages],locations=result['locations'],
                  unresolved=issues,conflicts=result['conflicts'],exclusions=exclusions,illustrations=plates)
    run = uuid.uuid4().hex
    record['digest'] = _hash(record)
    record['run'] = run
    record['metrics'] = dict(counts=counts,events=events,seconds=round(time.monotonic()-start,3))
    file = Path('runs') / (run + '.json')
    _write(output / file, record)
    _write(output/'last.json', dict(run=run, file=str(file), digest=record['digest'], state=state))
    return record
