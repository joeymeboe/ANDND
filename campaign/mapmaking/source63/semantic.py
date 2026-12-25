"""Local visual evidence. No network, publisher names, generated text or generated locations."""
from functools import lru_cache
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from . import layout, detect

REV = '6b7c523703ae26e39be4b03774966f8571c7f523'
ARTIFACTS = {
    'vision_model_quantized.onnx':'583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299',
    'text_model_quantized.onnx':'73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a',
    'tokenizer.json':'f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd',
}
PROMPTS = {
    'map': ('a dungeon map of rooms and corridors with numbered locations',
            'a hand drawn fantasy map', 'an architectural floor plan'),
    'prose': ('a page of printed paragraphs from a book', 'a block of text in columns'),
    'table': ('a random encounter table of dice rolls and descriptions',
              'a table of numbers in rows and columns'),
    'illustration': ('a fantasy illustration of a character or creature', 'a logo or a decorative border')
}


def _tokens(prompt, vocab, merges):
    # The pinned pre-tokenizer separates each digit, even inside a long ID.
    # These prompts use only lower-case ASCII words and decimal identifiers.
    ids = [vocab['<|startoftext|>']]
    for word in prompt.split():
        if word.isascii() and word.isdecimal():
            ids.extend(vocab[d+'</w>'] for d in word)
            continue
        if not word.isascii() or not word.isalpha() or not word.islower():
            raise ValueError('expected lower case ASCII prompt')
        pieces = list(word)
        pieces[-1] += '</w>'
        while len(pieces) > 1:
            ranks = [(merges.get(a+' '+b, len(merges)), (a,b))
                     for a,b in zip(pieces,pieces[1:])]
            rank, pair = min(ranks)
            if rank == len(merges):
                break
            group = []
            i = 0
            while i < len(pieces):
                if tuple(pieces[i:i+2]) == pair:
                    group.append(''.join(pair))
                    i += 2
                else:
                    group.append(pieces[i])
                    i += 1
            pieces = group
        ids.extend(vocab[w] for w in pieces)
    return np.array([ids + [vocab['<|endoftext|>']]], dtype=np.int64)


def _unit(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-8)


@lru_cache(maxsize=1)
def _session(folder, identity):
    import onnxruntime as ort
    def read(name):
        data = (folder / name).read_bytes()
        if hashlib.sha256(data).hexdigest() != ARTIFACTS[name]:
            raise ValueError('CLIP artifact checksum mismatch')
        return data
    def session(key):
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        opts.log_severity_level = 3
        return ort.InferenceSession(read(key+'_model_quantized.onnx'), opts,
                                    providers=['CPUExecutionProvider'])
    model = json.loads(read('tokenizer.json'))['model']
    ranks = {v:i for i,v in enumerate(model['merges'])}
    text = session('text')
    @lru_cache(maxsize=256)
    def describe(prompts):
        rows = [text.run(['text_embeds'], {'input_ids':_tokens(t,model['vocab'],ranks)})[0][0]
                for t in prompts]
        return _unit(np.mean(_unit(np.stack(rows)),axis=0))
    return session('vision'), np.stack([describe(p) for p in PROMPTS.values()]), describe


def _models(root):
    folder = Path(root) / 'semantic'
    return _session(folder, tuple((folder/k).stat().st_ctime_ns for k in ARTIFACTS))


def embed(image, root):
    session, prompts, _ = _models(root)
    # Preserve the edges of narrow columns. CLIP's usual center crop can
    # discard the distinguishing outer walls or captions.
    frame = ImageOps.pad(image.convert('RGB'), (224,224), Image.Resampling.BICUBIC, color='white')
    x = np.asarray(frame, dtype=np.float32)/255
    x -= [.48145466, .4578275, .40821073]
    x /= [.26862954, .26130258, .27577711]
    v = session.run(['image_embeds'], {'pixel_values':x.transpose(2,0,1)[None]})[0][0]
    v = _unit(v)
    return v, prompts @ v


def arbitrate(image, readings, root):
    """Compare only the proposed readings, plus a non-marker alternative."""
    keys = sorted(set(readings))
    if not keys or any(not (k.isascii() and k.isdecimal() and len(k) <= 4) for k in keys):
        raise ValueError('expected numeric OCR candidates')
    _, _, describe = _models(root)
    frame = ImageOps.expand(image, border=max(1,image.height//6), fill=255)
    vector, _ = embed(frame, root)
    scores = {k:float(vector @ describe((f'the number {k}', f'a printed number {k}'))) for k in keys}
    scores['other'] = float(vector @ describe(('a patch of random lines', 'an abstract symbol')))
    best, second = sorted(scores, key=scores.get, reverse=True)[:2]
    margin = scores[best] - scores[second]
    return dict(method='clip', choice=best if best!='other' and margin >= .012 else None,
                margin=round(margin,5), similarity={k:round(v,5) for k,v in scores.items()})


def _suggest(v, scores, profile):
    # A small nearest-centroid classifier trained only on reviewed examples.
    # Weak or closely competing prototype matches abstain.
    ranking = np.argsort(scores)[::-1]
    index = int(ranking[0])
    margin = float(scores[index]-scores[ranking[1]])
    found = dict(kind=list(PROMPTS)[index], margin=round(margin,5), method='clip',
                 similarities={k:round(float(s),5) for k,s in zip(PROMPTS,scores)})
    if profile:
        similarities = sorted(((float(v @ np.asarray(row)), label)
                               for label,row in profile['centroids'].items()),reverse=True)
        best, label = similarities[0]
        diff = best-similarities[1][0]
        found['nearest'] = dict(kind=label, cosine=round(best,5), margin=round(diff,5))
        if best >= .82 and diff >= .075 and (margin < .035 or best >= .94):
            found.update(kind=label,method='reviewed-centroids',margin=round(diff,5))
    return found


def review(page, root, profile=None):
    """Resolve uncertain visual regions. A similarity score cannot add a room."""
    page['semantic'] = []
    if not page.get('image'):
        return
    original = page['panels']
    candidates = list(original)
    # An unframed map can be invisible to a contour detector. Use the
    # document detector as a second, independent source of visual regions.
    for region in page['layout']:
        box = region['box']
        if (region['kind'] != 'image' or region['confidence'] < .5 or
                detect._area(box) < .02*page['width']*page['height'] or
                any(detect._overlap(box,p['box'])>.5 for p in candidates)):
            continue
        candidates.append(dict(id='v'+str(len(candidates)+1), box=box,kind='illustration'))
    long_text = [l['box'] for l in page['lines'] if len(l['text'])>=20]
    with Image.open(page['image']) as source:
        for panel in sorted(candidates,key=lambda p:-detect._area(p['box']))[:16]:
            box = panel['box']
            try:
                v, scores = embed(source.crop(box), root)
            except Exception as exc:
                page['diagnostics'].append('semantic unavailable ('+type(exc).__name__+')')
                break
            result = _suggest(v,scores,profile)
            density = float(layout._coverage(box,long_text))
            result.update(panel=panel['id'], box=box, textCoverage=round(density,3), decision='retain')
            page['semantic'].append(result)
            if panel not in original:
                result['decision'] = 'withhold'
                if result['kind'] == 'map' and result['margin'] >= .01:
                    panel['kind'] = 'map'
                    original.append(panel)
                    result['decision'] = 'recover'
                    words = [w for w in page['words'] if detect._inside(w['box'],box)]
                    page['labels'].extend(detect._labels(words,panel,detect._crossing_lines(page['lines'],box)))
                continue
            # A chart can be an embedded image with a full column of numbers.
            # Repeated long lines distinguish it from scattered map callouts.
            table = result['kind']=='table' and (density >= .20 or
                    any(a['kind']=='table' and detect._overlap(box,a['box']) > .75
                        for a in page['layout']))
            if table or (result['kind']=='prose' and density >= .48) or (
                    result['kind']=='prose' and result['margin'] >= .015
                    and density > .32 and not any(detect._overlap(box,im)>.85 for im in page['images'])):
                result['decision'] = 'exclude table' if table else 'exclude text'
                if table:
                    for line in page['lines']:
                        if detect._inside(line['box'],box):
                            line['role']='table'
                original.remove(panel)
                for group in ('labels','legends','captions'):
                    page[group] = [r for r in page[group] if r['panel'] != panel['id']]
            elif result['kind'] == 'map' and result['margin'] >= .015:
                panel['kind'] = 'map'
    if len(candidates)>16:
        page['diagnostics'].append('additional regions left to layout model')
