"""Private local conditions pinned to the first inventory. No travel grants."""
import house_inventory43 as H
from atlas import require
DEST=H.ROOT/'conditions43.json'

def build():
    inv=H.verified()
    records,ids=H.material()
    old=H.A.read(H.A.OUTPUT,H.ADMISSION)
    rooms={v['place']:k for k,v in inv['places'].items()}
    def ref(n):
        key=ids[records[n]['id']]
        require(inv['records'][key]['source']==H.g.checksum(records[n]))
        return rooms.get(key,key)
    def data(n):return records[n]['data']
    quest=data(168)
    seq=[174,179]
    require([quest['access'],quest['complete']]==[records[n]['id'] for n in seq])
    require(quest['choices']==data(176)['branches']==[records[i]['id']for i in (177,178)])
    require(data(174)['anyOf']==[records[i]['id'] for i in (161,163)])
    require(data(174)['search']==records[25]['id'] and
            data(179)['destination']==quest['entry']==records[57]['id'])
    require([m['level']for m in old['milestones']]==[quest['onAccessLevel'],quest['onEscapeLevel']]==[2,3])
    require(all(m['readerFact'] is None for m in old['milestones']))
    # Conditions describe accepted facts, never inputs from the client.
    milestones=[
        dict(when='find',at=ref(25),prior=[ref(161),ref(163)],proof=ref(174),checks=[ref(181),ref(188)]),
        dict(when='arrive',at=ref(57),prior=[ref(177),ref(178)],proof=ref(179),checks=[ref(171),ref(176)])]
    for j,m in enumerate(milestones):
        pin=old['milestones'][j]
        m.update(level=j+2,source=pin['source'],offset=pin['offset'],target='living',
                 audience='recipient',repeat=False,scope='local',sequence=j+1)
    # Source condition, approved observing group, cardinality and scope.
    specs=[
        (142,'exposure','affected','turn','local-only'),
        (169,'destruction','present','per-destruction','adjudicated-only'),
        (170,'interact','present','first','local'),
        (171,'depart','affected','per-active-spirit','until-release'),
        (172,'place','present','once-per-subject','bonus-once'),
        (173,'disturb','present','one-shared-entity','until-defeat'),
        (174,'find','present','once','advance'),
        (175,'enter','present','per-phase','audible-only'),
        (176,'reach','present','first','unresolved'),
        (177,'verified','present','exclusive','adjudicated-only'),
        (178,'refuse','present','exclusive','return-conditions'),
        (179,'arrive','survivors','once','local-stop')]
    events={ref(n):dict(verb=verb,audience=who,repeat=repeat,scope=scope,conditions=data(n))
        for n,verb,who,repeat,scope in specs}
    require(len(events)==len(specs) and set(ref(i)for i,r in enumerate(records) if r['kind']=='event')<=events.keys())
    return dict(format='house.conditions.1',edition=inv['edition'],revision=inv['revision'],
        quest=ref(168),milestones=milestones,events=events,permissions=[],
        dispositions=dict(withdraw='resume',interrupted='pending',capacity='storage',
            loss='survivor',defeat='terminal',finished='local',other='outside'),
        excluded=dict(regional='outside',clue='prerequisite',preview='uncommitted',combat='absent',
                      arrival='insufficient',older='other-edition',unconfirmed='unresolved'))
if __name__=='__main__':
    import os
    os.umask(0o077)
    print(H.publish(DEST,build()))
