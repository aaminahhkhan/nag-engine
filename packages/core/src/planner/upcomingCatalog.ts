import type {EditableTask,HomeTaskItem} from '../home/taskOrdering';
import {validProjectDate} from './projects';
import {ISO_WEEKDAYS,normalizeRoutineDays} from './routineDays';

/** Read-only navigation over the already verified Agenda arrays. A routine
 * weekday is a repeat-pattern definition, not a projected occurrence. */
export type UpcomingCatalogSelection={query:string;day:string|null;limit:number};
export const UPCOMING_CATALOG_PAGE=12;
export const emptyUpcomingCatalog=():UpcomingCatalogSelection=>({query:'',day:null,limit:UPCOMING_CATALOG_PAGE});
export type UpcomingCatalogDay={id:string;count:number};
const normalized=(value:string)=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();
function matches(title:string,query:string){const terms=normalized(query).split(' ').filter(Boolean);const value=normalized(title);return terms.every(term=>value.includes(term));}
function page<T>(rows:T[],selection:UpcomingCatalogSelection){
 const limit=Number.isSafeInteger(selection.limit)&&selection.limit>=UPCOMING_CATALOG_PAGE?selection.limit:UPCOMING_CATALOG_PAGE;
 return {rows:rows.slice(0,limit),matched:rows.length,hasMore:rows.length>limit};
}
export function upcomingScheduledCatalog(tasks:readonly HomeTaskItem[],selection:UpcomingCatalogSelection){
 const sorted=[...tasks].sort((a,b)=>a.occurrence_date.localeCompare(b.occurrence_date)
     ||(a.scheduled_at??'Z').localeCompare(b.scheduled_at??'Z')||a.id.localeCompare(b.id));
 const counts=new Map<string,number>();
 for(const row of sorted)if(validProjectDate(row.occurrence_date))counts.set(row.occurrence_date,(counts.get(row.occurrence_date)??0)+1);
 const rows=sorted.filter(row=>(selection.day===null||row.occurrence_date===selection.day)&&matches(row.title,selection.query));
 return {total:sorted.length,days:[...counts].map(([id,count])=>({id,count})),...page(rows,selection)};
}
export function upcomingRoutineCatalog(routines:readonly EditableTask[],selection:UpcomingCatalogSelection){
 const days=ISO_WEEKDAYS.map(day=>({id:String(day),count:routines.filter(row=>normalizeRoutineDays(row.routineDays)?.includes(day)).length}));
 const selectedDay=selection.day===null?null:Number(selection.day);
 const rows=routines.filter(row=>(selectedDay===null||normalizeRoutineDays(row.routineDays)?.includes(selectedDay))&&matches(row.title,selection.query));
 // Keep all actual definitions available in All, even if repeat days are
 // unresolved; never add them to the counts for a guessed weekday.
 return {total:routines.length,days,...page(rows,selection)};
}
