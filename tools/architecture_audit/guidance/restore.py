"""Neutralize historical rehydration at actual executable entry points, keep raw assertions."""
from recheck import *
import subprocess
def run():
    blocked='Retired client cannot establish gameplay acceptance. Review the shared game fixture.'
    shell='echo "'+blocked+'" >&2; exit 1'
    specs=[
        ('tests/legacy-page.cjs',1,19,"'use strict';\nthrow Error('"+blocked+"');",'Loads 0.41 original and emits a new executable in CWD or temporary directory from archived APK, including automatic fallback for both standing interaction checks. Preserve pinned-android-html.cjs as a read-only comparison helper.'),
        ('tests/independent.sh',56,58,'  '+shell,'Renames the current client, emits the 0.41 game and validates it as the final browser run. Keep all preceding checks.'),
        ('tests/production-dm-browser.sh',9,9,shell,'Rehydrates retired 0.41 UI after changing into sandbox. Preserve test bodies.'),
        ('tests/legacy06/run.sh',9,10,shell,'Copies two standalone practice clients, extracts an APK into a playable document and immediately runs them.'),
        ('tests/legacy-ui.sh',7,7,shell,'Requires an independent BellQuest client to succeed. Retain all downstream checks in the archive.')]
    doc={x['path']:x for x in json.loads((base/'1.5/recovery.json').read_text())['items']}
    path=base/'4.1/projected-restore.jsonl'
    with path.open('w') as dest:
        for name,start,end,replacement,reason in specs:
            m,b=current(name);assert digest(b)==doc[name]['sha256']
            lines=b.splitlines(True)
            a,c=len(b''.join(lines[:start-1])),len(b''.join(lines[:end]))
            rep=replacement+'\n';after=b[:a]+rep.encode()+b[c:]
            subprocess.run(['node','--check'] if name.endswith('cjs') else ['bash','-n'],input=after,check=True)
            rows(dest,dict(path=name,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(after),ranges=[dict(start=a,end=c,line=start,endLine=end,unit='byte',sha256=digest(b[a:c]),operation='replace',replacement=rep,symbol=reason)],kind='mixed',group='guidance',rules=['3','22','32','34'],preserve='Retain actual frame and movement assertions, archive digests and fixtures. No AGENTS change.',risk='Required interaction tests continue to fail closed without an explicit shared fixture. Their UI assertions reference removed controllers. Rebind before using as release evidence.',approval=False))
    print(pin(path))
if __name__=='__main__':run()
