"""Reproduce the measured interval without exposing source content."""
import sys
from pathlib import Path
import subprocess
from hashlib import sha256
import json
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
from outcome_timeline import measurement, BASE, FOLDER
from roster_v2 import encode, private

def read(file):
    private(file)
    return file.read_text()

def run():
    entry=measurement()
    text=encode(entry)
    assert sha256(text).hexdigest()=='648798d8e84ee1a657442f5563185458ee7de4b98b2524af722cac357028d54c'
    data=dict(program=read(BASE/'outcome-program.json'),actors=read(BASE/'actor-cast-v1.json'),
              base=read(BASE/'outcome-sources.json'),extension=read(FOLDER/'timing.json'),reading=text.decode())
    trial=subprocess.run(['node',str(Path(__file__).with_name('outcome-timeline.cjs'))],
                          input=encode(data),capture_output=True,timeout=80)
    assert trial.returncode==0 and not trial.stderr
    counts=json.loads(trial.stdout)
    assert set(counts)=={'trials','journal','reviews','refusals','furthest','permissions'}
    assert all(type(v) is int for v in counts.values())
    print('PASS',json.dumps(dict(counts,approvedPairs=len(entry['matches'])),sort_keys=True))
    print('LIMIT two corroborated source amounts, one separate duration ledger. No regional travel costs, activation or campaign grants.')

if __name__=='__main__':
    try:run()
    except Exception as e:
        tb=e.__traceback__
        while tb.tb_next:tb=tb.tb_next
        raise SystemExit('Timeline check stopped at line '+str(tb.tb_lineno)) from None
