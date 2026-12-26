"""Negative controls for task 1.2. Change only in-memory copies of inert records."""
from copy import deepcopy
from expectations import OUT, index, parse, read_inputs
from expectations_trip import observed, require


def reject(fn, reason):
    try:
        fn()
    except ValueError as exc:
        require(reason in str(exc), 'wrong refusal '+str(exc))
    else:
        raise ValueError('accepted negative '+reason)


def main():
    cfg=parse((OUT/'inputs.json').read_bytes())
    _,docs,_,read,_=read_inputs(cfg)
    prior=docs['5.3/ui/example']['journeys'][0]
    receipt=read('5.3/ui/proof-320/receipt',prior['receipt'])
    def apply(r):
        observed(r,cfg['exaltation'],prior['screens'])
    def changed(field,n,attr,value,why):
        r=deepcopy(receipt)
        r[field][n][attr]=value
        reject(lambda:apply(r),why)
    apply(receipt)
    changed('events',9,'actor','ally','confirmation')
    changed('events',42,'action',receipt['events'][9]['action'],'confirmation')
    changed('screens',6,'caps',[{'id':'psi','left':2,'max':4}],'transfer debit')
    changed('screens',15,'rev',483,'resume drift')
    queued=deepcopy(receipt)
    queued['events'].append(queued['events'][42])
    reject(lambda:apply(queued),'incomplete route')
    recipient=deepcopy(receipt)
    recipient['events'][-1]['action']='Control other'
    reject(lambda:apply(recipient),'wrong recipient')
    reject(lambda:index([{'id':'x'},{'id':'x'}]),'duplicate id')
    different=deepcopy(cfg)
    different['public']['game/house-choices43.js']='0'*64
    reject(lambda:read_inputs(different),'different snapshot')
    scoped=parse((OUT/'inventory.json').read_bytes())
    qualified=scoped['identities']['exp-mantle-of-pride/exp-exaltation']
    require(qualified['priceRows']==[407,408,409,410,411] and
            set(qualified['earnedByField']['modes'])==set(qualified['profiles31']),'grant join')
    require([s['slot'] for s in scoped['samples54'] if s['cls']=='mystic'].count('ally')==2,'omitted ally')
    print('1.2 inert checks passed. 8 refusals, clean control, qualified mode and actor join.')


if __name__=='__main__':
    main()
