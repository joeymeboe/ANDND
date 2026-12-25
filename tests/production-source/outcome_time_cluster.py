"""Rehearse cluster recovery without touching a real play, disk save or account."""
from pathlib import Path
import json
import os
import re
import subprocess
import sys
here=Path(__file__).resolve()
root=here.parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
from outcome_timeline import measurement
from outcome_program import BASE,FOLDER,encode,private


def run():
    def read(path):
        private(path.parent,True)
        private(path)
        return path.read_text()
    data=dict(base=read(BASE/'outcome-sources.json'),extension=read(FOLDER/'timing.json'),
              actors=read(BASE/'actor-cast-v1.json'),program=read(BASE/'outcome-program.json'),
              rules=read(BASE/'rules.json'),reading=encode(measurement()).decode())
    def check(phase):
        trial=subprocess.run(['node',str(here.with_name('outcome-clock-cluster.cjs')),phase,str(slot)],
                            pass_fds=(slot,),input=encode(data),capture_output=True,timeout=100)
        if trial.returncode:
            lines=re.findall(r'outcome-clock-cluster.cjs:\d+',trial.stderr.decode())[:8]
            raise SystemExit('Offline cluster check stopped '+str(lines))
        assert not trial.stderr
        return json.loads(trial.stdout)
    slot=os.memfd_create('isolated-monitor')
    try:
        warm=check('trial')
        os.lseek(slot,0,os.SEEK_SET)
        cold=check('cold')
        assert warm['expected']==cold['answers'] and len(cold['answers'])==7
    finally:
        os.close(slot)
    counts=warm['stats']
    counts['coldRestores']=len(cold['answers'])
    keys=set('factions goals memberships direct serviceOnly reviewedActors rejected unavailableReporting '
             'coldRestores replayHeads beforeFaults afterFaults unitSteps batches peakNotices '
             'notices stops overlaps audienceChecks readerLeaks permissions liveCalls'.split())
    assert set(counts)==keys and all(type(v) is int and v>=0 for v in counts.values())
    assert counts['permissions']==counts['readerLeaks']==counts['liveCalls']==0
    assert counts['unitSteps']==100 and counts['direct']==counts['memberships']==2
    print(json.dumps(counts,sort_keys=True))


if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Assertions required')
    try:run()
    except Exception as exc:
        tb=exc.__traceback__
        while tb.tb_next:tb=tb.tb_next
        raise SystemExit(type(exc).__name__+' at '+str(tb.tb_lineno)) from None
