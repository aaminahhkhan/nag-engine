import {decodeSelectedTextFile,decodeNativeSelectedText,type DecodedSelectedText} from './selectedTextEvidence';
import {parseRevisionBatch,type RevisionBatchRow} from './revisionBatch';

export type RevisionFileDraft={name:string;text:string;rows:RevisionBatchRow[]};
export type RevisionFileResult={draft:RevisionFileDraft}|{error:string};
function review(decoded:DecodedSelectedText):RevisionFileResult{
 if('error'in decoded)return decoded;
 // Unlike note evidence, no line or question is silently omitted; a malformed
 // or over-limit list must be fixed by the owner before any card is reviewed.
 const parsed=parseRevisionBatch(decoded.text);
 if('error'in parsed)return {error:parsed.error+' Nothing from the file was saved.'};
 return {draft:{name:decoded.name,text:decoded.text,rows:parsed.rows}};
}
export function reviewRevisionTextFile(name:string,type:string,size:number,bytes:Uint8Array){
 return review(decodeSelectedTextFile(name,type,size,bytes));
}
export function reviewNativeRevisionTextFile(value:unknown){
 return review(decodeNativeSelectedText(value));
}
