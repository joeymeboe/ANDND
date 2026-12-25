"""Private author comparison only. Never supply group or actor data to the game."""
from atlas import g,require
from atlas_rulebook import bound
import actor_review31 as A

DIGEST='bce868707b27a0cfc7223e763dac15f5378899fdca79004dc276a53638d448aa'

def verified():
    return bound('faction-sources35',DIGEST)

class Review:
    def __init__(self,revision,role,case,head):
        d=verified();prior=A.verified()['group']
        require(d['revision']==revision and role=='editor' and d['original']==g.checksum(prior))
        require(d['permissions']==[] and all(d[field] is None for field in
                  ('resources','eligibility','channel','duration','witnesses')))
        require(type(head) is str and len(head)==64 and type(case) is str and case in d['responses'])
        row=d['responses'][case]
        require(row['group']==d['group'] and not row['permissions'])
        self._original=d['original'];self._local=d['group']
        self._membership={d['group']:[d['subjects']['local']],d['original']:prior['membership']}
        self._head=head
        self._case=row
        self._proof=g.checksum([DIGEST,role,case,row,head])
    def offer(self,group,member):
        require(type(group) is str and group in self._membership and member in self._membership[group])
        basis=g.checksum([self._proof,group,member])
        return dict(subject=basis,event=g.checksum([self._proof,self._case['condition']]),
                    head=self._head,permissions=[])
    def compare(self,group,member,ticket,fact,head):
        expected=self.offer(group,member)
        require(head==self._head and g.encode(ticket)==g.encode(expected) and
                (fact is None or type(fact) is bool))
        if group==self._original:status='no-matching-policy'
        elif fact is None:status='pending'
        elif fact:status='conditional-reference'
        else:status='unwritten'
        # A direct consequence is evidence for a reviewer. A member cannot
        # cause a report or spend on behalf of the group by observing it.
        target=g.checksum([expected,self._case['result']]) if status=='conditional-reference' else None
        return dict(status=status,reference=target,charge=None,recipients=[],permissions=[])
