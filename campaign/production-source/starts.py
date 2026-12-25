"""One private setup receipt per admitted play, with no public draw API.

Only the trusted host admits fresh identities, authorizes reveals, supplies the
integrity key and retains the current receipt separately. This adapter targets
disposable local storage. Authenticated records are private, not encrypted.
"""
from collections import defaultdict
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
from secrets import randbelow
import sqlite3


def require(ok):
    if not ok:
        raise ValueError('Invalid setup or authority')


def token(x):
    return type(x) is str and re.fullmatch('[a-z][a-z0-9_-]{0,63}',x)


def wire(x):
    return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=True,allow_nan=False)


def hash_of(x):
    return hashlib.sha256(wire(x).encode()).hexdigest()


def fields(x,*names):
    require(type(x) is dict and set(x)==set(names))


def validate(policy):
    fields(policy,'edition','pools','steps')
    require(token(policy['edition']) and type(policy['pools']) is dict and 1<=len(policy['pools'])<=32)
    for name,cards in policy['pools'].items():
        require(token(name) and type(cards) is list and 1<=len(cards)<=256
                and all(token(k) for k in cards) and len(cards)==len(set(cards)))
    require(type(policy['steps']) is list and 1<=len(policy['steps'])<=64)
    known=set()
    for step in policy['steps']:
        fields(step,'id','pool','fixed','replace','when')
        slot,pool,fixed,when=(step[k] for k in ('id','pool','fixed','when'))
        require(token(slot) and slot not in known and token(pool) and pool in policy['pools'])
        require(type(step['replace']) is bool and (fixed is None or fixed in policy['pools'][pool]))
        if when is not None:
            fields(when,'slot','equals')
            require(token(when['slot']) and when['slot'] in known and token(when['equals']))
            parent=next(p for p in policy['steps'] if p['id']==when['slot'])
            require(when['equals'] in policy['pools'][parent['pool']])
        known.add(slot)


def select(policy, *, draw=None, prior=None):
    """Replay uses explicit choices. It never consults a random source."""
    validate(policy)
    require((draw is None)!=(prior is None))
    if prior is not None:
        require(type(prior) is dict)
    result={}
    removed=defaultdict(set)
    for step in policy['steps']:
        slot,pool,when=step['id'],step['pool'],step['when']
        if when is not None and result.get(when['slot'])!=when['equals']:
            continue
        candidates=[c for c in policy['pools'][pool] if c not in removed[pool]]
        require(candidates)
        if prior is not None:
            require(slot in prior)
            chosen=prior[slot]
        elif step['fixed'] is not None:
            chosen=step['fixed']
        else:
            i=draw(len(candidates))
            require(type(i) is int and 0<=i<len(candidates))
            chosen=candidates[i]
        require(chosen in candidates and step['fixed'] in (None,chosen))
        result[slot]=chosen
        if not step['replace']:
            removed[pool].add(chosen)
    require(prior is None or result==prior)
    return result


def interrupted(stage):
    pass


class Starts:
    """The caller provides an existing owner-only directory and a synthetic test key."""
    def __init__(self, directory, key, *, create=False):
        folder=Path(directory)
        require(type(key) is bytes and len(key)>=32 and folder.is_dir() and not folder.is_symlink())
        require(folder.stat().st_uid==os.getuid() and folder.stat().st_mode&0o077==0)
        path=folder/'starts.sqlite'
        if create:
            fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
            os.close(fd)
        require(path.is_file() and not path.is_symlink() and path.stat().st_nlink==1 and
                path.stat().st_uid==os.getuid() and path.stat().st_mode&0o077==0)
        self.db=sqlite3.connect(path.as_uri()+'?mode=rw',uri=True,isolation_level=None,timeout=2)
        self.key=key
        self.db.execute('pragma synchronous=FULL')
        if create:
            self.db.execute('CREATE TABLE starts(play TEXT PRIMARY KEY, body TEXT NOT NULL, head TEXT NOT NULL UNIQUE)')
            self.db.execute('CREATE TABLE issued(play TEXT PRIMARY KEY, head TEXT NOT NULL)')

    def close(self):
        self.db.close()

    def _seal(self,data):
        return hmac.new(self.key,wire(data).encode(),hashlib.sha256).hexdigest()

    def _load(self,play,head):
        require(token(play))
        row=self.db.execute('SELECT body,head FROM starts WHERE play=?',(play,)).fetchone()
        require(self.db.execute('SELECT head FROM issued WHERE play=?',(play,)).fetchone()==(head,))
        require(row is not None and type(head) is str and hmac.compare_digest(head,row[1]))
        data=json.loads(row[0])
        require(wire(data)==row[0] and hmac.compare_digest(self._seal(data),head))
        require(data['play']==play and data['phase'] in ('sealed','active') and data['schema']==1)
        return data

    def _save(self,data):
        head=self._seal(data)
        self.db.execute('INSERT INTO starts VALUES(?,?,?) ON CONFLICT(play) DO UPDATE SET body=excluded.body,head=excluded.head',
                        (data['play'],wire(data),head))
        self.db.execute('INSERT INTO issued VALUES(?,?) ON CONFLICT(play) DO UPDATE SET head=excluded.head',
                        (data['play'],head))
        return head

    def _transaction(self,fn):
        self.db.execute('BEGIN IMMEDIATE')
        try:
            value=fn()
            self.db.execute('COMMIT')
            return value
        except BaseException:
            self.db.execute('ROLLBACK')
            raise

    def inherited(self, campaign, play, revision, policy, choices):
        """Fixture issuer. A real inherited setup needs its own verified importer."""
        require(all(token(x) for x in (campaign,play,revision)))
        selected=select(policy,prior=choices)
        doc=dict(schema=1,campaign=campaign,play=play,revision=revision,
                 policy=hash_of(policy),choices=selected)
        return {'document':doc,'tag':self._seal(doc)}

    def admission(self,request,policy,inherited=None):
        """Host-only issuance for test fixtures, never exported through a player interface."""
        return self._seal(['admit',request,policy,inherited])

    def approval(self,play,head,event):
        return self._seal(['grant',play,head,event])

    def start(self, request, policy, *, admission=None, inherited=None, draw=randbelow, fault=interrupted):
        """Reusing the original admitted request resumes its exact durable result.

        An admission is an internal host assertion of a fresh identity or a
        pinned inherited artifact. Missing records never authorize drawing.
        """
        fields(request,'campaign','play','revision','request','writer','mode')
        require(all(token(x) for x in request.values()) and request['mode'] in ('new','inherit'))
        validate(policy)
        play=request['play']
        inherited_pin=None if inherited is None else hash_of(inherited)
        expected={'request':hash_of(request),'policy':hash_of(policy),'inherited':inherited_pin}
        require(type(admission) is str and hmac.compare_digest(admission,self.admission(request,policy,inherited)))
        require((request['mode']=='inherit')==(inherited is not None))

        def reserve():
            prior=self.db.execute('SELECT head FROM starts WHERE play=?',(play,)).fetchone()
            if prior:
                durable=self._load(play,prior[0])
                require(durable['admission']==expected and durable['origin']==request)
                return prior[0],durable
            require(self.db.execute('SELECT head FROM issued WHERE play=?',(play,)).fetchone() is None)
            fault('before-selection')
            if inherited is not None:
                fields(inherited,'document','tag')
                doc=inherited['document']
                fields(doc,'schema','campaign','play','revision','policy','choices')
                require(inherited['tag']==self._seal(doc) and doc['schema']==1 and doc['policy']==hash_of(policy))
                require(all(doc[k]==request[k] for k in ('campaign','play','revision')))
                choices=select(policy,prior=doc['choices'])
            else:
                choices=select(policy,draw=draw)
            data=dict(schema=1,play=play,revision=request['revision'],origin=dict(request),
                      admission=expected,phase='sealed',choices=choices,events=[],migrations=[])
            return self._save(data),data
        head,reserved=self._transaction(reserve)
        fault('sealed')
        def activate():
            # Another retry may have finished publication between transactions.
            # Only accept its exact successor, never an unrelated newer record.
            if reserved['phase']=='sealed':
                published=self._seal(dict(reserved,phase='active'))
                if self.db.execute('SELECT head FROM issued WHERE play=?',(play,)).fetchone()==(published,):
                    self._load(play,published)
                    return published
            current=self._load(play,head)
            if current['phase']=='active':
                return head
            current['phase']='active'
            receipt=self._save(current)
            fault('before-publish')
            return receipt
        receipt=self._transaction(activate)
        fault('published')
        return receipt

    def recover(self, play, head, policy, revision):
        data=self._load(play,head)
        require(data['phase']=='active' and data['revision']==revision and
                data['admission']['policy']==hash_of(policy))
        select(policy,prior=data['choices'])
        return {'play':play,'revision':revision,'phase':'active','sequence':len(data['events'])}

    def migrate(self, play, head, policy, target, approved_pairs):
        def move():
            data=self._load(play,head)
            self.recover(play,head,policy,data['revision'])
            old=data['revision']
            require(token(target) and old!=target and (old,target) in approved_pairs)
            data['migrations'].append([old,target])
            data['revision']=target
            return self._save(data)
        return self._transaction(move)

    def disclose(self,play,head,event,*,approved):
        """Both event and approval must originate with the authoritative game writer."""
        fields(event,'request','slot','audience','writer')
        require(all(token(event[k]) for k in ('request','slot','writer')))
        to=event['audience']
        require(type(to) is list and 1<=len(to)<=16 and all(token(v) for v in to) and len(to)==len(set(to)))
        require(type(approved) is str and hmac.compare_digest(approved,self.approval(play,head,event)))
        def commit():
            data=self._load(play,head)
            require(data['phase']=='active' and event['slot'] in data['choices']
                    and data['origin']['writer']==event['writer'])
            for old in data['events']:
                if old['request']==event['request']:
                    require(old==event)
                    return head
            data['events'].append(event)
            return self._save(data)
        return self._transaction(commit)

    def view(self,play,head,actor):
        require(token(actor))
        data=self._load(play,head)
        require(data['phase']=='active')
        grants={e['slot'] for e in data['events'] if actor in e['audience']}
        return {'play':play,'known':{slot:data['choices'][slot] for slot in sorted(grants)}}
