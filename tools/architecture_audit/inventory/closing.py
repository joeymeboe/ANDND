"""Incremental joins for artifacts matched to additional build provenance."""
from supplement import *
delta=base/'1.3/builds.jsonl'
review=base/'1.4/builds.jsonl'
def final_policy(m):
    status,reason=policy(m)
    if status!='unresolved': return status,reason
    p=m['path']
    if re.fullmatch(r'private/(?:android|android/next/private/android|death-house-playthrough/r1/1\.3/android)/build\.[\w-]+/(?:classes/[\w/$.-]+\.class|(?:assets/ANDND-Play\.html|host\.jar|(?:game|fixture|aligned)\.apk|resources\.zip|dex/classes\.dex))',p):return 'approved','build class or fixture'
    if re.fullmatch(r'draft/update-host/io/joey/[\w/.$-]+\.class',p):return 'approved','draft host'
    if re.fullmatch(r'private/zerotier44/release[0-9]+[a-z]?/(?:game/[\w./-]+\.(?:css|svg|json)|campaign/dm-spell-[\w-]+\.json)',p):return 'approved','desktop style or spell data'
    if re.fullmatch(r'private/zerotier44/release[0-9]+[a-z]?/private/mapmaking/v2/live/(?:current|(?:indexes|objects)/[a-f0-9]{64})\.json',p):return 'protected','licensed staged map data'
    if re.fullmatch(r'private/(?:android|death-house-playthrough/r1/1\.3/android)/build\.[\w-]+/[\w./-]+\.(?:idsig|flat)',p):return 'protected','build metadata'
    if p.startswith('private/automation-reports/'):return 'protected','internal coordination records'
    if p.startswith('private/local-agents/') and not p.endswith(('.js','.cjs','.py','.sh','.md','.html','.json','.zip','.gz')):return 'protected','agent cache or mixed state'
    if p.startswith('private/phone/'):return 'protected','mixed phone state'
    if p.startswith('private/death-house-offline/') and not p.endswith(('.js','.cjs','.py','.sh','.md','.html')):return 'protected','offline state and authored content'
    return status,reason
if __name__=='__main__':
    counts=collections.Counter()
    with delta.open('w') as out,review.open('w') as f:
        for m in read(entries):
            status,why=final_policy(m)
            if (status,why)==policy(m):continue
            f.write(row(dict(id=m['id'],path=m['path'],status=status,reason=why)))
            counts[why]+=1
            if status!='approved':continue
            data=content(m,final_policy)
            r=dict(id=m['id'],path=m['path'],parent=None,origin=why)
            reader.budget=[512*1024**2]
            reader.inspect(r,data,out)
    print(counts)
