from pathlib import Path
import subprocess,sys,traceback
top=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(top/'campaign/production-source'))
import verdict_amount40 as X
from atlas import g,require

def test():
    record=X.verified();require(record==X.build())
    n=record['quantity']
    require(sum(range(1,n['sides']+1))*n['number']//n['sides']==n['mean'])
    results=record['evidence']
    require(len(set(q['pixels']for q in results))==2 and all(min(q['match'])>=800 for q in results))
    args=dict(amount=g.encode(record).decode(),index=g.encode(X.views.joins()).decode(),verdict=g.encode(X.V.verified()).decode())
    p=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],input=g.encode(args),capture_output=True,cwd=top)
    require(p.returncode==0 and p.stdout.startswith(b'PASS'))
    print('PASS',X.DIGEST,'two independent raster paths and whole-page evidence corroborate one printed amount. Original text conflict retained.')
    print(p.stdout.decode().strip())
if __name__=='__main__':
    try:test()
    except Exception as err:
        print('FAIL',type(err).__name__,[x.lineno for x in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
