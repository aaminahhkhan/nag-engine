import {normalizeFileClue} from './fileEvidence';
import {validProjectProgressNote} from './projectProgress';

export const MAX_SELECTED_TEXT_BYTES=16_384;
export type TextEvidenceLine={number:number;text:string};
export type TextEvidencePreview={name:string;lines:TextEvidenceLine[];skipped:number};
export type TextEvidenceResult={preview:TextEvidencePreview}|{error:string};
export type DecodedSelectedText={name:string;text:string}|{error:string};

export function checkSelectedTextFile(name:string,type:string,size:number):string|undefined{
 const clue=normalizeFileClue(name,null);
 if(!clue||clue.name!==name||!/\.(txt|md)$/i.test(name)||
    !['','text/plain','text/markdown','text/x-markdown'].includes(type.toLowerCase()))
  return 'Choose one plain-text .txt or .md file.';
 if(!Number.isSafeInteger(size)||size<1||size>MAX_SELECTED_TEXT_BYTES)
  return 'Choose a nonempty text file of at most 16 KB.';
}

/** Bounded UTF-8 decoding shared by selected text evidence and authored
 * recall imports. No path or other file is accessed. */
export function decodeSelectedTextFile(name:string,type:string,expectedSize:number,bytes:Uint8Array):DecodedSelectedText{
 const validation=checkSelectedTextFile(name,type,expectedSize);
 if(validation)return {error:validation};
 if(bytes.byteLength!==expectedSize)return {error:'The selected file changed or could not be read completely.'};
 let text:string;
 try{
  // The native Hermes runtime may not supply TextDecoder. decodeURIComponent
  // is strict UTF-8 on both runtimes (rejects overlongs, stray/truncated
  // continuation bytes and UTF-16 surrogate scalars). Bounded to 3*16KB.
  text=decodeURIComponent(Array.from(bytes,b=>'%'+b.toString(16).padStart(2,'0')).join(''));
  if(text.startsWith('\uFEFF'))text=text.slice(1);
 }
 catch{return {error:'This file is not valid UTF-8 plain text.'};}
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(text))
  return {error:'This file contains unsupported control characters.'};
 return {name,text};
}

/** Literal line view for evidence; long lines are omitted rather than cut. */
function previewDecodedText(decoded:DecodedSelectedText):TextEvidenceResult{
 if('error'in decoded)return decoded;
 const {name,text}=decoded;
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

export function previewSelectedText(name:string,type:string,expectedSize:number,bytes:Uint8Array):TextEvidenceResult{
 return previewDecodedText(decodeSelectedTextFile(name,type,expectedSize,bytes));
}

/** Validate the bounded native payload again before creating a view. A native
 * picker status is not proof of successful read, and no URI/path is accepted. */
export function decodeNativeSelectedText(value:unknown):DecodedSelectedText{
 if(!value||typeof value!=='object')return {error:'Could not read the selected file. Nothing was saved.'};
 const result=value as Record<string,unknown>;
 const messages:Record<string,string>={cancelled:'File selection cancelled. Nothing was saved.',busy:'Another file picker is open. Try again when it closes.',invalid_type:'Choose one plain-text .txt or .md file.',too_large:'Choose a nonempty text file of at most 16 KB.',changed:'The selected file changed or could not be read completely.'};
 if(result.status!=='ok')return {error:typeof result.status==='string'&&Object.hasOwn(messages,result.status)?messages[result.status]:'Could not read the selected file. Nothing was saved.'};
 if(typeof result.name!=='string'||typeof result.mimeType!=='string'||typeof result.size!=='number'||!Array.isArray(result.bytes))
  return {error:'Could not verify the selected text file.'};
 const validation=checkSelectedTextFile(result.name,result.mimeType,result.size);
 if(validation)return {error:validation};
 if(result.bytes.length!==result.size||result.bytes.some(b=>typeof b!=='number'||!Number.isInteger(b)||b<0||b>255))
  return {error:'The selected file changed or could not be read completely.'};
 return decodeSelectedTextFile(result.name,result.mimeType,result.size,Uint8Array.from(result.bytes));
}
export function previewNativeSelectedText(value:unknown):TextEvidenceResult{
 return previewDecodedText(decodeNativeSelectedText(value));
}

/** Literal, local-only search of the already selected file. No inferred
 * matches, instructions, filesystem access, or disclosure of omitted rows. */
export function searchTextEvidence(preview:TextEvidencePreview,query:string):TextEvidenceLine[]{
 const term=query.trim().normalize('NFC').toLowerCase();
 if(!term)return preview.lines;
 if(term.length>100)return [];
 return preview.lines.filter(line=>line.text.normalize('NFC').toLowerCase().includes(term));
}

/** Compose exactly the chosen lines in their original file order. Never
 * truncate or silently omit a selected row, even across filtered pages. */
export function selectedTextExcerpt(preview:TextEvidencePreview,numbers:readonly number[]):string|null{
 if(!numbers.length||new Set(numbers).size!==numbers.length||numbers.some(n=>!Number.isSafeInteger(n)||n<1))return null;
 const selected=new Set(numbers),rows=preview.lines.filter(row=>selected.has(row.number));
 if(rows.length!==numbers.length||rows.some(row=>!validProjectProgressNote(row.text)))return null;
 const text=rows.map(row=>row.text).join('\n');
 return validProjectProgressNote(text)?text:null;
}
