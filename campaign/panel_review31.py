"""Local evidence index for composite plates. No travel, scale or occupancy inference."""
from hashlib import sha256
from collections import Counter
from math import isfinite

def check(value):
    if not value:
        raise ValueError("Invalid plate reference")

def finite(n):
    return type(n) in (int,float) and isfinite(n)
def point(pair):
    return type(pair) in (list,tuple) and len(pair)==2 and all(map(finite,pair))
def inside(p,b):
    return b[0]<=p[0]<b[2] and b[1]<=p[1]<b[3]
def pin(s):
    return isinstance(s,str) and len(s)==64 and all(t in '0123456789abcdef' for t in s)

def assemble(source,images,boxes,observed):
    """Boxes use top-left rendered page pixels and exclusive right/bottom edges.
    Plate dimensions, source pins and observations must come from a trusted caller.
    Return only references. No embedded imagery is retained.
    """
    check(source['authority']=='citation-only' and source['permissions']==[])
    check(pin(source['revision']))
    src={f:d for f,d in source['plates'].items() if d['role']=='survey'}
    check(src.keys()==images.keys())
    claims=source['approved']|source['holds']
    check(not set(source['approved'])&source['holds'].keys() and len(claims)>0)
    check(len(set(x['identity'] for x in claims.values()))==len(claims))
    for f,im in images.items():
        check(set(im)=={'unit','source','raster','page','size'})
        check(point(im['size']) and all(type(v) is int and 0<v<16384 for v in im['size']))
        check(all(im[k]==src[f][k] for k in ('unit','source','raster')))
        check(all(pin(im[k]) for k in ('page','raster','source')))
    frames={}; seen=set()
    for r in boxes:
        check(set(r)=={'id','plate','crop','kind','north','legend'})
        f,b=r['plate'],r['crop']
        check(isinstance(r['id'],str) and r['id'] and r['id'] not in frames)
        check(f in src and point(b[:2]) and point(b[2:]) and all(type(v) is int for v in b))
        check(all(0<=b[i]<b[i+2]<=images[f]['size'][i] for i in range(2)))
        check((f,*b) not in seen);seen.add((f,*b))
        check(r['kind'] in ('plan','oblique','context','movable','hex','regional'))
        check(r['north'] in (None,'up','down','left','right'))
        check(r['legend'] is None or r['kind'] in ('plan','movable') and type(r['legend']) is int and r['legend']>0)
        frames[r['id']]={**r,'keys':[],'measured':False,'permissions':[]}
    check({f['plate'] for f in frames.values()}==src.keys())
    refs={}; refs_seen=set(); projections=set()
    for tag,x in claims.items():
        scope=source['scopes'][x['scope']]
        check(all(f in src and src[f]['region']==scope['region'] for f in scope['figures']))
        if tag in source['approved']:
            check('reason' not in x and scope['figures']==[x['figure']])
        else:
            check(x['reason'] in ('multiple','partial') and 'figure' not in x)
        refs[tag]={'identity':x['identity'],'scope':x['scope'],'prior':x.get('reason','citation'),
                   'source':x['source'],'unit':x['unit'],'observations':[]}
    for m in observed:
        check(set(m)=={'tag','frame','pixel','patch'})
        tag,frame,p=m['tag'],m['frame'],m['pixel']
        check(tag in claims and frame in frames and point(p) and pin(m['patch']))
        x=claims[tag]; s=source['scopes'][x['scope']]; b=frames[frame]; f=b['plate']
        check(b['kind']!='context' and f in s['figures'] and inside(p,b['crop']))
        # A source repeated in multiple panels is one key, not multiple rooms.
        check((f,*p) not in projections);projections.add((f,*p))
        local=[round(coord-start,6) for coord,start in zip(p,b['crop'])]
        check(all(abs(local[i]+b['crop'][i]-p[i])<1e-5 for i in range(2)))
        refs[tag]['observations'].append({'frame':frame,'pixel':list(p),'local':local,'patch':m['patch']})
        if (frame,tag) not in refs_seen:
            b['keys'].append(tag);refs_seen.add((frame,tag))
    counts=Counter()
    for tag,r in refs.items():
        marks=r['observations']; n=len({x['frame'] for x in marks})
        r['status']='observed' if n==1 else 'repeated' if n else 'unlocated'
        counts[r['status']]+=1
        if r['prior']=='multiple':
            counts['multi_'+r['status']]+=1
            counts['multi_observations']+=len(marks)
        for row in marks:check(tag in frames[row['frame']]['keys'])
    counts.update(plates=len(images),frames=len(frames),keys=len(claims),marks=len(observed),
                  composites=sum(sum(b['plate']==k for b in boxes)>1 for k in src),
                  references=sum(x['kind']=='context' for x in boxes),
                  legendOnly=sum(x['legend'] is not None for x in boxes),
                  split_keys=sum(len({frames[o['frame']]['plate'] for o in x['observations']})>1 for x in refs.values()))
    return dict(format='andnd.panel-review.1',revision=source['revision'],authority='authoring-only',
                permissions=[],images=images,frames=frames,references=refs,counts=dict(counts))
