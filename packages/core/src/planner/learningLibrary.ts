import {learningKindLabels,learningPathSummary,type LearningStep} from './learningPath';

export type LearningLibraryFilter='all'|'ready'|'waiting'|'checked';
export const LEARNING_LIBRARY_PAGE_SIZE=6;
export const LEARNING_PREREQUISITE_PAGE_SIZE=8;
const normal=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();

/** Read-only view of the entire saved path. Filtering never changes the path,
 * prerequisites or completion history; group membership uses the full DAG. */
export function learningLibraryRows(path:readonly LearningStep[],filter:LearningLibraryFilter,query:string,excludedId?:string){
 const summary=learningPathSummary(path);
 const groups=[{status:'ready' as const,steps:summary.ready},{status:'waiting' as const,steps:summary.blocked},{status:'checked' as const,steps:summary.complete}];
 const needle=normal(query);
 return groups.flatMap(({status,steps})=>filter==='all'||filter===status?steps.filter(step=>step.id!==excludedId&&(!needle||[step.title,learningKindLabels[step.kind],step.targetDate??''].some(value=>normal(value).includes(needle)))).map(step=>({status,step})):[]);
}

/** Preserve actual prerequisite IDs across search/page changes. Exclude only
 * the step being edited; the normal reviewed write still validates the DAG. */
export function learningPrerequisiteRows(path:readonly LearningStep[],editedId:string,query:string){
 const needle=normal(query);
 return path.filter(step=>step.id!==editedId&&(!needle||normal(step.title).includes(needle)));
}

export function learningLibraryPage<T>(rows:readonly T[],requestedPage:number,size:number){
 const pages=Math.max(1,Math.ceil(rows.length/size));
 const page=Math.min(Math.max(0,Number.isInteger(requestedPage)?requestedPage:0),pages-1);
 return {page,pages,total:rows.length,first:rows.length?page*size+1:0,last:Math.min((page+1)*size,rows.length),rows:rows.slice(page*size,(page+1)*size)};
}
