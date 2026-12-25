from pathlib import Path
import subprocess,sys,traceback
from collections import Counter
top=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(top/'campaign/production-source'),str(top)]
from atlas import g,require,L,PINS,trusted
import save_lines40 as X
def run():
    d=X.verified();require(d==X.build())
    u,l,_=L.inputs()
    q={r['id']:r for r in X.pending()}
    readings=X.X.readings(u,l)
    require(d['rows'].keys()==q.keys())
    stats=Counter()
    joins=X.R.joins()['entries']
    for token,row in d['rows'].items():
        k=row['unit'];t=q[token];a,b=row['indices'];words=readings[k]['layers'][0]['words'][a:b]
        require(row['source']==u[k]['pin'] and row['run']==g.checksum(words))
        require(row['links']=={key:g.checksum(x)for key,x in joins.items()if x['decision']==token})
        require(t['unit']==k and row['record']==t['record'] and t['checks'][0]['kind']=='save')
        require(words[0][5]=='must' and any(w[5]==str(t['checks'][0]['dc']) for w in words))
        for pair in row['evidence']:
            require(len(pair)==2 and pair[0]['render']!=pair[1]['render'] and max(h['confidence']for h in pair)>=70)
            stats['lines']+=1
        branch=row['case'];stats[branch['mode']]+=1;stats['directions']+=len(row['links'])
        if branch['mode']=='quantity':
            require(bool(t['options'].get('modifier'))==bool(branch['modifier']))
            v=branch['quantity'];require(v['mean'] is None or v['mean']==(1+v['sides'])*v['number']//2)
            require(any('d'+str(v['sides'])in x[5] for x in words))
        require(not row['permissions'] and row['recipient'] is row['application'] is row['priority'] is None)
    require(stats['directions']==4)
    files={k:g.encode(trusted(n,p)).decode()for k,n,p in [
        ('cast','roster-v2',X.V.outcomes.ROSTER),('rules','rules',PINS['rules']),('regional','regions-v2',X.S.REGIONS)]}
    args=dict(files=files,book=g.encode(X.S.read()).decode(),raw=g.encode(d).decode())
    result=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=top,capture_output=True,input=g.encode(args))
    if result.returncode:print(result.stderr.decode()[:180]);raise AssertionError
    print('PASS',X.DIGEST,dict(stats));print(result.stdout.decode().strip())
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('FAIL',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
