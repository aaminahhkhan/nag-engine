/** Optional cosmetic palettes. Durable reached level, never current Trust. */
export const playerThemes=[
 {id:'plum_glow',name:'Plum Glow',level:3,detail:'Warm plum evenings with a soft rose paper tone.'},
 {id:'indigo_moon',name:'Indigo Moon',level:15,detail:'Cool indigo skies with pale lavender paper.'},
] as const;
export type PlayerThemeId=typeof playerThemes[number]['id'];
export function equippedPlayerTheme(id:unknown,level:unknown){
 return typeof level==='number'&&Number.isSafeInteger(level)?playerThemes.find(t=>t.id===id&&level>=t.level)??null:null;
}
export function parsePlayerThemeReceipt(value:unknown,owner:string,requested:PlayerThemeId|null){
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||!['equipped','changed','locked'].includes(String(r.outcome))||
    typeof r.title_level_reached!=='number'||!Number.isSafeInteger(r.title_level_reached)||r.title_level_reached<1)return null;
 if(r.equipped_theme!==null&&!equippedPlayerTheme(r.equipped_theme,r.title_level_reached))return null;
 if(r.outcome==='equipped'&&r.equipped_theme!==requested)return null;
 return {outcome:r.outcome as 'equipped'|'changed'|'locked',theme:r.equipped_theme as PlayerThemeId|null,level:r.title_level_reached};
}
