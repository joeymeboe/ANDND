"""Reviewed local proposals. Suggestions only. The controller owns authorization."""


# 46f554302812b376640f296ab0381461fb86c7699f9efbcfda9aa594f0398b13
def suggest_route(data):
    if data.get('missing'):
        return 'refer'
    kind = data.get('kind')
    language = data.get('language')
    if kind in ('inventory', 'replay', 'room'):
        return 'script'
    if kind == 'function' and language == 'python':
        return 'draft'
    return 'refer'


# 80c16232c10499b21bb516a3e5b34d90a057b4f14347e82f67f798454fe2c02e
def pending_steps(data):
    steps = data['steps']
    done = set(data['done'])
    for i, step in enumerate(steps):
        if step not in done:
            return steps[i:]
    return []
