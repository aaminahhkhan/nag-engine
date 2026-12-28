import {FILE_SCAN_LIMIT,normalizeFileClue,type FileClue} from './fileEvidence';

export const MAX_FOLDER_TRANSFER_BYTES=16_384;
export const FOLDER_TRANSFER_FILENAME='lifequest-folder-list.txt';
export type FolderTransfer={capturedAt:number;files:FileClue[]};
type Result={snapshot:FolderTransfer}|{error:string};
const invalid='This is not a complete LifeQuest folder list. Nothing was saved.';
const sizeError='The folder list exceeds 16 KB or 1,000 names. Choose a narrower folder.';
const exactKeys=(value:unknown,keys:string[])=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const validStamp=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value<=8.64e15;
function validFiles(files:ArrayLike<FileClue>):FileClue[]|null{
 if(!Number.isSafeInteger(files.length)||files.length<0||files.length>FILE_SCAN_LIMIT)return null;
 const clean:FileClue[]=[];
 for(let i=0;i<files.length;i++){
  const f=files[i];
  if(!exactKeys(f,['name','modifiedAt'])||typeof f.name!=='string'||f.modifiedAt!==null&&!validStamp(f.modifiedAt))return null;
  const clue=normalizeFileClue(f.name,f.modifiedAt);
  if(!clue||clue.name!==f.name||clue.modifiedAt!==f.modifiedAt)return null;
  // Retain duplicate names: a transferred listing must never turn ambiguity into certainty.
  clean.push(clue);
 }
 return clean;
}
function encodedSize(text:string){try{return encodeURIComponent(text).replace(/%[0-9A-F]{2}/g,'x').length;}catch{return Infinity;}}
/** Portable, explicitly transferred metadata only. No owner identifiers, paths,
 * contents, handles, credentials, or automatic connection are present. */
export function createFolderTransfer(files:ArrayLike<FileClue>,capturedAt:number):{text:string;snapshot:FolderTransfer}|{error:string}{
 if(files.length>FILE_SCAN_LIMIT)return {error:sizeError};
 const clean=validFiles(files);
 if(!clean||!validStamp(capturedAt))return {error:invalid};
 const snapshot={capturedAt,files:clean};
 const text=JSON.stringify({format:'lifequest-folder-list-v1',...snapshot});
 if(encodedSize(text)>MAX_FOLDER_TRANSFER_BYTES)return {error:sizeError};
 return {text,snapshot};
}
/** Treat a transferred list as user-supplied, historical information, not a
 * verified local filesystem scan. Strict schema, complete bounded bytes. */
export function parseFolderTransfer(bytes:Uint8Array,now:number):Result{
 if(bytes.length<1||bytes.length>MAX_FOLDER_TRANSFER_BYTES)return {error:sizeError};
 try{
  const text=decodeURIComponent(Array.from(bytes,b=>'%'+b.toString(16).padStart(2,'0')).join(''));
  const data=JSON.parse(text);
  if(!exactKeys(data,['format','capturedAt','files'])||data.format!=='lifequest-folder-list-v1'||
    !validStamp(data.capturedAt)||!validStamp(now)||data.capturedAt>now||!Array.isArray(data.files))return {error:invalid};
  if(data.files.length>FILE_SCAN_LIMIT)return {error:sizeError};
  const files=validFiles(data.files);
  if(!files)return {error:invalid};
  return {snapshot:{capturedAt:data.capturedAt,files}};
 }catch{return {error:invalid};}
}
export function parseNativeFolderTransfer(value:unknown,now:number):Result{
 if(!value||typeof value!=='object')return {error:invalid};
 const payload=value as Record<string,unknown>;
 if(payload.status==='cancelled')return {error:'Transfer file selection cancelled. Nothing was saved.'};
 if(payload.status==='too_large')return {error:sizeError};
 if(payload.status==='busy')return {error:'The document chooser is already open. Return to it or cancel, then try again.'};
 if(payload.status==='unavailable')return {error:'Could not open or read the document chooser. Nothing was saved. Try again.'};
 if(payload.status==='changed')return {error:'The selected file changed while being read. Nothing was saved. Choose it again.'};
 if(payload.status==='invalid_type')return {error:'Choose a LifeQuest .txt folder list. Nothing was saved.'};
 if(payload.status!=='ok'||typeof payload.name!=='string'||!payload.name.toLowerCase().endsWith('.txt')||
  !Array.isArray(payload.bytes)||typeof payload.size!=='number'||!Number.isSafeInteger(payload.size)||
  payload.size<1||payload.size>MAX_FOLDER_TRANSFER_BYTES||payload.bytes.length!==payload.size||
  payload.bytes.some(b=>typeof b!=='number'||!Number.isInteger(b)||b<0||b>255))return {error:invalid};
 return parseFolderTransfer(Uint8Array.from(payload.bytes),now);
}
