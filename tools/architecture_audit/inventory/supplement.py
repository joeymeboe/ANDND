"""Additional producer-specific permissions against the same frozen snapshot."""
import members as reader
from protect import *
part=base/'1.3/supplement.jsonl'
extra=base/'1.4/supplement.jsonl'
def policy(m):
    status,why=classify(m)
    if status!='unresolved': return status,why
    p=m['path']
    if re.fullmatch(r'private/zerotier44/release\d+[a-z]?/(?:ANDND-Play\.html|game/index\.html|tests/release-audit\.py)',p): return 'approved','desktop staged bundle'
    if re.fullmatch(r'private/(?:android|death-house-playthrough/r1/[\w.-]+/android)/build\.[\w-]+/(?:host\.jar|assets/ANDND-Play\.html|assets/house-worker\.js|(?:unsigned|unaligned)\.apk)',p): return 'approved','android/build.sh asset'
    if re.fullmatch(r'private/android/(?:next/)?(?:ANDND-[\d.]+(?: \(1\))?|smoke|pre-rename-test)\.apk',p): return 'approved','historical build'
    if re.fullmatch(r'(?:game|draft/rebuild/game)/scene\.bin',p): return 'approved','game/export.py scene'
    if re.fullmatch(r'evidence/[\w./-]+\.(?:patch|sha256|txt|csv|png|jsonl|ndjson|svg|wav|tap)',p): return 'approved','published proof'
    if re.fullmatch(r'private/work-handoffs/attempts/[a-f0-9]{32}/(?:campaign|game|android|tests|design|evidence)/[\w./-]+\.json',p): return 'approved','handoff source data'
    if p.startswith('private/') and p.endswith(('.png','.jpg','.wav','.webp','.pdf','.blend','.ttf','.woff2','.mp3','.jpeg')):
        return 'protected','art, render or mixed media'
    if p.startswith('private/') and p.endswith(('.log','.sqlite3','.sqlite3-wal','.sqlite3-shm','.db','.ndjson','.jsonl','.trace','.bak')):
        return 'protected','history or mixed data'
    return status,why
if __name__=='__main__':
    counts=collections.Counter()
    cached={}
    with part.open('w') as out,extra.open('w') as f:
        for m in read(entries):
            status,why=policy(m)
            if (status,why)==classify(m):continue
            f.write(row(dict(id=m['id'],path=m['path'],status=status,reason=why)))
            counts[why]+=1
            if status!='approved':continue
            data=content(m,policy)
            r=dict(id=m['id'],path=m['path'],parent=None,origin=why)
            reader.budget=[512*1024**2]
            reader.inspect(r,data,out)
    print(counts)
