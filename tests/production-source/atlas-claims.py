"""Independent conditions, glyphs, source references and unlinked thresholds."""
from pathlib import Path
from collections import Counter
import re,sys,json,subprocess
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas_claims import compile_review
from atlas import require,publish,L,g,get

def run():
    units,layout,path=L.inputs()
    d=compile_review()
    require(g.checksum(d)=='285972d937fe1ea55583ae4af0838eb8cc49c92898a90c87755f7692d658c6a0')
    totals=Counter()
    expected={(u['id'],name,n) for u in units.values() for name,hits in u['markers'].items() for n in hits}
    reverse={r:entry['unit'] for entry in d['dependencies'].values() for r in entry['uses']}
    require(len(reverse)==sum(len(entry['uses']) for entry in d['dependencies'].values()))
    groups={u:section['units'] for section in get('regions')['regions'] for u in section['units'] if u in units}
    # Recreate independent endpoint candidates from the unit index, without
    # consulting the compiled target table or trust decision.
    titles=g.read(g.STAGE/'register.json')['sections']
    for obj in d['markers']:
        k=obj['unit']; u=units[k]; i=obj['offset']; j=obj['end']; text=u['text'][i:j]
        expected.remove((k,obj['kind'],i))
        a,b=obj['span']
        require(a<=i<j<=b and re.fullmatch(g.MARKERS[obj['kind']],text,re.I))
        if obj['kind']=='dependency':
            if not obj['target']:
                require(obj['id'] not in reverse and obj['reason'] in ('outside','ambiguous-anchor','image'))
                totals['unlinked']+=1
                continue
            target=reverse.pop(obj['id'])
            require(target in units and obj['location'])
            if text.lower().startswith('see'):
                require(text.split()[-1].lower() in [key.lower() for key in units[target]['keys']])
            else:
                require(units[target]['pdf']==min(units[z]['pdf'] for z in groups[target] if z in units))
                title=titles[units[target]['section']]['section'].split(' · ')[0]
                require(title.casefold()==text.split()[-1].casefold())
            totals['resolved']+=1
            totals['crossGroup']+=target not in groups[k]
        else:
            require(obj['state']=='interpretation-required' and obj['location'])
            require(obj['related']==[c['reviewed'] for c in u['checks'] if a<=c['offset']<b])
            totals['context']+=1
            totals['sameSentence']+=bool(obj['related'])
    require(not expected and not reverse)
    output=[]
    with L.pdf.PdfDocument(path) as doc:
        for r in d['extras']:
            if not r['options']:
                totals['held']+=1
                continue
            s=units[r['unit']]
            page=doc[s['pdf']-1]; t=page.get_textpage()
            try:
                visible=''.join(t.get_text_range(idx,1) for idx in r['glyphs'])
                require(visible.casefold()==L.clean(s['text'][r['offset']:r['end']])[0])
                require(re.findall('[0-9]+',visible)==[str(r['dc'])])
                for q in r['options']:
                    require(q['dc']==r['dc'] and g.src.ABILITIES[q['ability']].casefold() in visible.casefold())
                    if q['kind']=='skill':
                        require(q['skill'] in g.batches.SKILLS[q['ability']])
                        require(q['skill'].replace(' ','').casefold() in visible.casefold())
                    require(visible.lower().endswith('savingthrow' if q['kind']=='save' else 'check'))
                    output.append(q)
                totals['recovered']+=1
            finally:
                t.close();page.close()
    require(len(output)==11 and totals['held']==25 and totals['recovered']==8)
    publish('atlas-claims',d)
    print('PASS',json.dumps(totals,sort_keys=True),flush=True)
    result=subprocess.run(['node',str(Path(__file__).with_name('atlas-variants.cjs'))],
                          input=g.encode(output),capture_output=True,cwd=root)
    require(result.returncode==0 and result.stdout.startswith(b'PASS ') and result.stderr==b'')
    print(result.stdout.decode('ascii').strip())
if __name__=='__main__':
    try:run()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(f.name,f.lineno) for f in traceback.extract_tb(exc.__traceback__)],file=sys.stderr)
        sys.exit(1)
