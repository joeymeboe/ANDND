"""Pure continuation decisions. Nothing here executes a task or accepts its result."""
from dataclasses import dataclass
import re

NAME = re.compile(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,95}')
KEY = re.compile(r'[A-Za-z0-9][A-Za-z0-9_./-]{0,179}')
OPERATIONS = {
    'work': 'Do the next permitted step',
    'write': 'Prepare the assigned change',
    'check': 'Check the changed behavior using the smallest necessary check',
    'join': 'Reconcile the required evidence',
    'review': 'Review the assigned submission without taking over its implementation',
    'claim': 'Recheck and claim only this authorized unit through the handoff tool',
    'controller': 'Recheck the approved worker return with its owning controller',
    'reassess': 'Check the reported technical dependency against the current evidence',
}
ROLES = {
    'writer': {'work', 'write', 'check', 'join', 'claim'},
    'coordinator': {'work', 'write', 'check', 'join', 'claim', 'controller'},
    'reviewer': {'review', 'check'},
    'operator': {'work', 'check', 'controller'},
}
HOLDS = {'pause', 'approval', 'review', 'permission', 'resource', 'input',
         'external', 'limit', 'transfer', 'technical', 'stalled', 'disputed'}


def valid_key(key):
    return bool(KEY.fullmatch(key) and all(NAME.fullmatch(p) for p in key.split('/')))


@dataclass(frozen=True)
class Step:
    key: str
    operation: str
    state: str = 'ready'
    proof: str = ''

    @property
    def slot(self):
        return self.key + ':' + self.operation


@dataclass(frozen=True)
class Decision:
    code: str
    step: Step | None = None

    def reply(self):
        if self.step is None:
            return {}
        task = self.step
        # Never splice a prompt, handoff note, shell command or arbitrary path into feedback.
        if not valid_key(task.key):
            raise ValueError('invalid identifier')
        operation = 'reassess' if self.code == 'reassess' else task.operation
        return {'decision': 'block', 'reason': (
            f'ANDND {task.key}. {OPERATIONS[operation]}. Recheck current authority '
            'and holds first. Continue only the existing assignment. Respect pauses, '
            'review boundaries and limits. Do not repeat a completed check or external action.')}


def choose(steps, role, consumed=(), previous=(), limit=None):
    """Only a new proof can advance a continuation chain. Older proofs must still hold."""
    allowed = ROLES[role]
    if not steps:
        return Decision('unbound')
    if any(not valid_key(s.key) or s.operation not in allowed for s in steps):
        return Decision('scope')
    if all(s.state == 'done' for s in steps):
        return Decision('finished')
    if limit is not None and len(consumed) >= limit:
        return Decision('limit')
    if consumed and not set(previous) < proofs(steps):
        return Decision('no-progress')
    for state in ('active', 'ready', 'disputed'):
        for step in steps:
            if step.state != state or step.slot in consumed:
                continue
            if state == 'disputed':
                return Decision('reassess', step)
            return Decision('next', step)
    if any(s.state in ('ready', 'active', 'disputed') for s in steps):
        return Decision('consumed')
    return Decision(next(s.state for s in steps if s.state != 'done'))


def proofs(steps):
    return {s.slot + '=' + s.proof for s in steps if s.state == 'done' and s.proof}


def controller_return(assigned, finished, *, authorized, state, prior=(), previous=()):
    """For a controller that already holds its approval. Never start, retry or take a job."""
    if not authorized or state != 'exhausted':
        return Decision('controller-held')
    if len(set(assigned)) != len(assigned) or not set(finished) <= set(assigned):
        return Decision('scope')
    return choose([Step(k, 'controller', 'done', finished[k]) if k in finished
                   else Step(k, 'controller') for k in assigned], 'operator', prior, previous)
