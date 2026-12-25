"""Offline custody only. Verify any original by path ID, optionally export a single non-executable zlib envelope."""
from cumulative import *
def add_inactive(entries):
 # Four revisited paths must retain the first accepted original, not the intermediate bytes.
 raw=get(base/'4.3/inactive-delta.json')
 demand(sha(raw)=='113db27da1309702ce3e865587d908e7779045290f81e883ffe856fcea97cdc7','unreviewed delta')
 delta=json.loads(raw);batch=delta['current']
 demand(checksum(D/batch['journal'])==batch['journalSha'],'delta journal')
 rows=pinned(batch['manifest'],batch['sha256'])
 fresh=[o for o in rows if o['id'] not in entries]
 demand(len(rows)==batch['count'] and len(fresh)==1 and fresh[0]['path']=='game/object-session.js','unexpected new path')
 o=fresh[0];b=o['backup'];r=delta['changes'][o['path']]
 demand(not r['prior'] and b['path']==o['path'] and b['id']==o['id']==r['id'] and b['sha256']==o['before']==r['original'],'delta recovery mismatch')
 entries[o['id']]=(batch['manifest'],o)
 demand(len(entries)==delta['distinct'],'delta census')
def add_final(entries):
 # Only newly retired identities. Prior paths keep their first verified image.
 name='operations-final54.jsonl'
 digest='bea7d7bb6163139913337c2dd8a87cbc93d233b6516099a922047746471fd30f'
 add_batch(entries,name,digest,'7b5cbbbc96eab2b21ec8a252aecbd29274e36ddc4e4e554dccf25fbb48bc30a5',5462,736,6181)
def add_bell(entries):
 add_batch(entries,'operations-bell54.jsonl','b063d27485d8a328a42c4d04c51f58816b88d82f5b3afc166abe341271e27d15','4a932b1390b0b03141650fad5f90fadd6b45452f162441ffed18fa77bef625c6',6181,414,6585)
def add_batch(entries,name,digest,journal,before,count,after):
 ops=pinned(name,digest)
 demand(checksum(D/('application-'+digest+'.jsonl'))==journal,'journal')
 demand(len(entries)==before and len(ops)==count,'prior census')
 canonical={o['path']:o for o in ops if o['after']}
 for o in ops:
  key=o['id'];b=o['backup']
  if key in entries:
   demand(entries[key][1]['before']==b['sha256'] and o['prior'],'unexpected overlap')
   continue
  p=o['path']
  if o['after'] is None:
   demand(eligible_copy(p) and p.split('/',3)[-1]==o['source'] and canonical[o['source']]['backup']==b,'not an exact inactive alias')
  else:demand(b['path']==p and b['id']==key and not o['prior'],'unverified source')
  demand(b['sha256']==o['before'] and key==sha(os.fsencode('checkout:'+p)),'identity')
  entries[key]=(name,o)
 demand(len(entries)==after,'final census')
def originals():
 report=jsonfile(base/'4.3/cumulative.json')
 entries={}
 for batch in report['batches']:
  rows=pinned(batch['manifest'],batch['sha256'])
  for o in rows:entries.setdefault(o['id'],(batch['manifest'],o))
 demand(len(entries)==report['paths'],'missing records')
 return entries
def source(manifest,op):
 b=op['backup']
 if isinstance(b,list):
  location={'operations-products.jsonl':'recovery-products/products.bin','operations-packaging.jsonl':'recovery-linked/sealed.bin','operations-owners.jsonl':'recovery-owners/sealed.bin','operations-residual.jsonl':'recovery-residual/sealed.bin','operations-local.jsonl':'recovery-local/sealed.bin'}[manifest]
  return location,*b
 location='recovery/baseline.bin'
 if 'seal' in b:location={'copies':'recovery-copies/copies.bin','extra-copies':'recovery-extra/copies.bin','launcher-copies':'recovery-launchers/copies.bin'}[op['source']]
 return location,b['offset'],b['length']
def recover(record):
 name,op=record;loc,i,n=source(name,op);p=base/loc
 demand(p.resolve()==p.absolute() and p.lstat().st_nlink==1 and stat.S_ISREG(p.lstat().st_mode),'unsafe seal')
 with p.open('rb') as f:f.seek(i);packed=f.read(n)
 demand(len(packed)==n and sha(zlib.decompress(packed))==op['before'],'recovery mismatch')
 return packed
def export(record,d):
 op=record[1];packed=recover(record)
 demand(d.resolve()==d.absolute() and stat.S_IMODE(d.stat().st_mode)==0o700,'custody')
 path=d/(op['id']+'.zlib')
 with path.open('xb')as f:f.write(packed);f.flush();os.fchmod(f.fileno(),0o400);os.fsync(f.fileno())
 demand(sha(zlib.decompress(get(path)))==op['before'],'export drift')
def main():
 parser=argparse.ArgumentParser(description=__doc__)
 mode=parser.add_mutually_exclusive_group(required=True)
 mode.add_argument('--self-test',action='store_true');mode.add_argument('--verify');mode.add_argument('--export')
 args=parser.parse_args();records=originals()
 if args.self_test:
  add_inactive(records);add_final(records);add_bell(records)
  seen=set();samples=set()
  for item in records.values():
   loc,i,n=source(*item);key=(loc,i,n,item[1]['before'])
   if key in seen:continue
   seen.add(key);recover(item)
   if loc not in samples:
    with tempfile.TemporaryDirectory() as folder:export(item,Path(folder))
    samples.add(loc)
  save(base/'4.3/recovery-bell54.json',dict(verified=len(records),unique=len(seen),seals=sorted(samples)))
  print(len(records),len(seen),len(samples));return
 key=args.verify or args.export;pin(key)
 if key not in records:add_inactive(records)
 if key not in records:add_final(records)
 if key not in records:add_bell(records)
 item=records[key];recover(item)
 if args.export:
  d=base/'offline-custody';d.mkdir(mode=0o700,exist_ok=True);export(item,d)
 print(key,item[1]['before'],oct(item[1]['mode']))
if __name__=='__main__':main()
