"""Show the changes a new proposal requires an independent reviewer to inspect.
Read only. No executable product, review or browser is invoked or approved.
"""
import json, re, sys
from hashlib import sha256
from pathlib import Path

root=Path(__file__).resolve().parents[3]
proof=root/'evidence/production/universal-effects/dev74'
def load(tag,reviewed):
    if not re.fullmatch('[a-z]+[0-9]+',tag):raise ValueError('Not a proposal')
    raw=(proof/tag/'proposal.json').read_bytes()
    d=json.loads(raw)
    if reviewed:
        old=json.loads((proof/tag/'review.json').read_bytes())
        if old['reviewer']!='chat4' or old['proposal']!=sha256(raw).hexdigest():raise ValueError('Review mismatch')
        print(tag,'approved' if old['accepted'] else 'returned')
    return d
def compare(old,new):
    before,after=load(old,True),load(new,False)
    for section in sorted(before.keys()|after.keys()):
        x=before.get(section)
        y=after.get(section)
        if x==y:continue
        if isinstance(x,dict) and isinstance(y,dict):
            changes=sorted(key for key in set(x)|set(y) if x.get(key)!=y.get(key))
            print(section,len(changes),'of',len(set(x)|set(y)),*changes)
        else:print('changed',section)
if __name__=='__main__':compare(*sys.argv[1:])
