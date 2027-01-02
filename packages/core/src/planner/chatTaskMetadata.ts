/** Explicit task attributes, never inferred from a title or deadline.
 * Pipe clauses distinguish a user-authored priority/effort from the task name.
 * Any duplicate, unknown or malformed clause rejects the entire request. */
export type ChatTaskMetadata={effort?:number;important?:boolean};
export function parseChatTaskMetadata(text:string):{body:string;metadata:ChatTaskMetadata}|null{
 // An explicit comma-delimited suffix is also accepted in normal speech.
 // Do not split a date such as January 4, 2027 or a compound task title.
 const separator=/,\s*(?=(?:effort\s*:|priority\s*:|(?:it's )?(?:important|urgent|normal|not important)(?:\s*,|[.!?]?\s*$)))/i.exec(text);
 const parts=text.includes('|')?text.split('|'):separator
  ?[text.slice(0,separator.index),...text.slice(separator.index+1).split(',')]:[text];
 const [first,...clauses]=parts;
 const body=first.trim(),metadata:ChatTaskMetadata={};
 if(!body)return null;
 for(const raw of clauses){
  const clause=raw.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^it's /,'');
  const effort=/^effort\s*:\s*([1-5])(?:\s*\/\s*5)?$/.exec(clause);
  if(effort&&metadata.effort===undefined){metadata.effort=Number(effort[1]);continue;}
  const priority=/^(?:priority\s*:\s*)?(important|urgent|normal|not important)$/.exec(clause);
  if(priority&&metadata.important===undefined){metadata.important=priority[1]==='important'||priority[1]==='urgent';continue;}
  return null;
 }
 return {body,metadata};
}
