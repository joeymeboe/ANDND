"""Reconcile every enabled sheet, cue, branch and issue without publishing private content."""
import json,sys,subprocess,re
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_branchbook as book
from atlas import require,trusted,g,PINS,L
from atlas_ocr import seal

def run():
    require(seal(book.FOLDER,'branchbook.json',book.build())==book.BRANCHBOOK)
    data=book.read()
    units,layout,_=L.inputs()
    groups={x['group']:x['review'] for x in layout['groups'] if x['review']}
    require(data['scopes'].keys()==groups.keys())
    claims={x['id']:x for x in trusted('atlas-claims',book.CLAIMS)['markers']}
    tests={q['id']:q for q in trusted('regions-v2',book.REGIONS)['tests']}
    counts=Counter()
    for region,r in data['scopes'].items():
        require(set(groups[region])==r['units'].keys())
        for unit,page in r['units'].items():
            require(page['source']==units[unit]['pin'])
            for marker,why in page['issues']:
                require(claims.pop(marker)['unit']==unit and why)
                counts['issues']+=1
            for name in page['decisions']:
                q=tests.pop(name)
                require(q['unit']==unit and q['region']==region)
                row=data['rows'][name]
                for b,field in zip(row['branches'],['failBranch','passBranch'],strict=True):
                    require((b['type']=='unspecified')==(q[field] is None))
                for c in row['conditions']:counts[c['role']]+=1
    require(not claims and not tests and not data['permissions'])
    cases=book.checked()
    for name,pair in data['alternatives']['pairs'].items():
        prop=pair['proposition']
        require(pair['positive']==cases['rows'][name]['effect']['pin'])
        text=units[pair['unit']]['text']
        neg=pair['negative']
        require(text[neg['start']-11:neg['start']]=='Otherwise, ')
        for value in (True,False,None):
            expected=None if value is None else pair['positive'] if value else neg['pin']
            require(book.compare_pair(name,prop,value)==expected)
            counts['pairChecks']+=1
        for args in [(name,prop,1),(name,prop,0),(name,'other',True),('other',prop,False)]:
            try:book.compare_pair(*args)
            except ValueError:counts['pairRefusals']+=1
            else:raise AssertionError
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',book.REGIONS),('rules','rules',PINS['rules'])]}
    proc=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
          input=g.encode(dict(files=files,raw=g.encode(data).decode())),capture_output=True)
    if proc.returncode:
        if re.fullmatch(rb'STOP [0-9, ]+\n',proc.stderr):print(proc.stderr.decode().strip())
        raise ValueError
    require(not proc.stderr and proc.stdout.startswith(b'PASS '))
    stats=json.loads(proc.stdout[5:])
    require(set(stats)==set('records linked fail pass formulas withheld unwritten people refusals'.split()))
    require(all(type(v) is int for v in stats.values()))
    print('PASS',json.dumps(dict(stats,**counts,groups=len(groups),pages=len(units),runtime=0),sort_keys=True))
    print('PASS guarded outcomes',book.BRANCHBOOK)
if __name__=='__main__':
    try:run()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
