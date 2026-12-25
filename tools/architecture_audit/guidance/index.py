from rules import *
import collections, supplement, closing, functools
out=base/'2.2'
out.mkdir(exist_ok=True)
patterns={
'gate':r'one.way|post.house|after (?:the )?(?:ending|escape)|ending|escap(ed|e route)|fromHouse|depar(ture|t\()|return route|no return|pre.exit|trip back',
'subset':r'subset|projection|shortlist|unavailable|unsupported|not (?:yet |fully )?playable|not carried|passive only|loadout|supported (?:action|spell|class)|whitelist|allowlist|limited to|carry only|no parity',
'fork':r'preview|reader|standalone|alternate |prototype|dedicated field|open-field|content-play|expedition65|standard-2014|mine-2014|fallback|mini.game|demo|fixture.only',
'success':r'\b(?:complete[ds]?|verified|passed?|approved?|accepted?|proven|ready|closed?|published|done|success|shipped|achieved|integrated)\b|\[x\]|✅',
'instruction':r'\b(?:must|shall|should|require[ds]?|never|avoid|do not|use|keep|ensure|next|todo|prompt|instruction|plan|resume|claim|implement|guide|assign|schedule|agent|worker|reviewer|delegate|checklist|example|expect|template|recommend|prefer|always)\b',
'history':r'\b(?:historical|supersed\w+|deprecated|previously|prior|archived?|obsolete|retired|former|legacy)\b',
'predicate':r'\b(?:assert|expect|assert\w+|reject|raises?|throw|exit|fail|verify|validate|check|passed|proven|require|refuse|ensure|test|testcase)\b|===?|!==?|\bif\s*\(',
'producer':r'write(File|Text|_text|_bytes)?|copy(File|tree)?|cache|restore|publish|activat|releas|generat|build|assembl|compil|recover|deploy|output|stamp|manifest|sourc(e|ing)|export|stage|snapshot|\b(?:cp|mv|tar|zip|install|render|bundle|freeze|import|target|product|launch|load|save)\b',
'reference':r'(?<![\w.-])[\w.-]+/(?:[\w-]+/)*[\w-]+\.(?:md|js|cjs|py|json|html|sh|apk)|\]\('}
rx=[re.compile(v,re.I) for v in patterns.values()]
@functools.lru_cache(150000)
def flags(s):
    return sum(1<<i for i,r in enumerate(rx) if r.search(s))
def index(data):
    lines=data.decode().splitlines(); runs=[]
    for n,s in enumerate(lines,1):
        mark=flags(s) if len(s)<12000 else 512
        if runs and mark==runs[-1][2]:runs[-1][1]=n
        else:runs.append([n,n,mark])
    return runs
def main(extra=False,builds=False):
    prefix='delta-' if '--fast' in sys.argv else 'builds-' if builds else 'extra-' if extra else ''
    seen=set(); errors=[]; count=collections.Counter()
    with (out/(prefix+'spans.jsonl')).open('w') as spans,(out/(prefix+'paths.jsonl')).open('w') as paths:
        for m in p.read(p.entries):
            path=m['path']; status,reason=p.classify(m)
            if extra and status=='approved':continue
            if builds and supplement.policy(m)[0]=='approved':continue
            policy=closing.final_policy if builds else supplement.policy if extra else p.classify
            status,reason=policy(m)
            if status!='approved' or path.rsplit('.',1)[-1] not in p.source|{'txt','patch','csv','jsonl','tap','ndjson','sha256'}:continue
            try:
                data=p.content(m,policy); sha=digest(data)
                if sha not in seen:
                    runs=index(data)
                    spans.write(json.dumps([sha,runs],separators=(',',':'))+'\n')
                    count['lines']+=runs[-1][1] if runs else 0
                    seen.add(sha)
                paths.write(json.dumps(dict(id=m['id'],sha256=sha,path=path,context=reason))+'\n')
                count[reason]+=1
            except (ValueError,PermissionError,OSError) as e:errors.append([path,str(e)[:70]])
    (out/(prefix+'scan.json')).write_text(json.dumps(dict(counts=count,unique=len(seen),errors=errors,patterns=patterns),indent=1))
if __name__=='__main__':main('--extra' in sys.argv,'--builds' in sys.argv)
