import {searchChatTools,type ChatSearchableGroup,type ChatSearchableTool} from './chatToolSearch';

export type HelpSearchAction=ChatSearchableTool&{route:string};

/** The app guide searches its actual static destinations, not account data.
 * Strip only a leading wayfinding phrase, preserving requested subject words. */
export function searchHelpDestinations<T extends HelpSearchAction>(groups:readonly ChatSearchableGroup<T>[],query:string){
 const subject=query.slice(0,80).trim().replace(/^(?:where (?:do|can|should) i |how (?:do|can|should) i |i (?:want|need) to )(?:(?:find|open|see|view|check|go to) )?/i,'');
 const seen=new Set<string>();
 return searchChatTools(groups,subject).filter(({tool})=>{
  if(seen.has(tool.route))return false;
  seen.add(tool.route);return true;
 });
}
