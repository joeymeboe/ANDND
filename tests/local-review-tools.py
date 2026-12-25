"""Retain the blind review counterexample without changing sealed pilot scores."""
import copy
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.local_agents import review_tools as checks, trialcases
from tools.local_agents.proposals import digest


def main():
    specs=trialcases.build()
    hidden=trialcases.holdouts()
    tested=0
    for case,fn in [("J05",checks.preview_delta),("J07",checks.evidence_pair),("J08",checks.replay_diff)]:
        for data,expected in specs[case]["cases"]+hidden[case]:
            before=copy.deepcopy(data)
            assert digest(fn(data))==digest(expected) and data==before
            tested+=1
    rows=[["u","a","reader","1"],["v","a","reader","2"],
          ["v","a","replay","3"],["u","a","replay","4"]]
    assert checks.evidence_pair(dict(revision="a",rows=rows))==["2","3"]
    print(tested+1,"post-review checks passed")


if __name__=="__main__":
    main()
