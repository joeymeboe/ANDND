"""Check the two handoffs for accidental project-private identifiers."""
import json
import re
from pathlib import Path
from frozen_release import frozen_game

ROOT=Path(__file__).resolve().parents[1]
base=ROOT/'private/campaigns/conversion'


def require(ok):
    if not ok:
        raise ValueError('Private boundary check failed')


def main():
    review=json.loads((base/'review.json').read_bytes())
    # The values themselves and the affected paths stay inside the check.
    blacklist={str(ROOT).encode(),b'file:'+b'//',b'/home/'+b'joey/',b'private/campaigns/'+b'curse-of-strahd/'}
    for row in review['rows']:
        for field in ['id','trigger','pageHash','stripHash','limit']:
            blacklist.add(row[field].encode())
    blacklist.update({(base/'review.sha256').read_text().strip().encode(),
                      (base/'trials.json').read_bytes(),(base/'checks.json').read_bytes()})
    for p in [base,*base.rglob('*')]:
        require(not p.is_symlink() and p.stat().st_mode & 0o077==0)
    ids = []
    for folder in sorted(base.glob('*/review.json')):
        record = json.loads(folder.read_bytes())
        for r in record['rows']:
            ids.append(re.escape(r['id'].encode()))
            blacklist.update(r[k].encode() for k in ('pageHash','stripHash','limit','trigger','cue'))
            for outcome in (r['onPass'],r['onFail']):
                if outcome:
                    blacklist.add(outcome['fact'].encode())
            if 'modifier' in r:
                for p in [*r['all'],r['modifier']]:
                    blacklist.add(json.dumps(p['key']).encode())
        conditions = folder.parent/'conditions.json'
        if conditions.exists():
            for gate in json.loads(conditions.read_bytes())['gates']:
                for p in gate['all']:
                    blacklist.add(json.dumps(p['key']).encode())
    label = re.compile(rb'(?<![a-zA-Z0-9_])(?:'+b'|'.join(ids)+rb')(?![a-zA-Z0-9_])') if ids else None
    for pin in base.rglob('*.sha256'):
        blacklist.add(pin.read_bytes().strip())
    for path in [base/'outcomes.json',base/'outcome-trials.json',base/'links.json']:
        if path.exists():
            blacklist.add(path.read_bytes())
    paths=[path for k in ('campaign-conversion','rules-expansion')
           for path in (ROOT/'design').glob(k+'*.md')]
    for zone in ['conversion','rules-expansion']:
        for subtree in ['evidence','campaign']:
            paths.extend(p for p in (ROOT/subtree/zone).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
        paths.extend(f for f in (ROOT/'tests').glob(zone+'*') if f.is_file())
    for p in paths:
        data=p.read_bytes()
        require(all(secret not in data for secret in blacklist))
        require(not label or not label.search(data))
    # Later releases replace the working HTML. Inspect both artifacts separately.
    for page in (frozen_game(), (ROOT/'ANDND-Play.html').read_bytes()):
        require(page and all(secret not in page for secret in blacklist))
        # Games can have unrelated short CSS codes. Check quoted identifiers.
        require(all(b'"'+key+b'"' not in page for key in ids))
    print('PASS private permissions and identifier scans for public files, frozen 0.16 and the current game.')


if __name__=='__main__':
    try:
        main()
    except Exception:
        raise SystemExit('FAIL isolated material check. Review locally.') from None
