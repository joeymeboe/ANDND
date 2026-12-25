from recheck import *
import subprocess
def run():
    selected={
    'expedition65/world':[(7,16,'local puzzle arithmetic'),(18,25,'party selection, log writer and movement predicates'),(40,40,'obsolete hooks'),(46,46,'class fallback dice')],
    'party73-pugilist':[(5,17,'local class level and subclass restrictions, state, modifier and combat profile')],
    'party73-cards':[(5,14,'retired party-specific deck initialization and projection')],
    'party73':[(5,36,'alternate party projection, roster filtering and capacity formula')],
    'world72':[(7,9,'alternate active ordering'),(13,13,'obsolete renderer exports')]}
    result=[]
    for name,spans in selected.items():
        path='game/'+name+'.js';m,b=current(path);z=b;lines=b.splitlines(True);r=[]
        for i,j,label in reversed(spans):
            a=len(b''.join(lines[:i-1]));c=len(b''.join(lines[:j]))
            replacement=''
            if name=='expedition65/world' and i==18:replacement="  const room=s=>pack.areas[s.area];\n"
            if name=='expedition65/world' and i==40:replacement="  throw Error('Retired expedition gameplay');\n"
            if name=='world72' and i==13:replacement=" throw Error('Retired campaign renderer');\n"
            z=z[:a]+replacement.encode()+z[c:]
            r.append(dict(start=a,end=c,line=i,endLine=j,unit='byte',sha256=digest(b[a:c]),operation='replace',replacement=replacement,symbol=label))
        subprocess.run(['node','--check'],input=z,check=True)
        result.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=r,kind='mixed',group='guidance',rules=['3','8','13'],preserve='Keep room prop descriptions, objective text, data, sealed conversion semantics, underlying shared rules, recovery envelopes, version checks and credits.',risk='Previously missing flame/touch and mount/project already threw. Keep load refusal explicit. No executable restore introduced. Dormant class and movement helpers unavailable.',approval=False))
    out=base/'4.1/projected-defaults-v2.jsonl'
    with out.open('w') as f:
        for item in result:rows(f,item)
    print(pin(out))
if __name__=='__main__':run()
