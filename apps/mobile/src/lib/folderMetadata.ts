import {FILE_SCAN_LIMIT,type FileClue} from '@foundation/core';

export type FolderPickResult=
  |{status:'ok';files:ArrayLike<FileClue>}
  |{status:'cancelled'|'too_large'|'unavailable'|'busy'};

/** Do not trust an arbitrary platform bridge object. Only copy names and
 * modification timestamps; a partial or malformed listing cannot prove a
 * filename is present or absent. Never retain file IDs/paths/handles. */
export function parseNativeFolderResult(value:unknown):FolderPickResult{
 if(!value||typeof value!=='object')return {status:'unavailable'};
 const result=value as {status?:unknown;files?:unknown};
 if(result.status==='cancelled'||result.status==='too_large'||result.status==='busy')return {status:result.status};
 if(result.status!=='ok'||!Array.isArray(result.files))return {status:'unavailable'};
 if(result.files.length>FILE_SCAN_LIMIT)return {status:'too_large'};
 const files:FileClue[]=[];
 for(const item of result.files){
  if(!item||typeof item!=='object'||typeof item.name!=='string')return {status:'unavailable'};
  if(item.modifiedAt!==null&&(typeof item.modifiedAt!=='number'||!Number.isSafeInteger(item.modifiedAt)||item.modifiedAt<=0||item.modifiedAt>8.64e15))return {status:'unavailable'};
  files.push({name:item.name,modifiedAt:item.modifiedAt});
 }
 return {status:'ok',files};
}
export function folderPickNotice(status:Exclude<FolderPickResult['status'],'ok'>){
 return status==='too_large'?'Choose a folder with at most 1,000 files. No partial check was made.':
  status==='cancelled'?'Folder selection cancelled. Nothing was changed.':
  status==='busy'?'A folder picker is still open. Finish that selection first.':
  'Could not read a complete folder listing. Choose another folder or try again. Nothing was saved.';
}

export function formatFileTimestamp(value:number|null,zone:string){
 if(value===null)return 'File date unavailable';
 try{return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));}
 catch{return 'File date unavailable';}
}
