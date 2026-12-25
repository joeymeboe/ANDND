from followup import *
pattern=r'private/android/(?:next/private/android/)?build\.\w+/(?:assets/ANDND-Play.html|(?:aligned|game|signed)\.apk)'
def collect():
 rules={'desktop':[b'await link.play({...command,play:id',b'if(!link.linked()){creator.review();return}',b'if(!link.linked()){connect(()=>resume(id',b"op:'choose'",b'Campaign paused'],'bell':[b'function beginBattle(',b'function endBattle(',b'function walkFrame(',b'function commit(',b'function stickStart(']}
 known={f['digest']:f for r in jsonfile(D/'products.json') for f in r['proof'] if 'digest' in f}
 samplesByPath=collections.defaultdict(list)
 for b,f in samples().items():
  if sha(b) in known:samplesByPath[f['path']].append((b,f))
 selected=[v for path,values in samplesByPath.items() for v in sorted(values,key=lambda v:len(v[0]))[:2]]
 cache={};out=[]
 for m in sorted(catalog().values(),key=lambda m:m['path']):
  p=m['path']
  if not re.fullmatch(pattern,p) or not os.path.lexists(p):continue
  body=raw=inventory.content(m,audit_policy);member=None
  if p.endswith('.apk'):
   with zipfile.ZipFile(io.BytesIO(raw)) as z:
    keys=[i for i in z.infolist()if i.filename.endswith('.html') and i.file_size<30000000]
    if len(keys)!=1:out.append(dict(id=m['id'],path=p,proof=[],status='no single HTML'));continue
    member=keys[0].filename;body=z.read(keys[0])
  k=sha(body)
  if k not in cache:
   proof=[]
   for label,tokens in rules.items():
    if all(t in body for t in tokens):proof=[dict(match=label,offset=body.index(t),size=len(t),sha256=sha(t))for t in tokens];break
   if not proof:
    for b,f in selected:
     i=body.find(b)
     if i>=0:
      proof.append(dict(match='exact',offset=i,size=len(b),sha256=sha(b),source=f['path'],symbol=f['symbol']))
      if len(proof)>=2:break
   cache[k]=proof
  out.append(dict(id=m['id'],path=p,before=sha(raw),member=member,body=k,proof=cache[k]))
 save(D/'staged.json',out)
 print(collections.Counter(o['proof'][0]['match'] if o['proof'] else 'unknown' for o in out))
if __name__=='__main__':collect()
