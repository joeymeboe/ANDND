"""Narrow only the public protocol acceptance boundary, never internal replay, service or signed files."""
from recheck import *
import subprocess
def run():
    specs={
    'android/src/io/joey/briarwick/ZeroLink.java':{
        190:'            if (!("hello".equals(op) || "resume".equals(op)',
        192:'                    || "content-index".equals(op) || "content-read".equals(op)'},
    'campaign/session-zero44.cjs':{138:"        if(q.op!=='resume')"},
    'campaign/session-desktop40.cjs':{837:"        if(!['resume','rules-capability'].includes(q.request?.op))throw Error('Unavailable');\n        if(session.longResume?.(q.request))await send({kind:'replaying',id});"}}
    f=base/'4.1/projected-ingress.jsonl';checks={};items=[]
    for path,changes in specs.items():
        m,b=current(path);lines=b.splitlines(True);z=b;ranges=[]
        for i,text in sorted(changes.items(),reverse=True):
            l,r=len(b''.join(lines[:i-1])),len(b''.join(lines[:i]))
            rep=text+'\n';assert rep.encode()!=b[l:r]
            z=z[:l]+rep.encode()+z[r:]
            ranges.append(dict(start=l,end=r,line=i,endLine=i,unit='byte',sha256=digest(b[l:r]),operation='replace',replacement=rep,symbol='Reject foreground remote gameplay at transport boundary. Retain earlier reader resume and all explicit non-gameplay protocols.'))
        if path.endswith('java'):
            def allowed(data):return set(re.findall(r'"([a-z-]+)"\.equals\(op\)',data.decode()))
            assert allowed(b)-allowed(z)=={'new','choose','rules','content-play'}
            assert allowed(z)-allowed(b)==set()
            checks[path]=dict(removed=sorted(allowed(b)-allowed(z)),preserved=sorted(allowed(z)),scope='source comparison only, no Android compile')
        else:
            subprocess.run(['node','--check'],input=z,check=True)
            zero='zero44' in path
            guard=(changes[138]+'return false;return true;' if zero else changes[837].splitlines()[0]+'return true;')
            body='const check=q=>{try{'+guard+'}catch{return false}};const ops=["resume","rules-capability","new","choose","rules","walk","content-play"];console.log(JSON.stringify(ops.filter(op=>check({op,request:{op}}))))'
            checks[path]=json.loads(subprocess.run(['node','-e',body],capture_output=True,check=True).stdout)
            assert checks[path]==(['resume'] if zero else ['resume','rules-capability'])
        items.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=ranges,kind='mixed',group='guidance',approval=False,rules=['3','7','8'],preserve='No change to identity, checkout service configuration, TLS, non-game commands, update feed, live and rollback deployment, local worker, map authoring, inline replay or validation.',risk='Older clients cannot dispatch new or mutate games on a future host. Refuse promotion without upgrade and recovery review. Existing live service is excluded.'))
    with f.open('w') as dest:
        for x in items:rows(dest,x)
    (base/'4.1/projected-ingress-proof.json').write_text(json.dumps(dict(sha=pin(f),checks=checks,scope='Only the network and folder receiving boundary. playReply stays available to deterministic authoring and migration checks, never as implicit network fallback.'),indent=1))
    print(pin(f),checks)
if __name__=='__main__':run()
