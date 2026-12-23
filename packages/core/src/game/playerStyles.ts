/** Cosmetic-only virtual Coin shop. Provisional balancing, no paid API or real currency. */
export const playerStyles=[
 {id:'rainy_teal',name:'Rainy Teal',kind:'theme',cost:55,level:5,detail:'Deep teal, muted mint and a quiet cream paper.'},
 {id:'starlight_icons',name:'Starlight icons',kind:'icons',cost:30,level:5,detail:'A tiny original pixel icon set for the Home navigation.'},
] as const;
export type PlayerStyleId=typeof playerStyles[number]['id'];
export const rainyTeal=playerStyles[0],starlightIcons=playerStyles[1];
export function parseOwnedPlayerStyles(value:unknown):PlayerStyleId[]|null{
 if(!Array.isArray(value)||new Set(value).size!==value.length||value.some(id=>!playerStyles.some(item=>item.id===id)))return null;
 return value as PlayerStyleId[];
}
export function equippedPlayerIconSkin(id:unknown,level:unknown,owned:unknown=[]){
 return id===starlightIcons.id&&typeof level==='number'&&Number.isSafeInteger(level)&&level>=starlightIcons.level&&
  parseOwnedPlayerStyles(owned)?.includes(starlightIcons.id)?starlightIcons:null;
}
export function parsePlayerStylePurchase(value:unknown,owner:string,item:PlayerStyleId){
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>,owned=parseOwnedPlayerStyles(r.owned_styles);
 if(!owned||r.owner_id!==owner||r.item!==item||!playerStyles.some(s=>s.id===item)||
  !['purchased','already_owned','locked','not_enough_coins','wallet_changed','price_changed'].includes(String(r.outcome))||
  typeof r.coins!=='number'||!Number.isSafeInteger(r.coins)||typeof r.price!=='number'||!Number.isSafeInteger(r.price)||r.price<1)return null;
 if((r.outcome==='purchased'||r.outcome==='already_owned')!==owned.includes(item))return null;
 return {outcome:r.outcome as 'purchased'|'already_owned'|'locked'|'not_enough_coins'|'wallet_changed'|'price_changed',owned,coins:r.coins,price:r.price};
}
export function parsePlayerIconReceipt(value:unknown,owner:string,requested:typeof starlightIcons.id|null){
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>,owned=parseOwnedPlayerStyles(r.owned_styles);
 if(!owned||r.owner_id!==owner||!['equipped','changed','locked'].includes(String(r.outcome))||
    typeof r.title_level_reached!=='number'||!Number.isSafeInteger(r.title_level_reached)||r.title_level_reached<1)return null;
 if(r.equipped_icon_skin!==null&&!equippedPlayerIconSkin(r.equipped_icon_skin,r.title_level_reached,owned))return null;
 if(r.outcome==='equipped'&&r.equipped_icon_skin!==requested)return null;
 return {outcome:r.outcome as 'equipped'|'changed'|'locked',skin:r.equipped_icon_skin as typeof starlightIcons.id|null,level:r.title_level_reached,owned};
}
