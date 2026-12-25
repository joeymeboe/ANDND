"""Reconstruct a single supplemental cue and compare disposable journals."""
from pathlib import Path
import json,re,subprocess,sys

root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import actor_review_recipient as A
from atlas import g,L,require,trusted,PINS
from atlas_lexicon import norm

def run():
    sealed=A.verified()
    require(A.build()==sealed and sealed['parents']==A.PARENTS and not sealed['permissions'])
    prior=A.base.verified()
    cue,=sealed['recipients']
    require(cue not in prior['recipients'] and len(prior['recipients'])==3)
    recipient=sealed['recipients'][cue]
    units,layout,path=L.inputs()
    marker,=[v for v in trusted('atlas-claims',A.P.CLAIMS)['markers'] if v['id']==cue]
    k=marker['unit'];a,b=marker['span']
    body=units[k]['text']
    page=A.P.stored()['pages'][k]
    index=A.P.lexicon(units,layout)[k]
    scan=A.H.readings(units,layout)[k]['layers'][0]['words']
    boxes=A.H.cropboxes(path)(units[k]['pdf'])
    proof=recipient['proof']
    start,end=proof['proof']['indices']
    (position,pair),=sealed['repairs'].items()
    require(start<=int(position)<end and end-start==14 and not proof['missing'])
    j=pair['index']
    (_,first),(_,last)=boxes[j:j+2]
    left,right=index['spans'][int(position)][:2]
    require(first.endswith('\u00ad') and (first[:-1]+last).casefold()==body[left:right].casefold())
    x,y=pair['witnesses']
    require(x['n']!=y['n'])
    for item,text in zip([x,y],[first,last]):
        word=scan[item['n']]
        require(item['cut']==g.checksum(word) and word[4]>=60 and norm(word[5])==norm(text))
    def refused(**replace):
        args=dict(marker=marker,body=body,page=page,index=index,scan=scan,boxes=boxes)
        try:A.prove(**{**args,**replace})
        except ValueError:return 1
        raise AssertionError
    denials=refused(page=dict(page,headings=[dict(start=a+1,end=b-1)]))
    denials+=refused(page=dict(page,exceptions=[[start,None]]))
    denials+=refused(marker=dict(marker,location=False))
    denials+=refused(marker=dict(marker,sentence='0'*64))
    denials+=refused(boxes=boxes[:j]+boxes[j+1:])
    for witness in [x,y]:
        n=witness['n']
        denials+=refused(scan=scan[:n]+scan[n+1:])
        denials+=refused(scan=scan+[scan[n]])
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',A.base.B.REGIONS),('rules','rules',PINS['rules'])]}
    payload=dict(files=files,branches=g.encode(A.base.B.read()).decode(),
                 bundle=g.encode(prior).decode(),raw=g.encode(sealed).decode())
    proc=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
                        input=g.encode(payload),capture_output=True)
    if proc.returncode:
        print('STOP',re.findall(rb'[a-z_-]+\.cjs:\d+',proc.stderr));sys.exit(1)
    stats=json.loads(proc.stdout)
    require(set(stats)=={'decisions','branches','direct','unobserved','reports','restores','refusals'})
    require(all(type(v) is int and 0<v<100 for v in stats.values()))
    require(stats['decisions']==stats['reports']==stats['restores']==1 and
            stats['branches']==stats['direct']==2 and stats['unobserved']==10)
    print('PASS editor-only witness comparison. Prior 3 unchanged, additional 1, overlap 0.')
    print('Full span 14 words, split 1, optical witnesses 2, missing 0, source refusals',denials)
    print('Regional writer',json.dumps(stats,sort_keys=True))
    print('Committed report retained as indirect. No permissions, no play, no provider calls.')

if __name__=='__main__':
    try:run()
    except Exception as error:
        import traceback
        print('STOP',type(error).__name__,[r.lineno for r in traceback.extract_tb(error.__traceback__)])
        sys.exit(1)
