/** Read-only view of the three independent account-local review queues.
 * Counts describe saved drafts/intentions, never confirmed task effects.
 * An unreadable or stale queue is not treated as empty. No storage or RPCs. */
export type OfflineWorkKind='drafts'|'checks'|'edits';
export type OfflineWorkGroup={kind:OfflineWorkKind;count:number;unreadable:boolean;uncertain:boolean;summary:string};
type QueueSummary={count:number;unreadable:boolean;uncertain?:boolean};
export function offlineWorkGroups(queues:Record<OfflineWorkKind,QueueSummary>):OfflineWorkGroup[]{
 const labels={drafts:'draft',checks:'check intention',edits:'edit note'} as const;
 return (['drafts','checks','edits'] as const).flatMap(kind=>{
  const q=queues[kind],count=q.count;
  if(!q.unreadable&&(!Number.isSafeInteger(count)||count<=0))return [];
  const known=Number.isSafeInteger(count)&&count>0?count:0;
  const summary=q.unreadable?(known?known+' '+labels[kind]+(known===1?'':'s')+' · review needed':({drafts:'Drafts',checks:'Checks',edits:'Edits'}[kind])+' need review'):known+' '+labels[kind]+(known===1?'':'s');
  return [{kind,count:known,unreadable:q.unreadable,uncertain:!!q.uncertain,summary}];
 });
}
export function offlineWorkEntryLabel(groups:readonly OfflineWorkGroup[]):string{
 if(groups.length!==1)return 'Review saved offline work';
 return {drafts:'Review drafts',checks:'Review offline checks',edits:'Review offline edits'}[groups[0].kind];
}
