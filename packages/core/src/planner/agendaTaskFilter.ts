import type {HomeTaskItem} from '../home/taskOrdering';
export type AgendaTaskView='all'|'pending'|'done'|'skipped';
const key=(value:string)=>value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
/** A view-only filter. Retain original ordering and canonical instances;
 * planning, progress and rewards must always use the unfiltered input. */
export function filterAgendaTasks<T extends HomeTaskItem>(ordered:readonly T[],view:AgendaTaskView,query:string):T[]{
 const words=key(query).split(' ').filter(Boolean);
 return ordered.filter(task=>(view==='all'||task.status===view)&&words.every(word=>key(task.title).includes(word)));
}
