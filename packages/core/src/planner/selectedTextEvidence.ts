import {normalizeFileClue} from './fileEvidence';
import {validProjectProgressNote} from './projectProgress';

export const MAX_SELECTED_TEXT_BYTES=16_384;
export type TextEvidenceLine={number:number;text:string};
export type TextEvidencePreview={name:string;lines:TextEvidenceLine[];skipped:number};
export type TextEvidenceResult={preview:TextEvidencePreview}|{error:string};

export function checkSelectedTextFile(name:string,type:string,size:number):string|undefined{
 const clue=normalizeFileClue(name,null);
 if(!clue||clue.name!==name||!/\.(txt|md)$/i.test(name)||
    !['','text/plain','text/markdown','text/x-markdown'].includes(type.toLowerCase()))
  return 'Choose one plain-text .txt or .md file.';
 if(!Number.isSafeInteger(size)||size<1||size>MAX_SELECTED_TEXT_BYTES)
  return 'Choose a nonempty text file of at most 16 KB.';
}

/** A bounded UTF-8 view of exactly one explicitly selected file.
 * The source is never parsed as markup or an instruction. Long rows are
 * omitted, not cut into potentially misleading partial notes. */
export function previewSelectedText(name:string,type:string,expectedSize:number,bytes:Uint8Array):TextEvidenceResult{
 const validation=checkSelectedTextFile(name,type,expectedSize);
 if(validation)return {error:validation};
 if(bytes.byteLength!==expectedSize)return {error:'The selected file changed or could not be read completely.'};
 let text:string;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
 catch{return {error:'This file is not valid UTF-8 plain text.'};}
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(text))
  return {error:'This file contains unsupported control characters.'};
 const lines:TextEvidenceLine[]=[];let skipped=0;
 for(const [index,line] of text.split(/\r\n|\n|\r/u).entries()){
  if(!line.trim())continue;
  const note=line.trim();
  if(!validProjectProgressNote(note)||line.length>400){skipped++;continue;}
  lines.push({number:index+1,text:note});
 }
 if(!lines.length)return {error:'No nonempty lines of up to 400 characters were found.'};
 return {preview:{name,lines,skipped}};
}
