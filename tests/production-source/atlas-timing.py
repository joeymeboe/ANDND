"""Check direct glyph evidence and the scheduler without calendar or real time."""
from pathlib import Path
import sys,json,subprocess,re
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas_timing import build,source,measure,FOLDER,require,g,L
from atlas_ocr import seal

def verify():
    data=build()
    require(seal(FOLDER,'timing.json',data)=='0d7ed855afcb76f46ece43d2bbf38dfff61c6d882eef8f8390c1143ad5458770')
    original=source()
    units=L.inputs()[0]
    rows={item['id']:item for item in original['times']}
    counts=dict(prior=len(data['prior']),held=len(data['held']),added=len(data['approved']),grammar=0)
    for ident,row in data['approved'].items():
        q=rows[ident];proof=q['evidence']
        label=units[q['unit']]['text'][proof['start']:proof['end']].lower()
        require(not q['amount'] and row['proof']['proof']['allOptical'] and row['region']==q['region'])
        op,number,unit=label.split()
        item=row['measure']
        require(op==item['operator'] and op in ('takes','in','for'))
        require(item['scale']=={'week':604800,'day':86400,'hour':3600}[unit.rstrip('s')])
        if 'd' in number:require(list(map(int,number.split('d')))==[item['number'],item['sides']])
        elif number in ('a','an'):require(item['constant']==1)
        else:require('one two three four five six seven eight nine ten eleven twelve'.split().index(number)+1==item['constant'])
        for prefix,suffix in [('at most ',''),('',' or more'),('approximately ',''),('',' until corrected')]:
            require(measure(prefix+label+suffix,len(prefix),len(prefix+label)) is None)
            counts['grammar']+=1
    require((counts['prior'],counts['added'],counts['held'])==(61,4,79))
    p=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
          input=g.encode(dict(base=(g.WORK/'outcome-sources.json').read_text(),extra=g.encode(data).decode())),capture_output=True)
    if p.returncode:
        if re.fullmatch(rb'STOP [0-9, ]+\n',p.stderr):print(p.stderr.decode().strip())
        raise ValueError
    require(not p.stderr and p.stdout.startswith(b'PASS '))
    stats=json.loads(p.stdout[5:])
    require(set(stats)==set('refusals restores trials retries priorHeads'.split()))
    require(all(type(v) is int for v in stats.values()))
    print('PASS',json.dumps(dict(stats,**counts,grants=0),sort_keys=True))
if __name__=='__main__':
    try:verify()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
