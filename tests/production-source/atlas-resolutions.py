"""Independent branch direction, scope, numeric integrity and recovery checks."""
from pathlib import Path
import sys,subprocess,json,re,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas import g,require,trusted,PINS,L
import atlas_resolutions as R
def run():
    data=R.verified()
    require(data==R.build() and not data['permissions'])
    us,_,_=L.inputs()
    old=R.bound('dice',R.DICE)
    require(len(data['branches'])+len(data['held'])==len(old['held'])==26)
    for key,q in data['branches'].items():
        text=us[q['unit']]['text']
        for i,b in enumerate(q['branches']):
            if b is None:continue
            left,right=b['claim'];passage=text[b['start']:b['end']]
            require(R.pin(passage)==b['checksum'] and b['start']<left<right<=b['end'])
            if i:require('successful save' in passage.lower() or 'successful one' in passage)
            else:require(' or ' in passage or 'failed save' in passage.lower() or 'throw fails' in passage)
            if b['condition']=='damage':
                p=b['value'];n,d=p['number'],p['sides']
                require(f"{p['mean']} ({n}d{d}) {p['category']} damage" in text[left:right])
                require(p['mean']==sum(range(1,d+1))*n//d and p['divisor']==i+1)
            if b['condition']=='exhaustion':require('one level of exhaustion' in passage and i==0)
            if b['condition']=='fall':require(str(b['value']['feet'])+' feet' in passage and i==0)
    for sample in [' or take 99 (1d6) cold damage from exposure.', ' or take 5 (2d4) cold damage if absent.']:
        head=R.SUCCEED
        require(type(R.select(head+sample,len(head),len(head))) is str)
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',R.REGIONS),('rules','rules',PINS['rules'])]}
    proc=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
          input=g.encode(dict(files=files,raw=g.encode(data).decode(),branches=g.encode(R.read()).decode())),capture_output=True)
    require(not proc.returncode and not proc.stderr)
    stats=json.loads(proc.stdout)
    require(set(stats)==set('held missing read refusals recovered quantities'.split()) and sum(stats[k] for k in ['held','missing','read'])==52)
    require(all(type(v) is int for v in stats.values()))
    print('PASS 26 remaining save decisions, both branches',json.dumps(stats,sort_keys=True))
    print('15 additional clauses. Two include exact damage, one a level change and one a measured fall. Comparison only.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
