"""One independent pass over the drawing, then join it with the prose inventory."""
from collections import Counter
import numpy as np
from PIL import Image, ImageOps

from . import detect, readers, semantic, MODELS


def _tile(image, row):
    patch = image.crop(row['box'])
    ink = row['style'].split(':')[0]
    if ink.startswith('hue-'):
        # Suppress same-luminance background details behind vivid ink.
        import cv2
        import numpy as np
        hsv = cv2.cvtColor(np.asarray(patch), cv2.COLOR_RGB2HSV)
        delta = abs(hsv[:,:,0].astype(int) - int(ink[4:])//2)
        visible = np.minimum(delta, 180-delta) < 10
        channel = np.where(visible, hsv[:,:,1], 0).astype('uint8')
        gray = ImageOps.invert(Image.fromarray(channel))
    else:
        gray = patch.convert('L')
        if ink.endswith('light'):
            gray = ImageOps.invert(gray)
    return ImageOps.autocontrast(gray)


def _glyphs(tile):
    """Isolate vertical runs. Touching digits cannot become template examples."""
    ink = np.asarray(tile) < 128
    edges = np.flatnonzero(np.diff(np.pad(ink.any(axis=0),1)))
    if not 2 <= len(edges) <= 8:
        return []
    parts = []
    for left,right in edges.reshape(-1,2):
        piece = ink[:,left:right]
        occupied = np.flatnonzero(piece.any(axis=1))
        if len(occupied) < .75*tile.height:
            return []
        top,bottom = occupied[0],occupied[-1]+1
        patch = tile.crop((left,top,right,bottom)).resize((20,28),Image.Resampling.BILINEAR)
        parts.append(((right-left)/(bottom-top), np.asarray(patch)<128))
    return parts


def _templates(rows, crops):
    # Copy original patches only from independent agreements. No classifier,
    # transitive examples, or assumptions about which numbers are missing.
    anchors = []
    for row,tile in zip(rows,crops,strict=True):
        if row.get('basis')!='consensus' or min(v['confidence'] for v in row['votes']) < .75:
            continue
        parts = _glyphs(tile)
        if len(parts)==len(row['reading']):
            anchors.extend((row,digit,part) for digit,part in zip(row['reading'],parts))
    if len({digit for _,digit,_ in anchors}) < 2:
        return
    for row,tile in zip(rows,crops,strict=True):
        if row.get('reading') or row['quality'] < .58:
            continue
        found = []
        for aspect,mask in _glyphs(tile):
            hits = {}
            for ref,digit,(width,target) in anchors:
                if not _family(row,ref) or abs(width-aspect)>.13:
                    continue
                similarity = float((target & mask).sum()/max(1,(target | mask).sum()))
                if similarity > hits.get(digit,(0,))[0]:
                    hits[digit] = (similarity,ref['box'])
            ordered = sorted(hits, key=hits.get, reverse=True)
            if not ordered or hits[ordered[0]][0]<.89 or (len(ordered)>1 and
                    hits[ordered[0]][0]-hits[ordered[1]][0]<.08):
                break
            score,box=hits[ordered[0]]
            found.append(dict(digit=ordered[0], similarity=round(score,4), source=box))
        else:
            if not found:
                continue
            key = ''.join(s['digit'] for s in found)
            row['templates']=found
            if row['votes'] and key not in {v['text'] for v in row['votes']}:
                continue
            row['votes'].append(dict(text=key,confidence=min(s['similarity'] for s in found),
                                     method='page-template'))
            row.update(reading=key, basis='page-template')


def scan(page, root=MODELS):
    """Produce hypotheses without seeing any prose identifier or feedback."""
    counts = Counter()
    evidence = page['independent'] = dict(counts=counts, crops=[])
    if not page.get('image') or not page['panels']:
        return
    try:
        from . import candidates
    except ImportError:
        page['diagnostics'].append('marker search unavailable (OpenCV)')
        return
    proposals = candidates.find(page)
    counts['proposals'] = len(proposals)
    if not proposals:
        return
    evidence['readers'] = readers.availability(root)
    for name, enabled in evidence['readers'].items():
        if not enabled:
            page['diagnostics'].append(name+' unavailable (marker OCR)')
    with Image.open(page['image']) as source:
        rgb = source.convert('RGB')
    crops = [_tile(rgb,row) for row in proposals]
    groups = readers.recognize(crops, root)
    budget = 32
    for row, tile, votes in zip(proposals, crops, groups, strict=True):
        # Do not interpret an individual stroke inside a wider label as its own ID.
        row['votes'] = votes
        row['decision'] = 'withheld'
        evidence['crops'].append(row)
        for v in votes:
            counts[v['method']+'Votes'] += 1
        choices = {v['text'] for v in votes if len(v['text']) <= 4}
        if not choices:
            continue
        if len(choices) == 1 and len(votes)==2 and votes[0]['text']==votes[1]['text']:
            counts['agreements'] += 1
            if max(v['confidence'] for v in votes)>=.77 and min(v['confidence'] for v in votes)>=.32:
                row.update(reading=votes[0]['text'], basis='consensus')
            continue
        disputed = len(choices)>1
        if disputed:
            counts['disputes'] += 1
        strongest = max(v['confidence'] for v in votes)
        if not budget or (not disputed and (strongest < .88 or row['quality'] < .61)):
            continue
        if not disputed and any(detect._overlap(row['box'],l['box'])>.6 and l['text'] in choices
                                for l in page['labels']):
            continue
        try:
            result = semantic.arbitrate(tile, choices, root)
        except Exception as error:
            page['diagnostics'].append('marker adjudication unavailable ('+type(error).__name__+')')
            budget = 0
            continue
        row['review'] = result
        counts['adjudicated'] += 1
        budget -= 1
        choice = result['choice']
        if choice and any(v['text']==choice and v['confidence']>=.68 for v in votes):
            # Comparing a lone reading to a non-marker is weaker than a second
            # independent transcription. Require clear support over that rival.
            if disputed or result['margin']>=.033:
                row.update(reading=choice, basis='clip-dispute' if disputed else 'clip-check')
                counts['supported'] += 1
    _templates(proposals,crops)
    counts['templateMatches'] = sum(c.get('basis')=='page-template' for c in proposals)


def _same_place(a,b):
    return (a['panel']==b['panel'] and detect._overlap(a['box'],b['box'])>.5)


def _family(row, other):
    h = row['box'][3]-row['box'][1]
    height = other['box'][3]-other['box'][1]
    return row['panel']==other['panel'] and .76*h <= height <= 1.28*h


def merge(page, keys):
    """Keep an evidence trail even when a mark has no reliable text binding."""
    evidence = page['independent']
    counts = evidence['counts']
    candidates = [c for c in evidence['crops'] if 'reading' in c]
    labels = page['labels']
    panels = {p['id']:p for p in page['panels']}
    proposed = []
    for c in candidates:
        key = c['reading']
        score = max(v['confidence'] for v in c['votes'] if v['text']==key)
        nearby = [l for l in labels if _same_place(l,c)]
        if any(l['text']==key for l in nearby):
            c['decision']='merged'
            counts['merged']+=1
            continue
        if any(l['method'] in ('native','leader') for l in nearby):
            c['reason']='protected label'
            continue
        if any(l['panel']==c['panel'] and l['text']==key for l in labels):
            c['reason']='competing position'
            continue
        # Uncatalogued labels can be preserved for review, without inventing
        # their description. Prefer a recurring size with distinct readings.
        peers = {other['reading'] for other in candidates if _family(c,other)}
        peers.update(l['text'] for l in labels if _family(c,l) and l['text'].isdecimal())
        strong = c['basis']=='consensus' and score >= .91
        if key not in keys and not (strong and len(peers)>=3 and c['quality'] >= .6):
            c['reason']='no description or consistent series'
            continue
        if not strong and (len(peers)<2 or score < .8 or c['quality'] < .55):
            c['reason']='weak reading'
            continue
        if nearby and (not strong or any(l['text'] in keys and l['confidence']>=.85 for l in nearby)):
            c['reason']='contradictory label'
            continue
        if len(key)==1 and (c['box'][2]-c['box'][0]) > 1.2*(c['box'][3]-c['box'][1]):
            c['reason']='partial reading'
            continue
        proposed.append((c,nearby,score))
    for c,nearby,score in proposed:
        if any(q is not c and q['panel']==c['panel'] and q['reading']==c['reading']
               for q,_,_ in proposed):
            c['reason']='ambiguous new position'
            continue
        key = c['reading']
        if any(l not in labels for l in nearby):
            c['reason']='shared prior anchor'
            continue
        if nearby:
            c['superseded']=nearby
            for l in nearby:
                labels.remove(l)
        c['decision']='replaced' if nearby else 'added'
        counts[c['decision']]+=1
        labels.append(dict(text=key, box=c['box'], panel=c['panel'], method='ocr-'+c['basis'],
                           confidence=round(min(score,(score+c['quality'])/2),4)))
        panels[c['panel']]['kind']='map'
    counts['withheld']=sum(c['decision']=='withheld' for c in evidence['crops'])
