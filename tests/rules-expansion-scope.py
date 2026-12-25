"""Read-only scope audit. Emit counts, no campaign paths or individual cues."""
from pathlib import Path
from hashlib import sha256
import json
from frozen_release import frozen_game

root = Path(__file__).resolve().parents[1]

def require(ok):
    if not ok:
        raise ValueError("scope mismatch")

def check():
    frozen_game()
    queue = root / 'private/campaigns/stage8/queue'
    raw = (queue/'review-queue.json').read_bytes()
    require(sha256(raw).hexdigest() == 'a8688b9de686e4f4edb3749fc5d64f0af1bf4926201399fdfc16334b708254ba')
    data = json.loads(raw)
    summary = json.loads((queue/'summary.json').read_bytes())
    pages = list(data['pages'].values())
    missing = set()
    affected = set()
    families = ['check.ability', 'check.other', 'check.passive', 'check.save']
    for row in pages:
        require(row['authority']=='review-only' and not row['active'] and not row['approved'])
        missing.update(k for k in row['requirements'] if data['rules'][k]=='missing')
    require(len(pages)==190 and len(missing)==19 and missing.issuperset(families))
    counts=[]
    for k in families:
        hits = {p['pdf'] for p in pages if k in p['requirements']}
        require(hits==set(summary['pagesByFeature'][k]))
        counts.append(len(hits))
        affected.update(hits)
    require(counts == [45,46,33,41] and len(affected)==106)
    print("PASS 0.16 release checksums and pinned intake. 190 unapproved pages, 19 missing families.")
    print("PASS leads on 45 ability, 46 additional skill, 33 passive and 41 save pages. Union 106. No approvals.")
if __name__ == '__main__':
    try:
        check()
    except Exception:
        raise SystemExit("FAIL check the local baseline or queue before proceeding") from None
