"""Explicit clearance by source type and provenance, before any content read."""
from scan import *
import re
entries=base/'1.2/entries.jsonl'
approved=base/'1.4/classification.jsonl'
source=set('py js cjs mjs sh java css html xml md service json svg gitignore'.split())
sensitive=re.compile(r'(^|/)(?:\.(?:env|aws|git|ssh|codex|agents)(?:/|$)|(?:signing|phone-campaigns|phone-expeditions|phone-content|credentials?|secrets?|saves?|pending|queues?|speech|transcripts?|player-data|keyring|tokens?|passwords?|pairing|updates|chats?)(?:/|$)|[^/]*\.(?:key|pem|jks|p12|keystore|der|crt|sqlite|db)$)',re.I)
stage=re.compile(r'private/zerotier44/release[0-9]+[a-z]?/(?:campaign|game|tests)/[\w./-]+\.(?:c?js)$')
def classify(m):
    p=m['path']
    if m['root']!='checkout': return 'protected','external unit'
    if m['kind']!='file': return 'metadata',m['kind']
    if m['nlink']!=1: return 'protected','alias'
    if p.startswith('private/architecture-audit/'): return 'protected','audit output'
    if re.fullmatch(r'private/zerotier44/updates/[0-9a-f]{64}\.apk',p): return 'approved','publisher immutable APK'
    if sensitive.search(p): return 'protected','storage or identity'
    if re.fullmatch(r'private/work-handoffs/attempts/[a-f0-9]{32}/(?:campaign|game|android|tests|design|evidence)/[\w./-]+\.(?:c?js|py|sh|java|md|css|xml|html)',p): return 'approved','handoff source copy'
    if re.fullmatch(r'private/(?:android|death-house-playthrough/r1/[\w.-]+/android)/build\.[\w-]+/(?:resources\.zip|(?:game|aligned|signed)\.apk|[\w./-]+\.(?:class|dex|java))',p): return 'approved','build intermediate'
    if re.fullmatch(r'private/android/next/android/[\w./-]+\.(?:c?js|py|sh|java|xml)',p): return 'approved','build stage'
    if p=='private/android/build.sh': return 'approved','release wrapper'
    if p.startswith('private/local-agents/paperclip/node_modules/') and p.endswith('/AGENTS.md'): return 'approved','vendor templates'
    if p.startswith('private/mapmaking/source63-v2/runtime/'): return 'protected','third-party runtime'
    if '/node_modules/' in p: return 'protected','dependency or mixed installed package'
    if stage.fullmatch(p): return 'approved','desktop stage code'
    if p.startswith('private/'):
        if p.endswith(('.py','.cjs','.js','.java','.sh','.html','.md')): return 'unresolved','private code or guidance, provenance required'
        if '/blobs/' in p or '/backups/' in p: return 'unresolved','inactive opaque restore input'
        if p.endswith(('.apk','.zip','.tar','.gz','.jar')): return 'unresolved','unverified package'
        return 'unresolved','private provenance'
    ext=p.rsplit('.',1)[-1].lower()
    if p.startswith(('android/','campaign/','design/','examples/','game/','handoffs/','tests/','tools/','views/','draft/','art/','renders/')):
        if ext in source: return 'approved','project source'
        if ext in {'png','jpg','wav','ttf','blend','zip','blend1'}: return 'approved','immutable art or export'
    if p.startswith('evidence/') and ext in {'md','cjs','py','sh','js','json','html'}: return 'approved','public evidence'
    if '/' not in p:
        if ext in {'md','gitignore','html'}: return 'approved','project source'
        if re.fullmatch(r'(ANDND|Briarwick)[-\w.]*\.(apk|zip|png|blend|txt)',p): return 'approved','published artifact'
    return 'unresolved','review provenance'
def content(m,policy=classify):
    """Open from cwd using no-follow directory descriptors and compare to scan."""
    if policy(m)[0]!='approved': raise PermissionError
    parts=m['path'].split('/')
    if any(x in {'','.','..'} for x in parts): raise PermissionError
    flags=os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK
    fd=os.open('.',flags|os.O_DIRECTORY)
    try:
        for i,name in enumerate(parts):
            nxt=os.open(name,flags|(os.O_DIRECTORY if i<len(parts)-1 else 0),dir_fd=fd)
            os.close(fd)
            fd=nxt
        def verify():
            st=os.fstat(fd)
            if any(getattr(st,'st_'+k)!=m[k] for k in 'dev ino mode size mtime_ns ctime_ns nlink'.split()):
                raise ValueError('input changed')
        verify()
        with os.fdopen(fd,'rb',closefd=False) as f: data=f.read()
        verify()
        return data
    finally: os.close(fd)
def tests():
    cases=['private/signing/file.js','private/phone-campaigns/test.js','private/phone-expeditions/a','private/zerotier44/updates/data','game/secrets/a.js','tests/queue/a.js','tools/.env','tools/cache.jks','game/pending/a.js','game/saves/a.js','campaign/speech/user.js','tests/credentials/a.js','tools/keyring/key.js']
    for p in cases:
        m=dict(path=p,root='checkout',kind='file',nlink=1)
        assert classify(m)[0]=='protected'
        try: content(m)
        except PermissionError: pass
        else: raise AssertionError()
    assert classify(dict(m,path='campaign/session-zero44.cjs'))[0]=='approved'
    return len(cases)
if __name__=='__main__':
    checks=tests()
    counts=collections.Counter()
    reasons=collections.Counter()
    with approved.open('w') as f:
        for m in read(entries):
            status,reason=classify(m)
            counts[status]+=1
            reasons[reason]+=1
            f.write(row(dict(id=m['id'],path=m['path'],status=status,reason=reason)))
    print(counts,reasons)
    save(base/'1.4/protection.json',dict(entries=sha(entries.read_bytes()),classification=sha(approved.read_bytes()),counts=counts,reasons=reasons,tests=checks,interfaces={
        'campaign/session-zero44.cjs':'private/{zerotier44,phone-content,phone-campaigns,phone-expeditions} and adapter root',
        'campaign/offline/release/stage.cjs':'deployed desktop stage campaign/game code only, mapped live root excluded',
        'android/build.sh':'private/signing','android/publish.py':'private/zerotier44/updates',
        'android/src/io/joey/briarwick':'WebView localStorage, SharedPreferences zero-link and updates outside checkout'}))
