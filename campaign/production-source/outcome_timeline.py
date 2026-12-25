"""Match explicit delay/interval dice to two unique readings on the cited page."""
import re
from outcome_program import checked, inputs, FOLDER, BASE, seal, identity, require, PINS

INVENTORY='cc5f1ace7f4b7c54519f6d45d78cd9dc3defa48adf82904e230ca36d5e048c00'
PROGRAM='da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c'


def measurement():
    source, controls = inputs()
    declarations=checked(BASE/'outcome-program.json',PROGRAM)
    record,=[r for r in source if r['kind']=='event' and 'delayDays' in r['data']]
    unit,=record['evidence']
    rule=declarations['delayed']
    require(record['basis']=='explicit' and rule['id']==identity(record))
    manifest=checked(FOLDER/'inventory.json',INVENTORY)
    layer=checked(FOLDER/(unit+'.json'),manifest['units'][unit])
    require(not layer['permissions'] and layer['unit']==unit)
    require(layer['source']==controls['identities']['records']['sites'][unit]['source'])
    scan,=layer['layers']
    matches=[]
    words=scan['words']
    for field,name in [('delayDays','days'),('durationHours','hours')]:
        die=record['data'][field]
        spec=rule[field]
        require(die==str(spec['number'])+'d'+str(spec['sides']) and seal(die)==spec['source'])
        index,=[i for i,w in enumerate(words) if w[5].lower()==die.lower()]
        literal,units=words[index:index+2]
        require(re.fullmatch(name+r'[.,;:]?',units[5],re.I))
        require(literal[6:]==units[6:] and 0<=units[0]-literal[2]<=24)
        require(min(literal[4],units[4])>=80)
        matches.append(dict(index=index,proof=seal([literal,units]),confidence=min(literal[4],units[4]),
                            source=spec['source']))
    require(matches[0]['index']<matches[1]['index'])
    accepted=controls['timing']['approved']
    candidate,=[r for r in controls['outcome-sources']['times'] if r['unit']==unit and r['id'] in accepted]
    grant=accepted[candidate['id']]
    require(grant['proof']['proof']['allOptical'] and grant['source']==seal(candidate))
    m=grant['measure']
    require(m['clock']=='second' and m['scale']==3600 and
            all(m[k]==rule['durationHours'][k] for k in ('number','sides')))
    return dict(permissions=[],authority='duration-comparison-only',program=PROGRAM,
                source=seal(record),evidence=manifest['units'][unit],timing=PINS['timing'],
                handle=candidate['id'],region=candidate['region'],matches=matches)
