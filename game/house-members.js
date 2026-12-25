// Validate a House draft without loading the demonstration campaign.
const AreaPlay=Object.freeze({
  canBuild(area,draft,values={}){
    if(area.startLevel!==1||area.heroes?.creator!==2||draft?.creator!==2)return false;
    try{
      const team=Characters.creator2.members(draft,values);
      return ['hero','ally'].every(id=>area.heroes.classes.includes(team[id].cls));
    }catch{return false}
  },
  character(area,id,state){
    Area.valid(area.heroes?.creator===2&&state.partyBuild?.creator===2);
    return Characters.creator2.members(state.partyBuild)[id];
  }
});
