"""One unused level calculation. Verify the prior accepted baseline and delta independently."""
from inactive import *
def build(preview):
 p='game/expedition65/client.js'
 entries,ops,seals=project([('projected-level.jsonl','36c39fd7e64ff9a4100947ee5725efaabeddf027f37e63e8f6a105428fa0b56b',{p})])
 previous=base/'4.3/inactive-delta.json'
 demand(checksum(previous)=='113db27da1309702ce3e865587d908e7779045290f81e883ffe856fcea97cdc7','prior delta drift')
 d=jsonfile(previous);demand(p not in d['changes'] and checksum(D/d['current']['journal'])==d['current']['journalSha'],'unexpected overlap')
 for o in pinned(d['current']['manifest'],d['current']['sha256']):verify_after(ROOT,o)
 e=entries[p];line=b'   const startLevel=5-(entry.pack.milestones?.length||0);'
 demand(e['original'].count(b'startLevel')==1 and e['original'].splitlines()[7]==line and len(ops[0]['ranges'])==1,'scope')
 demand(e['modified'] in [e['original'].replace(line+suffix,b'') for suffix in (b'',b'\n')],'non-level edit')
 demand(ops[0]['prior']==[['operations.jsonl',49]],'baseline origin')
 return entries,ops,seals+[checksum(previous),checksum(Path(__file__).with_name('inactive.py'))]
if __name__=='__main__':launch('level',build)
