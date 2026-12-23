/** Starter character preview. Level five is a provisional balancing milestone;
 * character looks are independent of X, player titles, and the wallet. */
export const playerCharacterLevel=5;
export const playerCharacters=[
 {id:'violet_traveler',name:'Violet traveler',coat:'#8171bc',scarf:'#e9c789',cost:0},
 {id:'moon_traveler',name:'Moon traveler',coat:'#528899',scarf:'#f1d0b2',cost:0},
 {id:'raincoat_traveler',name:'Raincoat traveler',coat:'#d1a24e',scarf:'#8badd0',cost:45},
] as const;
export type PlayerCharacterId=typeof playerCharacters[number]['id'];
export function characterUnlocked(levelReached:unknown):boolean {
 return typeof levelReached==='number'&&Number.isSafeInteger(levelReached)&&levelReached>=playerCharacterLevel;
}
export const raincoatTraveler=playerCharacters[2];
export function parseOwnedPlayerLooks(value:unknown):PlayerCharacterId[]|null{
 if(!Array.isArray(value)||new Set(value).size!==value.length||value.some(id=>!playerCharacters.some(c=>c.id===id&&c.cost>0)))return null;
 return value as PlayerCharacterId[];
}
export function ownedPlayerCharacters(levelReached:unknown,owned:unknown=[]){
 const paid=parseOwnedPlayerLooks(owned)??[];
 return characterUnlocked(levelReached)?playerCharacters.filter(c=>c.cost===0||paid.includes(c.id)):[];
}
export function equippedPlayerCharacter(id:unknown,levelReached:unknown,owned:unknown=[]){
 return ownedPlayerCharacters(levelReached,owned).find(c=>c.id===id)??null;
}
export function parseCharacterReceipt(input:unknown,owner:string){
 if(!input||typeof input!=='object')return null;
 const r=input as Record<string,unknown>;
 if(r.owner_id!==owner||!['equipped','changed','locked'].includes(String(r.outcome))||typeof r.title_level_reached!=='number'||!Number.isSafeInteger(r.title_level_reached)||r.title_level_reached<1)return null;
 const owned=parseOwnedPlayerLooks(r.owned_looks??[]);if(!owned)return null;
 if(r.equipped_character!==null&&!equippedPlayerCharacter(r.equipped_character,r.title_level_reached,owned))return null;
 return {outcome:r.outcome as 'equipped'|'changed'|'locked',level:r.title_level_reached,character:r.equipped_character as PlayerCharacterId|null,owned};
}

export function parsePlayerLookPurchase(input:unknown,owner:string){
 if(!input||typeof input!=='object')return null;const r=input as Record<string,unknown>;
 const owned=parseOwnedPlayerLooks(r.owned_looks);
 if(r.owner_id!==owner||!owned||r.item!==raincoatTraveler.id||!['purchased','already_owned','locked','not_enough_coins','wallet_changed','price_changed'].includes(String(r.outcome))||typeof r.coins!=='number'||!Number.isSafeInteger(r.coins)||typeof r.price!=='number'||!Number.isSafeInteger(r.price)||r.price<1)return null;
 if((r.outcome==='purchased'||r.outcome==='already_owned')!==owned.includes(raincoatTraveler.id))return null;
 return {outcome:r.outcome as 'purchased'|'already_owned'|'locked'|'not_enough_coins'|'wallet_changed'|'price_changed',owned,coins:r.coins,price:r.price};
}
