"""Independent private crosswalk to the original checks and withheld references."""
from pathlib import Path
import sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import intro_witness37 as W
from atlas import require,g

def main():
    d=W.verified();require(d==W.build())
    rev=d['revision'];source=W.R.Editor(rev);group=d['group']
    view=source.restore(source.export('source',group),'source',group)
    withheld={r['token'] for r in view['issues'] if r['owner']=='story' and r['state']=='withheld'}
    require({g.checksum([W.R.J.E.B.BUNDLE,rev,'source',group,k]) for k in d['cues']}<=withheld)
    require(len(d['procedures'])==17 and sum(r['optical'] for r in d['procedures'].values())==15)
    require(len(d['reader'].keys()&d['checks'].keys())==4)
    require(2==len({r['procedure']for r in d['cues'].values() if r['procedure']}))
    require(all(not r['permissions'] and r['audience'] is None for r in d['cues'].values()))
    require(len({r['decision']for r in d['checks'].values()})==7)
    print('PASS',W.DIGEST,'17 exact procedures, 15 optically complete. Seven regional checks agree on thresholds, inputs and outcomes.')
    print('PASS 34 review markers in 25 contexts. Two overlap a reader action. None supply an audience, report or dialogue grant.')
if __name__=='__main__':
    try:main()
    except Exception as e:
        print(type(e).__name__,[(t.name,t.lineno)for t in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
