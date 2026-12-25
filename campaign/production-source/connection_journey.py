"""Disposable authoring ledger for comparing keyed places and quest milestones.

A host must approve the exact proposition and its predicates twice. Each
signature is scoped to this private rehearsal and current branch. The
comparisons can never be used as travel, placement, roll or reward grants.
"""
from copy import deepcopy
from hashlib import sha256
import hmac
import re

from connection_records import load, program, push, seal, encode, require

PEOPLE=('first','second')
OTHER=dict(first='second',second='first')


def sign(secret,value):
    require(type(secret) is bytes and len(secret)>=32)
    return hmac.new(secret,encode(['disposable-comparison.1',value]),sha256).hexdigest()


def approval(secret,challenge):
    """Private fixture host only. No automatic authorizer in the game."""
    return dict(proposal=sign(secret,challenge),
                terms=[sign(secret,[challenge,i,v]) for i,v in enumerate(challenge['terms'])])


class Journey:
    def __init__(self,stamp,edition,trial,secret):
        require(type(trial) is str and re.fullmatch('[a-z0-9]{16,64}',trial))
        self._source=load(stamp,edition)
        self._program=program(edition)
        self._quest=self._source['quest']
        self._secret=secret
        self._basis=sign(secret,['trial',stamp,edition,trial])
        self._start=dict(scope='comparison-only',permissions=[],basis=self._basis,
             positions={a:self._quest['entry'] for a in PEOPLE},grouped=True,
             custody={k:d['site'] for k,d in self._source['items'].items()},
             milestones=[],visited=[],encounters=[],observations={a:[] for a in PEOPLE},
             pending=None,revision=0)
        self._start['chain']=seal(self._start)
        self._state=deepcopy(self._start)
        self._log=[]
        self._seen={}

    @property
    def head(self):
        return self._state['chain']

    def status(self):
        return deepcopy(self._state)

    def view(self,actor):
        """Private audit counts. Do not project place names or source prompts."""
        require(actor in PEOPLE)
        s=self._state
        return dict(revision=s['revision'],grouped=s['grouped'],
                    holdings=sum(v==actor for v in s['custody'].values()),
                    observed=[r['via'] for r in s['observations'][actor]],pending=s['pending'] is not None)

    def _event(self,actor,site,ident):
        s=self._state
        q,p=self._quest,self._program
        step=len(s['milestones'])
        access=p['access']
        decision=p['decision']
        if step==0:
            require(site==access['search'] and ident==q['access'])
            require(any(s['custody'][item]==actor for item in access['anyOf']))
            terms=[*access['conditions'],access['onceEnabled']]
        elif step==1:
            require(ident==q['decision'] and site==decision['at'])
            terms=[decision['trigger']]
        elif step==2:
            require(ident in q['choices'] and site==decision['at'])
            terms=[p['records'][ident]['terms']['trigger']]
        else:
            require(step==3 and ident==q['complete'] and site==q['finishAt'])
            terms=[*p['complete']['requires'],p['complete']['scope'],p['quest']['policy']]
        return [p['records'][ident]['source'],*terms]

    def _proposal(self,action):
        require(type(action) is dict and set(action)=={'actor','kind','record'} and
                all(type(v) is str for v in action.values()))
        actor,kind,ident=action['actor'],action['kind'],action['record']
        require(actor in PEOPLE)
        s,d=self._state,self._source
        require(len(s['milestones'])<4)
        loc=s['positions'][actor]
        together=s['positions'][OTHER[actor]]==loc
        require(together or not s['grouped'])
        facts=[]
        if kind=='compare':
            dest=push(d,loc,ident)
            link=d['links'][ident]
            require(link['basis']=='inferred' and d['places'][dest]['traversable'])
            facts=[seal(link),seal(d['places'][loc]),seal(d['places'][dest])]
            if link['gate']:
                if ident==self._quest['tied']:
                    require(self._quest['access'] in s['milestones'])
                rule=d['policies'][link['gate']]
                facts.extend([rule['source'],rule['condition'],*rule['related']])
                if rule['check']:
                    facts.append(rule['check'])
        elif kind=='take':
            item=d['items'].get(ident)
            require(item and item['site']==s['custody'][ident]==loc)
            facts=[item['source'],item['association']]
        elif kind=='give':
            require(together and s['custody'].get(ident)==actor)
            facts=[d['items'][ident]['source']]
        elif kind in ('separate','rejoin'):
            require(ident=='party' and together and s['grouped']==(kind=='separate'))
        elif kind=='event':
            facts=self._event(actor,loc,ident)
        elif kind in ('conversation','encounter'):
            record=d['residents' if kind=='conversation' else 'encounters'].get(ident)
            require(record and record['site']==loc)
            if kind=='encounter':
                require(ident not in s['encounters'])
            facts=[record['source'],record['association']]
        elif kind=='report':
            require(together and ident in s['milestones'])
            require(any(r['record']==ident and r['via']=='direct' for r in s['observations'][actor]))
            require(not any(r['record']==ident for r in s['observations'][OTHER[actor]]))
            facts=[self._program['records'][ident]['source']]
        else:
            require(False)
        return list(facts)

    def challenge(self,request,stage,action):
        require(type(request) is str and re.fullmatch('[a-z0-9-]{1,64}',request))
        require(stage in ('preview','confirm','cancel') and self._state['revision']<4096)
        if stage=='preview':
            require(self._state['pending'] is None and self._state['revision']<=4094)
        else:
            require(self._state['pending']==action)
        terms=self._proposal(action)
        return dict(basis=self._basis,head=self.head,revision=self._state['revision'],
                    request=request,stage=stage,action=deepcopy(action),terms=terms)

    def _apply(self,s,c):
        action=c['action']
        if c['stage']=='preview':
            s['pending']=deepcopy(action)
            return
        s['pending']=None
        if c['stage']=='cancel':
            return
        actor=action['actor']
        kind=action['kind']
        record=action['record']
        if kind=='compare':
            origin=s['positions'][actor]
            dest=push(self._source,origin,record)
            audience=PEOPLE if s['grouped'] else [actor]
            for who in audience:
                s['positions'][who]=dest
            s['visited'].append([record,origin,dest])
        elif kind in ('separate','rejoin'):
            s['grouped']=kind=='rejoin'
        elif kind in ('take','give'):
            s['custody'][record]=actor if kind=='take' else OTHER[actor]
        else:
            if kind=='event':
                s['milestones'].append(record)
            elif kind=='encounter':
                s['encounters'].append(record)
            audience=OTHER[actor] if kind=='report' else actor
            s['observations'][audience].append(dict(via='report' if kind=='report' else 'direct',
                record=record,fromActor=actor,revision=s['revision']+1))

    def advance(self,command,attestation):
        # Recheck the full branch, membership and evidence at confirmation.
        require(type(command) is dict and type(command.get('request')) is str)
        request=command['request']
        entry=dict(command=command,attestation=attestation)
        if request in self._seen:
            require(self._seen[request]==seal(entry))
            return self.head
        expected=self.challenge(request,command.get('stage'),command.get('action'))
        require(encode(expected)==encode(command))
        require(hmac.compare_digest(encode(attestation),encode(approval(self._secret,command))))
        state=deepcopy(self._state)
        self._apply(state,command)
        state['revision']+=1
        state['chain']=sign(self._secret,[self.head,entry])
        self._seen[request]=seal(entry)
        self._log.append(deepcopy(entry))
        self._state=state
        return self.head

    def save(self):
        return dict(basis=self._basis,steps=deepcopy(self._log),state=self.status())

    def reopen(self,record,latest):
        """Only on a fresh reader. latest stays independent of the journal."""
        require(not self._log and type(record) is dict and set(record)=={'basis','steps','state'})
        require(record['basis']==self._basis and type(record['steps']) is list and len(record['steps'])<=4096)
        require(type(latest) is str and record['state'].get('chain')==latest)
        try:
            for entry in record['steps']:
                require(type(entry) is dict and set(entry)=={'command','attestation'})
                self.advance(entry['command'],entry['attestation'])
            require(self.head==latest and encode(self.save())==encode(record))
        except BaseException:
            self._state=deepcopy(self._start)
            self._log=[]
            self._seen={}
            raise
        return self
