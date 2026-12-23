/** Starter character preview. Level five is a provisional balancing milestone;
 * character looks are independent of X, player titles, and the wallet. */
export const playerCharacterLevel=5;
export const playerCharacters=[
 {id:'violet_traveler',name:'Violet traveler',coat:'#8171bc',scarf:'#e9c789'},
 {id:'moon_traveler',name:'Moon traveler',coat:'#528899',scarf:'#f1d0b2'},
] as const;
export type PlayerCharacterId=typeof playerCharacters[number]['id'];
export function characterUnlocked(levelReached:unknown):boolean {
 return typeof levelReached==='number'&&Number.isSafeInteger(levelReached)&&levelReached>=playerCharacterLevel;
}
export function equippedPlayerCharacter(id:unknown,levelReached:unknown){
 return characterUnlocked(levelReached)?playerCharacters.find(c=>c.id===id)??null:null;
}
export function parseCharacterReceipt(input:unknown,owner:string){
 if(!input||typeof input!=='object')return null;
 const r=input as Record<string,unknown>;
 if(r.owner_id!==owner||!['equipped','changed','locked'].includes(String(r.outcome))||typeof r.title_level_reached!=='number'||!Number.isSafeInteger(r.title_level_reached)||r.title_level_reached<1)return null;
 if(r.equipped_character!==null&&!equippedPlayerCharacter(r.equipped_character,r.title_level_reached))return null;
 return {outcome:r.outcome as 'equipped'|'changed'|'locked',level:r.title_level_reached,character:r.equipped_character as PlayerCharacterId|null};
}
