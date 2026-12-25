"""Structural-only inspection. Match explicit script types to confirmed ANDND producers."""
from provenance import *
import ast,warnings,shlex
warnings.simplefilter('ignore')
d=base/'1.4'
prior={r['id']:r for r in read(d/'provenance.jsonl') if r['status']=='unresolved'}
for meta in read(entries):
    if meta['kind']=='file' and meta['nlink']==1 and re.fullmatch(r'private/local-agents/v1/objects/[0-9a-f]{64}',meta['path']):
        prior[meta['id']]=dict(path=meta['path'],suffix='.py',origin='local-agents',helper=True)
roots=re.compile(r'private/(?:campaigns/(?:production-maps|production-source|stage[578])|mapmaking/(?:autonomous63|v[12]|source63(?:-v3)?)|local-agents/v1/heldout(?:-2)?|room-builder/v1|world72|world73|world74|world75/(?:baseline|house)|import-upgrade/(?:first-engine|b|f)|interpret68x|forge63|priority-pipeline/68|campaign-runtime64/(?:frozen|operator|runtime)|engine-batch/encounter-fixtures|declarative-gameplay67/fixtures|expedition65/world|floor-coverage|map-preview/hunting-den-052|recovery135|death-house-offline/r2/(?:debug-journeys|worker))/')
def structural(m):
    r=prior.get(m['id'])
    if not r or m['path']!=r['path'] or r['suffix'] not in ('.py','.cjs','.sh','.js'):return 'protected','not script'
    if r.get('helper'):return 'approved','pinned helper source'
    if re.fullmatch(r'private/local-agents/v1/(?:jobs/(?:direct|paperclip)/[\w./-]+/draft\.py|den-study/[\w./-]+\.py)',m['path']):return 'approved','job draft or den study'
    if r.get('explicitReference'):return 'approved','structural reference'
    if roots.match(m['path']) and not re.search(r'/(?:auth|secrets?|speech|transcript|journal|GM|private|session|chat|credentials?|usage|pending|save|third.party|vendor|node_modules|runtime/onnx)(?:[./-]|$)',m['path'],re.I):return 'approved','structural provenance'
    return 'protected','unverified source'
def parse(text,ext,js):
    if ext in ('.js','.cjs'):
        js.stdin.write(json.dumps(text)+'\n');js.stdin.flush()
        return json.loads(js.stdout.readline())
    if ext=='.sh':
        return dict(status='lexical only',counts=dict(tokens=len(shlex.split(text,comments=True)),lines=len(text.splitlines())))
    tree=ast.parse(text)
    nodes=list(ast.walk(tree))
    calls=[n for n in nodes if isinstance(n,ast.Call)]
    spans=[[n.lineno,n.end_lineno] for n in nodes if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef,ast.Lambda))]
    return dict(status='parsed',counts=dict(nodes=len(nodes),functions=len(spans),calls=len(calls),
        imports=sum(isinstance(n,(ast.Import,ast.ImportFrom)) for n in nodes),
        dynamic=sum(getattr(n.func,'id','')=='__import__' for n in calls),
        evaluation=sum(getattr(n.func,'id','') in ('eval','exec','compile') for n in calls),
        launch=sum(getattr(n.func,'attr','') in ('run','Popen','call','system') for n in calls)),spans=spans)
def main():
    counts=collections.Counter()
    origins=collections.Counter()
    with subprocess.Popen(['node','--expose-internals',str(Path(__file__).with_suffix('.cjs'))],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True) as js,(d/'structure.jsonl').open('w') as f:
        for m in read(entries):
            if m['id'] not in prior:continue
            r=prior[m['id']]
            if structural(m)[0]=='approved':
                try:report=parse(content(m,structural).decode('utf8'),r['suffix'],js)
                except (ValueError,UnicodeError,SyntaxError,RecursionError,OSError):report=dict(status='parser gap')
                reason=structural(m)[1]
            else:
                report=dict(status='protected')
                ext=r['suffix']
                if ext in ('.tar','.zip','.gz'):reason='restorable package, provenance required'
                elif ext in ('.onnx','.npy','.cache-11','.cache-12','.pyc','.bin','.TAG'):reason='model, derived data or cache'
                elif ext in ('.service','.prior'):reason='service restore configuration, identity held'
                elif ext in ('.js','.py','.cjs','.sh'):reason='mixed private code, producer not confirmed'
                elif ext in ('.md','.notes','.andnd','.html','.fragment'):reason='potentially active guidance, licensed source or mixed output'
                else:reason='artifact or mixed state'
            report.update(id=m['id'],reason=reason,origin=r['origin'],suffix=r['suffix'])
            counts[report['status'],reason]+=1
            origins[reason,r['origin'],r['suffix']]+=1
            f.write(row(report))
        js.stdin.close()
        assert js.wait()==0
    save(d/'structure.json',dict(counts=[dict(status=k[0],reason=k[1],count=n) for k,n in counts.items()],groups=[dict(reason=k[0],origin=k[1],suffix=k[2],count=n) for k,n in origins.items()]))
    print(counts)
if __name__=='__main__': main()
