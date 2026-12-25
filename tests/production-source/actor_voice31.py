"""Only recipient-filtered witness packets cross the anonymous local pipe."""
from pathlib import Path
from subprocess import PIPE,Popen,run
import json,os,re,sys

def compare():
    name=str(Path(__file__).with_suffix('.cjs'))
    read,write=os.pipe()
    try:
        with Popen(['node',name,'--produce',str(write)],pass_fds=(write,),stdout=PIPE,stderr=PIPE) as source:
            os.close(write);write=None
            with os.fdopen(read,'rb') as file:
                read=None
                out=run(['node',name,'--witness'],stdin=file,capture_output=True,timeout=20)
            data,err=source.communicate(timeout=10)
            if out.returncode or out.stderr or source.returncode or err or data:
                trace=re.findall(rb'[a-z0-9_-]+\.c?js:\d+',out.stderr+err)
                raise SystemExit('Voice verification failed. '+' '.join(v.decode() for v in trace[:6]))
            verdict=json.loads(out.stdout)
            if not all(type(n) is int and 0<=n<=1000 for n in verdict.values()):
                raise SystemExit('Invalid aggregate')
            if verdict['comparisons']!=verdict['independent'] or verdict['comparisons']!=18:
                raise SystemExit('Incomplete comparisons')
            return verdict
    finally:
        if read is not None:os.close(read)
        if write is not None:os.close(write)

if __name__=='__main__':
    report=json.dumps(compare(),indent=2,sort_keys=True)+'\n'
    if '--evidence' in sys.argv:
        path=Path(__file__).resolve().parents[2]/'evidence/production/09/actor-voice31.log'
        if not path.exists():path.write_text(report)
        elif path.read_text()!=report:raise SystemExit('Changed comparison result')
    print(report,end='')
