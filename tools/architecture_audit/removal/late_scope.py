"""Census for late previews using frozen aliases only. No gameplay loaded."""
from inactive import *
def review(label):
 demand(label in ('late54','final54'),'scope')
 proof=jsonfile(D/('operations-'+label+'-proof.json'))
 ops=pinned('operations-'+label+'.jsonl',proof['manifest'])
 ids={o['id']for o in ops}
 originals={o['before'] for o in ops}
 c=collections.Counter()
 for r in read(base/'2.3/aliases.jsonl'):
  if r['id'] in ids or r['sha256'] not in originals:continue
  if r['path'].startswith('private/zerotier44/release146a/'):c['rollback']+=1
  elif r['path'].startswith('private/zerotier44/release153a/'):c['active']+=1
  else:c['unresolved']+=1
 demand(not c['unresolved'],'extra alias')
 prior=jsonfile(base/'4.3/defaults-delta.json')
 mixed=[o for o in ops if o['after']]
 duplicates=sum(bool(o['prior'])for o in mixed)
 result=dict(manifest=proof['manifest'],prepared=len(ops),source=len(mixed),spans=sum(len(o['ranges'])for o in mixed),prior=duplicates,copies=len(ops)-len(mixed),protectedExact=dict(c),newUnique=len(ops)-duplicates,forecastOnly=dict(actions=prior['actions']+len(ops),paths=prior['distinct']+len(ops)-duplicates),unchanged='Reader41, reader53, current build and gameplay sources in paused census. Excludes live and rollback, feed, keys, opaque user and handoff history.',migrationHolds=['0.40 journal restore already lacks start. No approval to launch the old session.','Intro-next handoff visits require retired movement writer. Retain archived evidence.','Old board tape verification needs a verified data adapter before acceptance.'])
 save(D/(label+'-scope.json'),result)
 print(json.dumps(result))
if __name__=='__main__':review(sys.argv[1])
