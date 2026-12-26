"""1.6 document check only. No resolver, evaluation, service, import or dispatch."""
from hashlib import sha256
from pathlib import Path
import json
import re

BASE = Path(__file__).resolve().parents[2]/'evidence/production/universal-effects/r1'


def check(ok, message):
    if not ok:
        raise ValueError(message)


def unique(pairs):
    check(len(dict(pairs)) == len(pairs), 'duplicate field')
    return dict(pairs)


def read(path):
    check(path.resolve(strict=True)==path, 'unexpected location')
    return json.loads(path.read_bytes(), object_pairs_hook=unique)


c=read(BASE/'1.6/contract.json')
e=read(BASE/'1.6/examples.json')
check(c['v']==e['v']==1, 'wrong version')
check(set(c['dependencies'])=={'1.1/inputs.json','1.2/pins.json','1.3/formats.json','1.4/owners.json'},'scope')
for name,digest in c['dependencies'].items():
    path=BASE/name
    check(path.resolve()==path and sha256(path.read_bytes()).hexdigest()==digest,'changed '+name)
records,enums,variants=c['records'],c['enums'],c['variants']
ident=r'[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+'
atoms={'Int','Pos','Nat','Bool','Id','Hash'}
types=set(records)|set(enums)|set(variants)|atoms
for fields in [*records.values(),*(fields for vs in variants.values() for fields in vs.values())]:
    for t in fields.values():
        check(t.strip('?[]') in types,'undeclared '+t)


def shape(t,v):
    if t.startswith('['):
        check(isinstance(v,list),t)
        for item in v:
            shape(t[1:-1],item)
    elif t in ('Id','Hash'):
        check(type(v)==str and re.fullmatch(ident if t=='Id' else '[0-9a-f]{64}',v),t)
    elif t in ('Nat','Pos','Int'):
        check(type(v)==int and -(2**53)<v<2**53 and (t=='Int' or v>=int(t=='Pos')),t)
    elif t=='Bool':
        check(type(v)==bool,t)
    elif t in enums:
        check(v in enums[t],t)
    else:
        check(type(v)==dict,t)
        schema=records.get(t)
        if t in variants:
            check(v.get('kind') in variants[t],t)
            schema=variants[t][v['kind']]
            v={k:x for k,x in v.items() if k!='kind'}
        check(set(v)<=set(schema),t+' extra field')
        for k,s in schema.items():
            if k not in v and s.startswith('?'):
                continue
            check(k in v,t+' missing '+k)
            shape(s.removeprefix('?'),v[k])
        if t=='Measure' or (t=='Sort' and v['shape']=='measure'):
            check(v.get('unit',v.get('domain')) in units,'unregistered unit')


units={u['id'] for u in e['units']}
check(len(units)==len(e['units']),'duplicate unit')
shape('[Unit]',e['units'])
count=0
check([r['id'] for r in e['cases']]==['case.paid','case.prevent','case.transfer'],'cases')
for r in e['cases']:
    for block in ('given','expected','refusal','alternate','hold'):
        for t,v in r.get(block,[]):
            shape(t,v)
            count+=1
    given=dict(r['given'])
    out=dict(r['expected'])
    tx=out['Transaction']
    base=tx['base']
    accepted=out['Receipt']
    refused=dict(r['refusal'])['Receipt']
    check(accepted['writer']=='session' and accepted['transaction']==tx['id']
          and accepted['before']==base['digest']!=accepted['after']
          and accepted['revision']==base['revision']+1,'commit')
    check(refused['before']==refused['after']==base['digest'] and refused['outcome']=='refused'
          and refused['revision']==base['revision'] and not {'writer','transaction'}&refused.keys(),'refusal')
    issuer=tx['request'].get('command',tx['request'])
    check(issuer['id']==accepted['command'] and issuer['actor']==given['Grant']['holder']==accepted['actor']
          and given['Grant']['id']==tx['grant'],'issuer')
    check(tx['witnesses']==[given['Witness']['id']] and given['Witness']['at']==base['digest'],'witness')
    changes={m['id']:m for m in tx['changes']}
    check(len(changes)==len(tx['changes']),'duplicate change')
    for m in changes.values():
        check(m['authority']==given['Witness']['authority'] and m['witness'] in tx['witnesses']
              and [m['event']]==[x['id'] for x in tx['events'] if x['status']=='committed'],'change owner')
    if 'Definition' in given:
        known=set()
        for node in given['Definition']['nodes']:
            check(node['id'] not in known and set(node.get('inputs',[]))<=known,'term order')
            known.add(node['id'])
        check({given['Definition'][k] for k in ('predicate','selector')}<=known,'missing term')
    if r['id']=='case.paid':
        pay,=tx['payments']
        change=changes[pay['change']]
        check(change['operation']=='operation.debit' and change['subject']==pay['payer']==accepted['actor']
              and change['arguments'][1]['value']==pay['amount']==given['Offer']['options'][0]['prices'][0]
              and pay['amount']['atoms']==1 and out['Effect']['amount']['value']['atoms']==6,'debit')
    elif r['id']=='case.prevent':
        fail=dict(r['alternate'])
        check(not changes and not tx['payments'] and tx['events'][0]['status']=='prevented'
              and tx['samples'][0]['result']['value']['atoms']==15 and fail['Sample']['result']['value']['atoms']==14
              and fail['Receipt']['writer']=='session' and fail['Event']['status']=='committed'
              and fail['Change']['event']==fail['Event']['id'] and fail['Change']['arguments'][0]['value']['atoms']==1,'prevention')
    else:
        transfer,ack=out['Transfer'],out['Acknowledgment']
        check(len(changes)==1 and not tx['payments'] and given['Continuation']['responder']==issuer['actor']
              and transfer['offset']==256 and transfer['bytes']==512 and ack['transfer']==transfer['id']
              and ack['through']==accepted['after']==transfer['through'] and ack['digest']==transfer['digest']
              and ack['covered']==transfer['rows']==[issuer['id']],'interruption')
        holds={x['id'] for x in read(BASE/'1.3/formats.json')['ambiguities']}
        check(dict(r['hold'])['Lineage']['ambiguities']==['hold.missing-actor-proof']
              and 'missing-actor-proof' in holds,'migration')
for t,v in [('Measure',{'unit':'unit.other','atoms':1}),('Command',dict(issuer,cost=0)),
            ('Receipt',dict(accepted,writer='inventory')),('Term',{'kind':'script'}),('Nat',-1)]:
    try:
        shape(t,v)
    except ValueError:
        continue
    raise ValueError('invalid document admitted '+t)
print('1.6 data only',len(records),'records',len(variants),'variants',count,'example bodies',
      '3 traces, 5 negative shapes, 4 dependencies')
