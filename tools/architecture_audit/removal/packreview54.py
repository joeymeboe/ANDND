"""Verify a narrow post-removal delta without playing or restoring old modules."""
import pack54 as pack
from packguard54 import *
def confirm(label,manifest,approval,proof,prior,selected,restore):
 name='operations-'+label
 ops=pinned(name+'.jsonl',manifest)
 a=confirmed(D/('coordinator-'+label+'.json'),approval)
 e=confirmed(D/(name+'-proof.json'),proof)
 demand(validate_request(a,manifest,ops)==ops and a['proof']==proof and e['verified']==len(ops) and e['manifest']==manifest,'decision')
 for f,pinval in e['runner'].items():demand(checksum(Path(__file__).with_name(f))==pinval,'runner drift')
 journal=D/('application-'+manifest+'.jsonl')
 demand(get(journal)==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after']))for o in ops).encode(),'post journal')
 scope=inventory_guard(selected)
 hold=D/(label+'-hold.json')
 demand(jsonfile(hold)==scope and checksum(hold) in e['seals'],'active membership changed')
 demand(len(ops)==len(selected) and {o['path'] for o in ops}==selected,'scope drift')
 check_custody(ops)
 current=dict(manifest=name+'.jsonl',sha256=manifest,proof=proof,approval=approval,journal=journal.name,journalSha=checksum(journal),count=len(ops))
 state,parents,original,seal=restore(selected);changes={}
 for o in ops:
  p=o['path'];verify_after(ROOT,o)
  demand(sha(state[p])==o['before'] and parents[p]==o['prior'] and apply(o,state[p])==get(Path(p)),'rollback chain')
  changes[p]=dict(before=o['before'],after=o['after'],id=o['id'],prior=o['prior'],original=original[p]['sha256'])
 demand(seal in e['seals'],'seal')
 report=dict(current=current,prior=prior,actions=sum(g['count']for g in prior)+len(ops),distinct=6585,absent=6446,changes=changes,
  recovery=dict(lookup=6585,deltaVerified=len(ops),originalSeal=seal,intermediateReplay=True),held=dict(membership=scope['membership'],count=len(scope['inputs']),stages=scope['guard'],proof=checksum(hold)))
 out=base/('4.3/'+label+'-delta.json')
 if not out.exists():save(out,report)
 demand(report==jsonfile(out),'post drift')
 print(current['journalSha'],checksum(out),report['actions'],seal)
 return report
def review():
 return confirm('pack54','987a770dc86f20966e1f89628426c1e4498d3d2528f1ec11bdd67048f2aa95b4','9264a53d88a5f6fca2324b68de21c29609af2eab3e4dd0f60360899625c3290b',
 '3f1eb020358cc44da93272f6e4898719ff8d6174c7603c0a9067efe4db96c73f',previous(),pack.FILES,pack.reviewed)
if __name__=='__main__':review()
