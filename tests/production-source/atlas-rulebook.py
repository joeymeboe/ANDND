"""Validate direct private declarations and check them against the existing local writer."""
from pathlib import Path
import json,re,subprocess,sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas import g,require,trusted,PINS
import atlas_rulebook as R
def run():
    data=R.verified()
    require(R.build()==data and not data['permissions'])
    records,refs,_,raw=R.inputs()
    ids={r['id']:R.key(r['kind'],r['id']) for r in records}
    by={ids[r['id']]:r for r in records}
    require(len(data['observed'])==12 and all(d['shared'] for d in data['observed']))
    require(len(data['rules'])==19 and len(data['items'])==6)
    for ident,row in {**data['items'],**data['rules']}.items():
        original=by[ident]
        require(row['source']==g.checksum(original) and original['basis']=='explicit')
        ref,=[x for x in refs if x['id']==original['id']]
        require(set(row['refs'])=={ids[k] for k in ref['refers_to'].split()})
        if 'inferred' in row:
            require(set(row['inferred'])=={ids[k] for k in ref['used_by'].split() if by[ids[k]]['kind']=='route'
                and by[ids[k]]['data'].get('rule')==original['id']})
            require(all(by[k]['basis']=='inferred' for k in row['inferred']))
        if row['kind']=='item':
            require(row['at']==ids[original['data']['at']])
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',R.REGIONS),('rules','rules',PINS['rules'])]}
    proc=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
          input=g.encode(dict(files=files,raw=g.encode(data).decode(),branches=g.encode(R.read()).decode())),capture_output=True)
    if proc.returncode and re.fullmatch(rb'[0-9,]+',proc.stderr):print(proc.stderr.decode())
    require(not proc.returncode and not proc.stderr)
    counts=json.loads(proc.stdout)
    require(set(counts)==set('matched missed withheld unknown dimensions items returns comparisons reloads retries refusals'.split()))
    require(all(type(v) is int for v in counts.values()) and counts['matched']>0)
    print('PASS explicit source contracts',json.dumps(counts,sort_keys=True))
    print('18 rules, 1 feature, 6 items, 12 observed decisions. No travel, transfer to play, or disclosure.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
