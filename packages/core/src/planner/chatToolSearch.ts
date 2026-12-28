/** Discover only the actions the current UI actually offers. The query is
 * ephemeral text about action labels, never a search of the owner's data. */
export type ChatSearchableTool={label:string;hint?:string;keywords?:readonly string[];disabled?:boolean};
export type ChatSearchableGroup<T extends ChatSearchableTool>={id:string;label:string;tools:readonly T[]};
export type ChatToolSearchResult<T extends ChatSearchableTool>={groupId:string;groupLabel:string;tool:T};
const normalize=(text:string)=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 .replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
const hasWord=(text:string,word:string)=>text.split(' ').some(token=>token.startsWith(word));
const matches=(text:string,words:readonly string[])=>words.every(word=>hasWord(text,word));
/** Stable ordering: exact title, title phrase/prefix, title tokens, explicit
 * synonyms, then combined title/category/help text. No synthetic action,
 * no hidden/unavailable route, no auto-selection or execution. */
export function searchChatTools<T extends ChatSearchableTool>(groups:readonly ChatSearchableGroup<T>[],query:string):ChatToolSearchResult<T>[] {
 const value=normalize(query.slice(0,80));if(!value)return [];
 const words=value.split(' '),rows:Array<ChatToolSearchResult<T>&{rank:number;order:number}>=[];
 let order=0;
 for(const group of groups)for(const tool of group.tools){
   const title=normalize(tool.label),aliases=normalize((tool.keywords??[]).join(' '));
   const context=[title,aliases,normalize(group.label),normalize(tool.hint??'')].join(' ');
   const position=order++;
   if(!matches(context,words))continue;
   const rank=title===value?0:title.startsWith(value)?1:title.includes(value)?2:matches(title,words)?3:
     matches(aliases,words)?4:matches([title,aliases].join(' '),words)?5:6;
   rows.push({groupId:group.id,groupLabel:group.label,tool,rank,order:position});
 }
 return rows.sort((a,b)=>a.rank-b.rank||a.order-b.order).map(({groupId,groupLabel,tool})=>({groupId,groupLabel,tool}));
}
