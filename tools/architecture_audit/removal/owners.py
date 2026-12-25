"""Retire competing owners and exact matches while retaining validators and data."""
from extension import *
def build(preview):
 entries,ops,seal=baseline('projected-owners.jsonl','f7956c2fa4b2d46650ec11844467eb717b09640db772c36c3fea58c15b6a9fa7')
 drafts,edits,other=baseline('projected-drafts.jsonl','e1b7067a28f2226fe980b9bd9d9c330893d330f994b2c99df48c7dbee43f1e0a')
 demand(seal==other and len(ops)==13 and len(edits)==6 and sum(len(o['ranges'])for o in ops+edits)==123,'count')
 for o in edits:o['phase']='draft'
 ops+=edits;entries.update(drafts)
 for p,token in [('campaign/dm-session40.cjs',b'function restore('),('campaign/consequences/bridge.cjs',b'function restore(')]:
  demand(token in entries[p]['modified'],'reader loss')
 ledger=base/'4.5/owner-aliases.json';digest='d0aa15d0f858858b688f571cdad930c29a038d51ef5bf79b03b1867fd40a3829'
 demand(checksum(ledger)==digest,'review drift')
 meta=catalog();held=0;packed=bytearray();refs={};matches=collections.Counter()
 for r in jsonfile(ledger):
  p=r['path'];src=r['source']
  if not eligible_copy(p):
   demand(p.startswith(('private/zerotier44/release146a/','private/zerotier44/release153a/')),'unclassified')
   held+=1;continue
  m=meta[r['id']];demand(m['path']==p and p.split('/',3)[-1]==src and p not in entries,'path conflict')
  raw=inventory.content(m,audit_policy);h=sha(raw);demand(h==r['sha256'],'changed')
  e=entries[src];matches[r['match']]+=1
  proof=[]
  if r['match']=='exact':
   demand(raw==e['original'],'different alias');backup=e['record']['backup']
  else:
   demand(src=='campaign/dm-session40.cjs' and r['match']=='variant','unknown')
   for s in e['record']['ranges']:
    span=e['original'][s['start']:s['end']];proof.append(dict(offset=raw.index(span),size=len(span),sha256=sha(span)))
   demand(len(proof)==5,'incomplete')
   if h not in refs:
    z=zlib.compress(raw);demand(zlib.decompress(z)==raw,'variant restore');refs[h]=[len(packed),len(z)];packed.extend(z)
   backup=refs[h]
  op=dict(root='checkout',id=m['id'],dev=m['dev'],ino=m['ino'],path=p,mode=stat.S_IMODE(m['mode']),kind='whole',phase='copies',before=h,after=None,backup=backup,source=src,sourceHash=digest,proof=proof,flags=['inactive gameplay owner'])
  verify_scope(op);ops.append(op);entries[p]=dict(metadata=m)
 demand(held==6 and matches=={'exact':806,'variant':100},'coverage')
 return entries,ops,[seal,persist('owners',packed,preview)]
if __name__=='__main__':launch('owners',build)
