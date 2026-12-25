"""Publish a prepared snapshot under the project lock, then request review."""
import secrets
from .architecture import guard
from .work import Work, assess, changed
from .queue import identity, public
from .store import digest, local, require


def proven(doc):
    return bool(doc['checks']) and all(r['valid'] for r in doc['checks'])


class Ledger(Work):
    def ready(self,t,doc):
        reason = self.gate(t) or self.scope_conflict(t)
        require(not reason, reason)
        require(not self.pending_effects(t['key']), "Reconcile outstanding operations first")
        require(doc['version'] == t['spec']['version'] and doc['dependencies']==self.dependencies(t),
                "Requirements or dependency changed. Resume from a fresh claim")
        self.files.verify(doc['files'])
        assess(doc)

    def publish(self,a):
        for t in self.tasks.values():
            if t.get('intent',{}).get('op') == a.op:
                return self.finish_publish(t, retry=True)
        t = self.current(a)
        owner=t.get('publisher')
        require(not owner or owner in self.roles or owner=='@'+self.actor,
                'Offer the checkpoint as a patch to the designated publisher')
        doc = self.save_draft(t,a)
        self.ready(t,doc)
        require(a.partial or proven(doc), "Provide fresh passing evidence or explicitly submit --partial")
        require(doc['base']==self.base(t), "Shared inputs changed. Offer and reconcile first")
        guard(self.root,changed(doc['base'],doc['files']),t['key'],self.actor,doc)
        self.files.scope(list(doc['files']))
        t['state']='publishing'
        t['intent']=dict(op=a.op,writer=self.actor,generation=t['generation'],
                         head=t['head'],partial=a.partial,manifest=digest(doc['files']))
        self.event('publish-intent',t,intent=t['intent'],paths=changed(doc['base'],doc['files']))
        # The process-wide project lock remains held across both transactions.
        self.db.commit()
        self.db.execute("BEGIN IMMEDIATE")
        return self.finish_publish(t,retry=True)

    def finish_publish(self,t,*,retry=False):
        if not retry:
            self.admin()
        require(t['state']=='publishing', 'No pending publication')
        intent=t['intent']
        doc=self.read(t)
        require((not retry or self.actor==intent['writer']) and self.permitted(t,intent['writer']) and
                t['generation']==intent['generation'] and t['head']==intent['head'] and
                digest(doc['files'])==intent['manifest'], 'Review publication generation')
        owner=t.get('publisher')
        require(not owner or owner in self.roles_for(intent['writer']) or owner=='@'+intent['writer'],
                'Original publisher no longer authorized. Reconcile the publication')
        self.ready(t,doc)
        base, result=doc['base'],doc['files']
        live=self.base(t)
        paths=changed(base,result)
        guard(self.root,paths,t['key'],intent['writer'],doc)
        require(all(live.get(p) in (base.get(p),result.get(p))
                    for p in live.keys() | base.keys() | result.keys()),
                'External conflict during publication. Inspect before abort-publish')
        for p in paths:
            self.files.apply(p,base.get(p),result.get(p))
        require(self.base(t)==result, 'Shared inputs changed during publication. Inspect')
        self.snapshot(t,{**doc,'published':True})
        t.pop('lease')
        t['submission']=t.pop('intent')
        t['state']='review'
        self.event('published',t,writer=intent['writer'],paths=paths,manifest=intent['manifest'])
        receipt=dict(key=t['key'],head=t['head'],state=t['state'],paths=paths,operation=intent['op'],
                     manifest=intent['manifest'],partial=intent['partial'],reviewer=t['reviewer'])
        self.finish_request(intent['op'],receipt)
        return receipt

    def close_intent(self,t,a):
        self.admin()
        require(t['state']=='publishing' and a.head==t['head'], 'Inspect pending publication')
        if a.cmd=='finish-publish':
            return self.finish_publish(t)
        op=t.pop('intent')['op']
        t['abandoned']=t.pop('lease')['attempt']
        t.update(state='quarantine',reason='Inspect partially published files. '+a.reason)
        self.event('abort-publish',t,reason=a.reason)
        receipt=dict(key=t['key'],state=t['state'],head=t['head'],aborted=True)
        self.finish_request(op,receipt)
        return receipt

    def review(self,t,a):
        self.reviewer(t)
        require(t['state']=='review' and t['head']==a.head, "No such review revision")
        self.check_hold(t)
        sub=t['submission']
        require(sub['writer']!=self.actor, 'A separate reviewer must decide')
        doc=self.read(t)
        if a.accept:
            require(not a.name, 'Name failed checks only on return')
            self.ready(t,doc)
            require(not sub['partial'] and proven(doc), "Return partial evidence for correction")
            guard(self.root,changed(doc['base'],doc['files']),t['key'],sub['writer'],doc,self.actor)
            require(self.base(t)==doc['files'], 'Published bytes changed. Return for reconciliation')
            t['state']='schedule' if t.get('imported') else 'accepted'
            t['accepted_deps']=doc['dependencies']
            t['next']='Record the verdict in the owning schedule and sync' if t.get('imported') else 'Complete'
        else:
            if a.name:
                require(set(a.name) <= {row['name'] for row in doc['checks']}, "Unknown returned check")
                for row in doc['checks']:
                    if row['name'] in a.name:
                        row['invalidated']=True
                assess(doc)
                t['next']=a.reason
                self.snapshot(t,doc)
            t['state']='offered'
            t['next']=a.reason
            t['offer']=dict(id=self.operation,author=sub['writer'],head=t['head'],generation=t['generation'],
                            version=doc['version'],at=local())
        t['verdict']=dict(by=self.actor,writer=sub['writer'],head=a.head,at=local(),
                          accepted=a.accept,reason=a.reason,manifest=sub['manifest'],
                          returned=a.name,checks=[r['name'] for r in doc['checks'] if r['valid']])
        self.event('accept' if a.accept else 'return',t,verdict=t['verdict'])
        return dict(key=t['key'],state=t['state'],head=t['head'],verdict=t['verdict'],
                    next=t['next'],source=t['spec'].get('source'))

    def reopen(self,t,a):
        self.reviewer(t)
        self.check_hold(t)
        require(t['state'] in ('accepted','schedule') and t['head']==a.head, 'Inspect last verdict')
        require(not t.get('imported') or t['spec']['status']!='complete',
                'Reopen in the owning schedule and sync first')
        doc=self.read(t)
        require(set(a.name)<={r['name'] for r in doc['checks']}, 'Unknown check')
        for row in doc['checks']:
            if not a.name or row['name'] in a.name:
                row['invalidated']=True
        assess(doc)
        self.snapshot(t,doc)
        t.update(state='offered',next=a.reason)
        t['offer']=dict(id=self.operation,author=self.actor,head=t['head'],generation=t['generation'],
                        version=doc['version'],at=local())
        self.event('reopen',t,reason=a.reason,checks=a.name)
        self.propagate()
        return public(t)

    def propagate(self):
        # Dependents keep all check records. On pickup only checks bound to
        # changed inputs will be marked stale.
        while True:
            changed_any=False
            for t in self.tasks.values():
                if (t['state'] in ('accepted','schedule') and
                    self.dependencies(t)!=t.get('accepted_deps')):
                    t.update(state='offered',next='Review changed prerequisite and recheck dependent work')
                    if t.get('imported'):
                        t['stale']=True
                    t['head']+=1
                    t['offer']=dict(id=self.operation,author=self.actor,head=t['head'],
                                    generation=t['generation'],version=t['spec']['version'],at=local())
                    self.event('dependency-reopened',t)
                    changed_any=True
            if not changed_any:
                break

    def effect(self,a):
        name=identity(a.name)
        if a.cmd=='intent':
            t=self.current(a)
            require(not self.db.execute('SELECT 1 FROM effects WHERE key=? AND (id=? OR request=?)',
                    (t['key'],name,a.fingerprint)).fetchone(), 'Operation already recorded. Inspect outcome')
            self.db.execute("INSERT INTO effects VALUES (?,?,?,'unknown',NULL)",
                            (t['key'],name,a.fingerprint))
            self.event('intent',t,name=name,fingerprint=a.fingerprint)
            return dict(key=t['key'],name=name,outcome='unknown')
        t=self.get(a.key)
        if not self.lead:
            require(self.current(a)==t, 'Wrong operation owner')
        require(self.db.execute("UPDATE effects SET outcome=?,reason=? WHERE key=? AND id=? AND outcome='unknown'",
                (a.outcome,a.reason,t['key'],name)).rowcount==1, "No such unresolved operation")
        self.event('resolve',t,name=name,outcome=a.outcome,reason=a.reason)
        return dict(key=t['key'],name=name,outcome=a.outcome)

    def inspect(self,t,a):
        doc=self.read(t,a.snapshot)
        result=dict(unit=public(t),base=digest(self.base(t)),saved=t.get('snapshot'),
                    pending=self.pending_effects(t['key']))
        if doc:
            self.files.verify(doc['files'])
            result.update(brief=self.brief(t,doc),manifest=digest(doc['files']),
                          saved_next=doc['next'],saved_condition=doc.get('condition'),
                          producer=doc.get('writer',doc['author']),previous=doc['previous'])
        if a.cmd=='export':
            require(doc, 'No checkpoint')
            stage=self.storage/'attempts'/secrets.token_hex(16)
            self.files.materialize(doc['files'],stage,t['inputs']+t['write'])
            patch=[dict(path=p,base=doc['base'].get(p),new=doc['files'].get(p))
                   for p in changed(doc['base'],doc['files'])]
            result.update(stage=str(stage),patch=patch,deletions=sorted(doc['base'].keys()-doc['files'].keys()),
                          notice='Comparison copy only. No write claim')
        return result

    def revoke(self,t,a):
        require(t['state']=='offered' and a.head==t['head'], 'Inspect current offer')
        require(self.lead or t.get('offer',{}).get('author')==self.actor, "Only the producer or coordinator may revoke")
        t.update(state='blocked',reason=a.reason,condition='Coordinator reauthorizes transfer')
        t['head']+=1
        self.event('revoke',t,reason=a.reason)
        return public(t)

