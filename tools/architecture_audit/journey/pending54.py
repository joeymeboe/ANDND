"""Refresh ONLY the three isolated diagnostics. Prior custody is immutable."""
from pathlib import Path
import hashlib,json,os,subprocess,tempfile
base=Path('private/architecture-audit/5.4/inventory')
tools=Path('tools/architecture_audit/journey')
out=base/'pending'
def need(b):
 if not b:raise ValueError('Diagnostic input or comparison mismatch')
def raw(p):
 need(p.resolve()==p.absolute() and p.is_file() and p.stat().st_nlink==1)
 return p.read_bytes()
def sha(b):return hashlib.sha256(b).hexdigest()
def write(path,b):
 if path.exists():need(raw(path)==b)
 else:
  with path.open('xb')as f:f.write(b)
def read(p):return json.loads(raw(p))
def main():
 os.umask(0o077)
 old=out/'previous'
 old.mkdir(parents=True,exist_ok=True)
 need(old.resolve()==old.absolute())
 before={}
 for name in ['candidate','unsigned','warm','review']:
  p=base/(name+'.json');write(old/p.name,raw(p));before[p.name]=sha(raw(p))
 need(before['candidate.json']=='1fce8f06cfd038d16c686555715e6f977c6bab261579ec3cabac998324193c73')
 env=dict(os.environ,ANDND_AUDIT_53='1')
 scripts={}
 def target(p):
  b=raw(p);old=(str(base)+'/').encode();new=(str(out)+'/').encode()
  need(b.count(old)==1 and new not in b)
  code=b.replace(old,new)
  need(code.replace(new,old)==b)
  scripts[str(p)]={'original':sha(b),'diagnosticPath':sha(code)}
  return code
 def run(name):
  code=target(tools/name)
  with tempfile.NamedTemporaryFile(dir=tools,prefix='.offline-check-',suffix='.cjs')as f:
   f.write(code);f.flush()
   subprocess.run(['node','--no-warnings',f.name],check=True,env=env,stdout=subprocess.DEVNULL)
 need(not (out/'diagnostic.json').exists())
 run('candidate54.cjs')
 shell=Path('android/build.sh');code=target(shell)
 apk=subprocess.run(['bash','-c',code,str(shell),'--fixture'],env=env,check=True,capture_output=True)
 data=json.loads(apk.stdout)
 need(data['fixtureRefused'] and data['auditNegatives'] and not data['signed'] and not data['published'])
 need(b'PASS 24 negative checks' in apk.stderr)
 write(out/'unsigned.json',apk.stdout)
 run('warm54.cjs')
 now,was=read(out/'candidate.json'),read(old/'candidate.json')
 current=read(out/'warm.json')
 need(current['artifacts']==now['artifacts'] and current['cold'] and current['warm'] and current['unsignedMatches'] and not current['installed'])
 need(all(sha(raw(base/k))==v for k,v in before.items()))
 need(now['inventory'].keys()==was['inventory'].keys() and now['artifacts']['generation']==was['artifacts']['generation'])
 need(not now['signed'] and not now['selected'] and all(now['synthetic'].values()))
 delta=[f for f,v in now['inventory'].items() if v!=was['inventory'][f]]
 receipt={'scope':'Offline diagnostic only. Not selected, installed, enrolled, signed, published, approved for release or eligible for distribution.',
 'supersedes':before,'scripts':scripts,'desktopChanges':delta,'artifacts':now['artifacts'],'nativeDexUnchanged':data['assets']['classes.dex']==read(old/'unsigned.json')['assets']['classes.dex'],
 'records':{n:sha(raw(out/n)) for n in ['candidate.json','warm.json','unsigned.json']},'auditNegatives':24,'synthetic':now['synthetic']}
 write(out/'diagnostic.json',(json.dumps(receipt,indent=2)+'\n').encode())
 print(sha(raw(out/'diagnostic.json')),delta,receipt['nativeDexUnchanged'],now['artifacts'])
if __name__=='__main__':main()
