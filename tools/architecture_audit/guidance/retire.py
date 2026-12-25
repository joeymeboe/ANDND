from aliases import *
proofs={
'campaign/session-zero44.cjs':r'graphics\.contentPlay\s*=|[Ff]ield[s]?\.\w+\(|[Pp]layer37\.play\(',
'campaign/player37-play.cjs':r'function (?:advance|demo|play)\(',
'campaign/player37.cjs':r'function (?:settle|resolve|send|outcome)\(',
'game/zero-link44.js':r'contentPlay\s*=packs|\bcontentPlay:1',
'game/build.cjs':r'area-play\.js|trials\.js|wolf-duel\.js|bell-quest\.js',
'game/session-ui.js':r'function depart\(|ContentPlay\.|content-play|area-play|[Ee]xpedition\w*\.start\(',
'game/creator-ui.js':r'ui\.expeditionAction|expedition\?button',
'game/square.js':r'function (?:transition|startCombat|advance|resolve|walk)\(',
'game/area-play.js':r'function (?:create|request|options|step|applyEntry)\(',
'campaign/content-packs/transfer.cjs':r'field\.cjs.*configure|function authorize\(',
'game/content-packs/panel.js':r'options\.play\(installed\)'}
def retire():
    ops={x['path']:x for x in p.read(base/'4.1/gameplay-v4.jsonl')}
    a=[];b=[]; hist=collections.Counter(); seen={}
    for r in p.read(d/'alias-context.jsonl'):
        if r['context']!='inherited-desktop':continue
        match,src=r['source'][0];x=ops[src];m=decode.inputs[r['id']];h=r['sha256']
        assert src.endswith(('.js','.cjs')) and m['nlink']==1
        if match=='exact':
            evidence=x['ranges']
        else:
            if h not in seen:
                lines=decode.retrieve(r['id']).decode().splitlines()
                seen[h]=[dict(line=i,match=t[0],sha256=digest(l.encode())) for i,l in enumerate(lines,1) if (t:=re.search(proofs[src],l))]
            evidence=seen[h]
        obj=dict(id=r['id'],path=r['path'],before=h,dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,source=src,match=match,proof=evidence,group=x['group'],kind='inactive deployment code only',role='whole retired deployment file, preserve all mixed code and constants in seal. Never apply to canonical source',producer=r['producer'],approval=False)
        (a if evidence else b).append(obj)
        if not evidence:hist[src]+=1
    assert len(a)+len(b)==2780
    for name,data in [('retirement',a),('no-proof',b)]: (d/(name+'.json')).write_text(json.dumps(data))
    print(len(a),len(b),hist)
if __name__=='__main__':retire()
def supplement():
    yes=[];no=[]
    for x in json.loads((d/'no-proof.json').read_text()):
        lines=decode.retrieve(x['id']).decode().splitlines()
        for i,l in enumerate(lines,1):
            if x['source']=='game/build.cjs' and 'content-packs/play' in l or x['source']=='game/session-ui.js' and 'ContentPackPlay' in l:
                x['proof'].append(dict(line=i,match='field client compiler or caller',sha256=digest(l.encode())))
        (yes if x['proof'] else no).append(x)
    for name,data in [('extra',yes),('hold',no)]: (d/(name+'.json')).write_text(json.dumps(data))
    print(len(yes),len(no))
if __name__=='__main__':supplement()
