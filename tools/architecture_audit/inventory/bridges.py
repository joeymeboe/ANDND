"""Evidence for residual role review. Never evaluate a source file or read a job record."""
from structure import *
from collections import Counter
D=base/'1'
bridges={r['id']:r for r in read(D/'bridges.jsonl')}
issues={r['id']:r for r in read(d/'structure.jsonl') if r['status'] in ('lexical only','parser gap')}
def permit(m):
    p=m['path']
    if m['id'] in issues:return structural(m)
    if p in ('private/android/ANDND-0.4 (1).apk','private/android/ANDND-5.5.apk'):return audit_policy(m)
    if m['id'] not in bridges:return 'protected','outside'
    if p.startswith('draft/from-tmp/') and bridges[m['id']]['category']=='unknown':return 'approved','render signature'
    if re.fullmatch(r'private/(?:world7[2-5]/baseline/[^/]+|campaign-loader66/previous|android/(?:build\.\w+/assets/Briarwick-Play|next/ANDND-Play|smoke)|death-house-offline/r2/worker/check|room-memory/r1/before|room-builder/v1/[\d.]+/[\w-]+|mapmaking/(?:autonomous63|v1|v2)/[\w./-]+)\.html',p):return 'approved','generated HTML'
    if re.fullmatch(r'private/(?:local-agents/v1/den-study/actions\.cjs|death-house-offline/r2/frames\.cjs|world75/skill/scripts/tree_shape\.py|expedition65/handoff\.py|import-upgrade/supplement\.py|(?:campaign-runtime64|declarative-gameplay67|expedition65|import-upgrade|priority-pipeline)/usage\.py)',p):return 'approved','QA or usage implementation'
    return 'protected','mixed'
def shell(data):
    result=subprocess.run(['/usr/bin/bash','--noprofile','--norc','-n'],input=data,env={'PATH':'/usr/bin'},capture_output=True,timeout=3)
    return dict(status='syntax only' if result.returncode==0 else 'syntax gap',lines=data.count(b'\n'))
def run():
    git=Counter()
    counts=Counter()
    with subprocess.Popen(['node','--expose-internals',str(Path(__file__).with_name('structure.cjs'))],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True) as js,(D/'residual.jsonl').open('w') as f:
        for m in read(entries):
            p=m['path']
            if p.startswith('handoffs/mystic-trial/.git/') and m['kind']=='file':
                git['loose objects' if '/objects/' in p else 'sample hooks' if p.endswith('.sample') else 'references' if '/refs/' in p else 'other metadata']+=1
            status,why=permit(m)
            if status!='approved':continue
            data=content(m,permit)
            if p.endswith('.apk'):
                assert data.isascii() and b'PK' not in data
                result=dict(status='text fixture',lines=len(data.splitlines()),uniqueLines=len(set(data.splitlines())),androidTest=b'Android' in data and b'test' in data)
            elif p.endswith('.sh'):result=shell(data)
            elif why=='render signature':
                result=dict(status='render diagnostic' if data.isascii() and any(x in data.lower() for x in (b'blender',b'render',b'frame',b'cycles',b'fra:',b'error',b'sample',b'mesh',b'node')) else 'draft text' if data.isascii() else 'binary',lines=data.count(b'\n'))
            elif p.endswith('.html'):
                blocks=re.findall(rb'<script\b[^>]*>(.*?)</script\s*>',data,re.I|re.S)
                outcomes=[parse(b.decode('utf8','replace'),'.js',js)['status'] for b in blocks if b.strip()]
                result=dict(status='html structure',blocks=len(blocks),parsed=outcomes.count('parsed'),nonJSorGaps=outcomes.count('parser gap'),
                    external=len(re.findall(rb'<script\b[^>]*\bsrc\s*=',data,re.I)),handlers=len(re.findall(rb'\bon(?:load|click|change)\s*=',data,re.I)))
            else:
                result=parse(data.decode('utf8','replace'),Path(p).suffix,js)
            if result.get('status')=='parser gap' and p.endswith('/scoremapr/control.cjs'):
                check=subprocess.run(['node','--check','--input-type=commonjs'],input=data,capture_output=True)
                assert check.returncode and b'already been declared' in check.stderr
                result.update(status='invalid CommonJS',cause='duplicate declaration')
            counts[result['status']]+=1
            f.write(row(dict(id=m['id'],reason=why,**result)))
        js.stdin.close()
        assert js.wait()==0
    save(D/'residual.json',dict(counts=counts,git=git))
    print(counts,git)
if __name__=='__main__':run()
