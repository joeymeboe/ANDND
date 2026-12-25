"""Restart the integrated offline review in fresh processes, passing private data by pipe."""
import sys,json,re,subprocess,runpy,os
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas_branchbook import read,require,g

def run():
    inputs=json.loads(runpy.run_path(str(Path(__file__).with_name('atlas-consequences.py')))['source']())
    inputs['branchbook']=g.encode(read()).decode()
    cmd=['node',str(Path(__file__).with_suffix('.cjs'))]
    # Provide an anonymous, RAM-only descriptor. Child state never enters a
    # pathname, argv, environment, console trace or the evidence directory.
    with os.fdopen(os.memfd_create('disposable-rehearsal'),'w+b') as pending:
        fd=pending.fileno()
        p=subprocess.run([*cmd,str(fd)],cwd=root,input=g.encode(inputs),pass_fds=(fd,),capture_output=True,timeout=30)
        pending.seek(0)
        trials=[json.loads(line) for line in pending]
    if p.returncode:
        if re.fullmatch(rb'STOP [-0-9, ]+\n',p.stderr):print(p.stderr.decode().strip())
        raise ValueError
    require(not p.stderr and p.stdout.startswith(b'PASS '))
    stats=json.loads(p.stdout[5:])
    require(set(stats)==set('visits cold retries refusals completed'.split()))
    require(all(type(v) is int for v in stats.values()))
    require(stats['cold']==12 and stats['completed']==1 and stats['visits']==stats['retries']==6)
    require(len(trials)==stats['cold'] and [q['changed'] for q in trials]==[False,True]*6)
    for case in trials:
        require(set(case)=={'cp','changed','expected'})
        child=subprocess.run([*cmd,'--cold'],cwd=root,input=g.encode(dict(inputs,**case)),capture_output=True,timeout=20)
        require(child.returncode==0 and not child.stderr and child.stdout==b'PASS cold\n')
    print('PASS',json.dumps(stats,sort_keys=True))

if __name__=='__main__':
    try:run()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
