/** Review-build companion concepts. The level-10 gate and visual/content
 * choices are provisional pending the owner's final balancing. Companions
 * speak only for already-authorized study alerts; X retains his own role. */
export const playerCompanionLevel=10;
export const playerCompanions=[
 {id:'mochi',name:'Mochi',detail:'A little cat who likes calm study sessions.',voice:'A small step is enough. Your study time is ready.'},
 {id:'moss',name:'Moss',detail:'A tiny frog who takes things one page at a time.',voice:'One page at a time. Your study session is ready.'},
] as const;
export type PlayerCompanionId=typeof playerCompanions[number]['id'];
export function companionUnlocked(level:unknown){return typeof level==='number'&&Number.isSafeInteger(level)&&level>=playerCompanionLevel;}
export function playerCompanion(id:unknown){return playerCompanions.find(c=>c.id===id)??null;}
export function equippedPlayerCompanion(id:unknown,level:unknown){return companionUnlocked(level)?playerCompanion(id):null;}
export function studyCompanionCopy(id:unknown){const companion=playerCompanion(id);return companion?{title:companion.name+' · LifeQuest',body:companion.voice}:{title:'LifeQuest',body:'Time for your study session.'};}
export function parseCompanionReceipt(value:unknown,owner:string){
 if(!value||typeof value!=='object')return null;const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||!['equipped','changed','locked'].includes(String(r.outcome))||typeof r.title_level_reached!=='number'||!Number.isSafeInteger(r.title_level_reached)||r.title_level_reached<1)return null;
 if(r.equipped_companion!==null&&!equippedPlayerCompanion(r.equipped_companion,r.title_level_reached))return null;
 return {outcome:r.outcome as 'equipped'|'changed'|'locked',level:r.title_level_reached,companion:r.equipped_companion as PlayerCompanionId|null};
}
