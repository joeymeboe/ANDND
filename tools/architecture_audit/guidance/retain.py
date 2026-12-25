from aliases import *
def retain():
    reasons={
    'transfer.cjs':'approve activate withdraw handle installation and policy, no field configuration',
    'panel.js':'render and run manage installed content without field launch',
    'zero-link44.js':'exchange and play transport requests without selecting separate field play',
    'session-zero44.cjs':'serve and accept transport; no independent field negotiation',
    'build.cjs':'assemble sets creator preview flag only, no field client. Do not promote this historical build',
    'session-ui.js':'request dispatches to link.play. Legacy remote dependency requires review before any reuse, no separate field launcher',
    'creator-ui.js':'partyData and review implement character input and validation. Preview alone does not select a competing engine'}
    result=[]
    for x in json.loads((d/'hold.json').read_text()):
        source=decode.retrieve(x['id']).decode()
        assert not re.search(r'ContentPackPlay|contentPlay|content-packs/play|content-play|player37-play|Player37|wolf-duel|bell-quest|area-play|\btrials\b|ui.expeditionAction',source)
        x.update(reason=reasons[Path(x['source']).name],methods=[[n,t[1]] for n,l in enumerate(source.splitlines(),1) if (t:=re.search(r'function\s+(\w+)\s*\(',l))],decision='retain for historic comparison. Prohibit rebuild or promotion pending shared owner check.')
        result.append(x)
    (d/'retained.json').write_text(json.dumps(result))
if __name__=='__main__':retain()
