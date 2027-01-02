import {decodeSelectedTextFile,decodeNativeSelectedText,type DecodedSelectedText} from './selectedTextEvidence';
import {parseDatedChatTaskList,validateChatTaskBatch,type ChatTaskBatchRow} from './chatTaskBatch';
import {validProjectDate} from './projects';

export type TaskFileDraft={name:string;day:string;rows:ChatTaskBatchRow[]};
export type TaskFileResult={draft:TaskFileDraft}|{error:string};
const invalid='Use Add tasks: followed by one to eight authored untimed tasks, separated by newlines or semicolons. No tasks were added.';
function review(decoded:DecodedSelectedText,today:string):TaskFileResult{
 if('error'in decoded)return decoded;
 // A list deliberately authored for this workflow, not arbitrary evidence,
 // a Markdown document, or previously checked items. Nothing is inferred.
 const text=decoded.text.replace(/\r\n/g,'\n').trim();
 const body=text.replace(/^Add tasks\s*:/i,'');
 if(!validProjectDate(today)||!/^Add tasks\s*:/i.test(text)||/[\r]/.test(text)||body.split(/[;\n]/).some(line=>/^\s*(?:[-•]\s+|\d+[.)]\s+)?(?:\[[ xX]\]|#|\x60{3}|~{3})/.test(line)))
  return {error:invalid};
 const parsed=parseDatedChatTaskList(text,today,1);
 if(!parsed||!validateChatTaskBatch({id:'00000000-0000-4000-8000-000000000000',rows:parsed.rows}))return {error:invalid};
 const latest=new Date(Date.parse(today+'T00:00:00Z')+365*86400000).toISOString().slice(0,10);
 if(parsed.rows.some(row=>row.day<today||row.day>latest))return {error:'Each Agenda date must be today through the next year. No tasks were added.'};
 const seen=new Set<string>();
 for(const row of parsed.rows){
  const key=row.day+'|'+row.title.normalize('NFC').toLowerCase().replace(/\s+/g,' ');
  if(seen.has(key))return {error:'The file contains the same task twice for the same date. Remove the duplicate and choose it again.'};
  seen.add(key);
 }
 // Only parsed task descriptors and the ephemeral filename are returned.
 // The whole file is never placed into chat history or the task store.
 return {draft:{name:decoded.name,day:today,rows:parsed.rows}};
}
export function reviewTaskTextFile(name:string,type:string,size:number,bytes:Uint8Array,today:string):TaskFileResult{
 return review(decodeSelectedTextFile(name,type,size,bytes),today);
}
export function reviewNativeTaskTextFile(value:unknown,today:string):TaskFileResult{
 return review(decodeNativeSelectedText(value),today);
}
