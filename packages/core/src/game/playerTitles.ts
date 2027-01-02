/** Earned title labels are deliberately separate from purchases and trust. */
export const playerTitles = [
  {id:'steady_steps',name:'Steady Steps',level:5,detail:'Little steps count, too.'},
  {id:'quiet_resolve',name:'Quiet Resolve',level:10,detail:'Progress doesn’t have to be loud.'},
  {id:'own_rhythm',name:'Own Rhythm',level:20,detail:'A pace that belongs to you.'},
] as const;
export type PlayerTitleId=typeof playerTitles[number]['id'];
export function ownedPlayerTitles(levelReached:number|undefined) {
 return typeof levelReached==='number' && Number.isInteger(levelReached)
  ? playerTitles.filter(title=>levelReached>=title.level) : [];
}
export function equippedPlayerTitle(id:string|null|undefined,levelReached:number|undefined) {
 return ownedPlayerTitles(levelReached).find(title=>title.id===id)??null;
}
