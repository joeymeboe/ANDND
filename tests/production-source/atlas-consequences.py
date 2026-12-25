"""Load the authorized local references. Child output is restricted to numeric totals."""
import sys,json,re,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas import L,g,require,PINS,trusted
from atlas_effects import REGIONS
from atlas_ocr import FOLDER
from atlas_lexicon import lexicon,locate

def source():
    index=root/'private/campaign-search/DND-files.tsv'
    book=Path(index.read_text().splitlines()[6921].split('\t')[5])
    require(g.digest(book)=='1eaec135c30e7adc30f48cbe0ecf6a636e988d0262724058ad9046846f0798ed')
    with L.pdf.PdfDocument(book) as doc:
        for page,terms in [(197,['resistanceandthenvulnerability','halved','doubled','instantdeath',
                            'remainingdamage','hitpointmaximum','stabilizingacreature']),
                           (198,['temporaryhitpoints','lostfirst','healing','regain','consciousness'])]:
            pg=doc[page];text=pg.get_textpage()
            try:body=re.sub('[^a-z]','',text.get_text_bounded().lower())
            finally:text.close();pg.close()
            require(all(x in body for x in terms))
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',REGIONS),('rules','rules',PINS['rules'])]}
    base=trusted('atlas-effects','bb863ec52d5550b8a7d60a0e827e8939758f7fe97e0cdea4edd8f9ab530e4919')
    path=FOLDER/'dice.json'
    g.src.ensure_private(FOLDER,True)
    g.src.ensure_private(path)
    require(g.digest(path)=='739cf598ab872ef2b9eee82c7e47c2565159c274a01eff2b4a5f264d18889424')
    data=g.read(path)
    require(data['cases'][:4]==base['cases'])
    units,layout,_=L.inputs()
    words=lexicon(units,layout)
    require(len(data['cases'])==6)
    for case in data['cases']:
        require(locate(words[case['unit']],*case['span']))
    return g.encode(dict(files=files,raw=g.encode(data).decode(),original=g.encode(base).decode()))

def run():
    p=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,input=source(),capture_output=True)
    if p.returncode:
        if re.fullmatch(rb'STOP [0-9, ]+\n',p.stderr):print(p.stderr.decode().strip())
        raise ValueError
    require(not p.stderr and p.stdout.startswith(b'PASS '))
    stats=json.loads(p.stdout[5:])
    require(set(stats)==set(('adjustments dead disadvantage down fail finalRevision forms pass projectionChecks recoveries '
                              'refusals restores retries stable transitions').split()))
    require(all(type(v) is int for v in stats.values()) and stats['forms']==6 and stats['transitions']==6)
    print('PASS',json.dumps(stats,sort_keys=True))
if __name__=='__main__':
    try:run()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
