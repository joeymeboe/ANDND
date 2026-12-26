"""One-field comparisons on an accepted suite. Each addendum has its own two reviews."""
from hashlib import sha256
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
HARNESS = 'a6cdc365f69bbb9356a80830522a3ed2442906c77b60fff9b6c1a135a132d516'


def require(ok):
    if not ok:
        raise ValueError('Missing or changed single-field comparison evidence')


def main():
    require(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode
            and len(sys.argv)==3 and sys.argv[1] in ('--propose','--check'))
    script=HERE/'suite.py'
    raw=script.read_bytes()
    require(script.resolve()==script and script.stat().st_nlink==1 and sha256(raw).hexdigest()==HARNESS)
    h={'__file__':str(script),'__name__':'reviewed_comparison'}
    exec(compile(raw,str(script),'exec'),h)
    read,pin,encode=h['read'],h['digest'],h['encode']
    stop=h['ROOT']/'private/universal-effects-night'
    def clear():
        return not any((stop/n).exists() for n in ('PAUSE','RESERVE'))
    name=h['filename'](sys.argv[2])
    require(clear() and name.startswith('delta-') and not (h['SUITES']/name).exists())
    folder=h['BASE']/'addenda'/name
    out=folder/'checked.json'
    require(not out.exists())
    changes=read(folder/'changes.json')
    spec=json.loads(changes)
    parent=h['filename'](spec['suite'])
    unit=h['filename'](spec['unit'])
    upstream=h['SUITES']/parent
    decision=read(upstream/'acceptance.json')
    accepted=json.loads(decision)
    checked=read(upstream/'checked.json',accepted['checked'])
    result=json.loads(checked)
    require(accepted['accepted'] is True and accepted['author']=='chat1' and accepted['reviewer']=='chat4'
            and result['failed']==0 and result['gameplay'] is False)
    proposal,review,programs,imports,bindings,payload=h['build'](parent,True)
    require(result['proposal']==pin(proposal) and result['review']==review)
    parents={row['name']:row for row in payload['tests'][unit]}
    cases=[]
    for delta in spec['cases']:
        original=parents[delta['from']]
        require(any(t['ok'] is True and t['unit']==unit and t['name']==original['name']
                    for t in result['outcomes']))
        data=json.loads(encode(original['input']))
        path=delta['path']
        require(isinstance(path,list) and path and all(type(k) is str or
                (type(k) is int and k>=0) for k in path))
        pos=data
        for key in path[:-1]:
            pos=pos[key]
        old=pos[path[-1]]
        require(type(old) is str and old==delta['was'] and type(delta['to']) is str and old!=delta['to'])
        pos[path[-1]]=delta['to']
        cases.append(dict(name=delta['name'],scope=original['scope'],input=data,expect=delta['expect']))
    require(cases and len(set(t['name'] for t in cases))==len(cases))
    plan=encode(dict(author='chat1',scope=h['SCOPE'],parent=pin(decision),suite=parent,unit=unit,
                     script=pin(read(Path(__file__))),caller=HARNESS,changes=pin(changes),
                     receipt=pin(read(folder/'receipt.md')),cases=pin(encode(cases))))
    if sys.argv[1]=='--propose':
        with (folder/'proposal.json').open('xb') as f:
            f.write(plan)
        print(pin(plan),len(cases))
        return
    require(read(folder/'proposal.json')==plan)
    approval=h['approval'](folder,plan)
    payload['tests']={unit:cases}
    require(clear())
    rows=h['compare'](programs,imports,bindings,payload)
    report=dict(proposal=pin(plan),review=approval,gameplay=False,outcomes=rows,
                cases=len(cases),failed=sum(x['ok'] is not True for x in rows))
    with out.open('xb') as f:
        f.write(encode(report))
    print(len(cases),report['failed'])
    require(report['failed']==0)


if __name__=='__main__':
    main()
