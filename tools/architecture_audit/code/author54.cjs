'use strict';
// Only published adventure geometry, enemy data and adaptation facts cross this boundary.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {pack,tables:{potions,jewels,encounters}}=require('../../../private/architecture-audit/4.1/inert.json');
assert.deepEqual(pack,require('../../../game/expedition65/data.js'));
assert.equal(encounters.length,14);assert.equal(potions.length,12);assert.equal(jewels.length,10);
const rules='This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.';
const entries={
 den:{patrol:[['sneak','Slip past the patrol'],['charge','Engage the patrol']],vault:[['key','Unlock with the vault key'],['pick','Pick the vault lock'],['force','Force the vault'],['knock','Cast Knock']],supply:[['search','Search the shot crate']],camp:[['inspect','Inspect the bedrolls']]},
 powder:{keg:[['search','Search for a striker'],['disarm','Disable the striker'],['move','Move the keg']]},
 cistern:{dies:[['salvage','Salvage two weapon kits']],basin:pack.components.water.capacities.flatMap(n=>['fill','empty','pour','place'].map(op=>[op+n,op[0].toUpperCase()+op.slice(1)+' the '+n+'-unit vessel']))},
 smith:{forge:[['plans','Read the firearm plans'],...Object.entries(pack.components.plans.products).map(([key,name])=>[key,'Build '+name+' · 1 hour'])],tools:[['reach','Reach for the tools']],construct:[['disturb','Disturb the guardian'],['signal','Ring the forge bell']]},
 lab:{table:[['cache','Search the alchemist’s table']]},
 trove:{vein:[['inspect','Inspect the ore']],hoard:[['open','Open the chest'],['take','Take the treasure'],['finish','Finish the expedition']]}
};
assert.deepEqual(require('../../../private/architecture-audit/4.1/inert.json').tables.starters.map(a=>a.level),[5,5]);
const data={version:1,startLevel:5,restInterval:86400,approach:{patrol:[6,1],signal:[6,1]},pack,potions,jewels,encounters,entries,rules,adaptation:'Adapted geometry, shared-session interactions, equipment and encounters. Adventure adaptation under CC BY-SA 3.0.',weapons:{rifle:{close:40,far:120,dice:[2,10],long:[1,10]},blunderbuss:{close:20,far:20,dice:[3,4]}},attacks:{goblin:[4,1,6,2,'slashing'],armor:[4,1,6,2,'bludgeoning'],tool:[6,1,8,2,'bludgeoning'],mage:[5,1,4,4,'piercing']}};
fs.writeFileSync('campaign/shared-world/mine-data.json',JSON.stringify(data,null,1)+'\n');
