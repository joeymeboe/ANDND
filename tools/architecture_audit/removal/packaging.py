"""Retire stale build paths and the independently proven desktop-only working APKs."""
from followup import *
def build(preview):
 entries,ops,seal=baseline('projected-packaging-v2.jsonl','ff4c13084c74a68d3e24b86c610f002e6cdaae77618334861432d824b0f77932')
 demand(len(ops)==22 and sum(len(o['ranges']) for o in ops)==65,'scope')
 for p,e in entries.items():
  for line in e['original'].splitlines():
   if p.endswith('.sh') and any(k in line for k in (b'tests/',b'apksigner',b'zipalign',b'keytool',b'keystore')):
    demand(line in e['modified'],'verification change '+p)
  if p.endswith('.sh'):demand(b'Packaging held' in e['modified'],'packaging gate')
 packed=bytearray();records={r['path']:r for r in jsonfile(D/'products.json')}
 for m,b,members in products():
  p=m['path']
  if not p.endswith('.apk'):continue
  r=records[p];name='assets/ANDND-Play.html';body=members[name]
  demand(sha(b)==r['before'] and sha(body)==r['members'][name] and m['id']==r['id'],'frozen product')
  facts=[]
  for token in (b'const campaign=CampaignUI(',b'if(!link.linked()){connect(()=>resume(id',b'if(!link.linked()){creator.review();return}',b'await link.play({...command,play:id',b"op:'choose'",b"op:'resume'",b'campaign.home()',b'Campaign paused'):
   facts.append(dict(member=name,offset=body.index(token),match=token.decode(),sha256=sha(token)))
  demand(b'LocalAdventure' not in body and b'LocalSession' not in body,'alternate reader review')
  z=zlib.compress(b,1);demand(zlib.decompress(z)==b,'recovery')
  op=dict(root='checkout',phase='products',mode=stat.S_IMODE(m['mode']),before=sha(b),after=None,id=m['id'],dev=m['dev'],ino=m['ino'],path=p,kind='whole',flags=['rule 7 linked start and resume, awaited remote play'],proof=facts,backup=[len(packed),len(z)])
  verify_scope(op);ops.append(op);entries[p]=dict(original=b,modified=b'');packed.extend(z)
 demand(len(ops)==42,'root products')
 return entries,ops,[seal,persist('linked',packed,preview)]
if __name__=='__main__':launch('packaging',build)
