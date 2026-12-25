"""Read independently from the pinned glyphs. Only aggregate results leave this test."""
import json,re,subprocess,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas_effects import build,select,REGIONS
from atlas import L,g,require,publish,trusted,PINS
PIN='bb863ec52d5550b8a7d60a0e827e8939758f7fe97e0cdea4edd8f9ab530e4919'
def run():
    units,layout,path=L.inputs()
    d=build()
    require(g.checksum(d)==PIN)
    cases={r['decision']:r for r in d['cases']}
    expected={c['reviewed']:(u,c) for u in units.values() for c in u['checks'] if c['check']['kind']=='save'}
    require(set(cases).isdisjoint(d['held']) and set(cases)|set(d['held'])==set(expected))
    totals=0;negatives=0
    with L.pdf.PdfDocument(path) as doc:
        for key,r in cases.items():
            u,c=expected[key]
            page=doc[u['pdf']-1];text=page.get_textpage()
            try:
                i,j=r['glyphs'][0],r['glyphs'][-1]
                excerpt=text.get_text_range(i,j-i+1)
                s=L.clean(excerpt)[0]
            finally:text.close();page.close()
            spec=r['payload']
            raw=L.clean(c['cue'])[0]
            require(s.startswith(raw+'taking') and s.endswith('damageonafailedsaveorhalfasmuchdamageonasuccessfulone'))
            numbers=list(map(int,re.findall(r'\d+',excerpt)))
            require(numbers==[c['check']['dc'],spec['mean'],spec['number'],spec['sides']])
            require(str(numbers[2])+'d'+str(numbers[3])+spec['category']+'damage' in s)
            require(sum(range(1,numbers[3]+1))*numbers[2]//numbers[3]==numbers[1])
            totals+=2*(numbers[2]*(numbers[3]-1)+1)
            start,stop=r['span']
            suffix=u['text'][start+len(c['cue']):stop]
            require(select(suffix,0) is not None)
            for bad in [suffix.replace('half','twice'),suffix.replace('failed','successful'),
                        suffix.replace(spec['category'],'unknown'),suffix[:-1],suffix.replace('d'+str(numbers[3]),'d1'),
                        suffix.replace('one.', 'one if allowed.'),suffix.replace('taking ','taking 0')]:
                require(select(bad,0) is None)
                negatives+=1
    publish('atlas-effects',d)
    files={k:g.encode(trusted(f,digest)).decode() for k,f,digest in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',REGIONS),('rules','rules',PINS['rules'])]}
    raw=g.encode(trusted('atlas-effects',PIN)).decode()
    process=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
                           input=g.encode(dict(files=files,raw=raw)),capture_output=True)
    require(process.returncode==0 and not process.stderr and process.stdout.startswith(b'PASS '))
    stats=json.loads(process.stdout[5:])
    require(stats['branches']==8 and stats['applied']==0 and stats['totals']==stats['restores']==stats['retries']==totals)
    print('PASS',json.dumps(dict(stats,forms=len(cases),otherSaves=len(d['held']),syntaxDenials=negatives),sort_keys=True))
if __name__=='__main__':
    try:run()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
