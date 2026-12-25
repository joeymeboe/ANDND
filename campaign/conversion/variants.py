"""An additional sealed comparison on distinct positions from the same pages."""
from hashlib import sha256
from . import batches as b

src = b.src
require = src.require
DIRECTORY = src.PRIVATE/'variants'


def load():
    src.ensure_private(DIRECTORY,True)
    src.ensure_private(DIRECTORY/'inspection',True)
    pin, review = b.sealed(DIRECTORY,'review')
    authority = src.PRIVATE/'variant-basis.sha256'
    src.ensure_private(authority)
    require(b.fingerprint([src.BASE,pin])==authority.read_text().strip())
    return review


def compile_variants(inputs, review, policies):
    pilot, queue, pages, batches = inputs
    require(queue==b._authority())
    require(set(review)=={'format','id','rows'} and type(review['format']) is int)
    require(review['format']==3 and review['id']=='variants' and len(review['rows'])==3)
    priors = pilot['rows']+[r for book,_ in batches.values() for r in book['rows']]
    occupied = {(r['pdf'],r['offset']) for r in priors}
    prior_ids = {r['id'] for r in priors}
    prior_triggers = {r['trigger'] for r in priors}
    require(len(occupied)==53 and len({p for p,_ in occupied})==53)
    flagged = {p['pdf'] for p in queue['pages'].values() if 'check.modifiers' in p['requirements']}
    require(len(flagged)==21 and len(flagged-set(pages)-{r['pdf'] for r in pilot['rows']})==12)
    items = []
    facts = set()
    for i,(r,policy) in enumerate(zip(review['rows'],policies,strict=True),1):
        require(set(r)=={'id','pdf','pageHash','offset','cue','stripHash','check','trigger',
                         'limit','onPass','onFail','all','modifier'})
        n,at = r['pdf'], r['offset']
        require(type(n) is int and n in pages and n in flagged)
        require(type(at) is int and at>=0 and (n,at) not in occupied)
        key = r['id']
        require(key==f'v{i:02d}' and key not in prior_ids)
        require(b.token(r['trigger']) and r['trigger'] not in prior_triggers)
        prior_triggers.add(r['trigger'])
        occupied.add((n,at))
        page = queue['pages'][f'u.pdf{n:03}']
        require(page['authority']=='review-only' and page['approved'] is False and page['active'] is False)
        require(sha256(pages[n].encode()).hexdigest()==page['pageText']==r['pageHash'])
        require(len(r['limit'].strip())>=32)
        strip = DIRECTORY/'inspection'/(key+'.png')
        src.ensure_private(strip)
        require(src.digest(strip)==r['stripHash'])
        cue = b.cue_for(r['check'],page['requirements'])
        text = ' '.join(pages[n].split())
        end = at+len(cue)
        require(cue==r['cue'] and text.startswith(cue,at))
        require(not text[end:end+1].isalnum() and not (at and text[at-1].isalnum()))
        cond = r['modifier']
        require(set(cond)=={'subject','key','is','mode'} and cond['mode']=='disadvantage')
        require(cond['subject']=='actor' and cond['is'] is True)
        probes = r['all']+[{k:cond[k] for k in ('subject','key','is')}]
        b.check_gates({'id':key,'all':probes},key)
        for f in (r['onPass'],r['onFail']):
            require(set(f)=={'fact','audience'} and f['audience']=='actor')
            require(b.token(f['fact']) and f['fact'].startswith('v-') and f['fact'] not in facts)
            facts.add(f['fact'])
        require(policy in ('trained','fixed','equipment'))
        require(r['check']['kind']==('ability' if policy=='trained' else 'save'))
        items.append({k:r[k] for k in ('id','check','all','trigger','modifier')} |
                     {'policy':policy,'proof':b.fingerprint([r,policy,queue['source']])})
    require(len({r['pdf'] for r in review['rows']})==3)
    require(src.encoded(review)==src.encoded(load()))
    require(policies==('trained','fixed','equipment'))
    return {'format':'andnd.private.variants.1','scope':'control-only','items':items}


def verified():
    inputs = b.verify_inputs()
    path = src.PRIVATE/'outcomes.json'
    src.ensure_private(path)
    head = b.validate_export(path.read_bytes(),inputs)
    review = load()
    policies = ('trained','fixed','equipment')
    return inputs,review,policies,head
