import {FILE_SCAN_LIMIT,normalizeFileClue,type FileClue} from '@foundation/core';
import type {FolderPickResult} from './folderMetadata';

const ownerPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const database='lifequest-private-folder-grants-v1',store='grants';
type ReadPermission={mode:'read'};
export type ReadDirectory={
 kind:'directory';name:string;
 values:()=>AsyncIterable<ReadDirectory|ReadFile>;
 requestPermission:(options:ReadPermission)=>Promise<PermissionState>;
};
type ReadFile={kind:'file';name:string;getFile:()=>Promise<{name:string;lastModified:number}>};
type Picker=()=>Promise<ReadDirectory>;
export type RememberedFolder={owner:string;revision:string;label:string;handle:ReadDirectory};
type Retired={owner:string;retired:true};
type Row=RememberedFolder|Retired;

function picker():Picker|undefined{
 if(typeof window==='undefined'||!window.isSecureContext||typeof indexedDB==='undefined')return;
 const choose=(window as unknown as {showDirectoryPicker?: (options:ReadPermission)=>Promise<ReadDirectory>}).showDirectoryPicker;
 if(typeof choose==='function')return ()=>choose.call(window,{mode:'read'});
}
export const rememberedFolderAvailable=()=>!!picker();
export function chooseRememberedFolder():Promise<ReadDirectory>{
 const choose=picker();if(!choose)throw Error('Folder connections are not supported by this browser.');
 // Called directly from an explicit button, before any await can consume its
 // transient browser user activation. This is a READ-only picker.
 return choose();
}
function validHandle(value:unknown):value is ReadDirectory{
 const h=value as Partial<ReadDirectory>|null;
 return !!h&&h.kind==='directory'&&typeof h.name==='string'&&typeof h.values==='function'&&typeof h.requestPermission==='function';
}
export function createRememberedFolder(owner:string,handle:ReadDirectory):RememberedFolder{
 if(!ownerPattern.test(owner)||!validHandle(handle))throw Error('Invalid folder connection.');
 const label=normalizeFileClue(handle.name,null);
 if(!label||label.name!==handle.name)throw Error('Choose a folder with a simple name.');
 return {owner,revision:crypto.randomUUID(),label:label.name,handle};
}
function open():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('Browser folder storage is unavailable.'));return;}
  const request=indexedDB.open(database,1);
  let closed=false;
  request.onupgradeneeded=()=>request.result.createObjectStore(store,{keyPath:'owner'});
  request.onblocked=()=>{closed=true;reject(Error('Close other LifeQuest tabs and retry.'));};
  request.onerror=()=>reject(request.error??Error('Could not open folder storage.'));
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();if(closed)db.close();else resolve(db);};
 });
}
function validateRow(owner:string,row:unknown):Row|null{
 if(row===undefined)return null;
 const r=row as Partial<RememberedFolder>&{retired?:boolean};
 if(!r||r.owner!==owner)throw Error('Folder connection is unreadable.');
 if(r.retired===true)return {owner,retired:true};
 if(typeof r.revision!=='string'||!ownerPattern.test(r.revision)||typeof r.label!=='string'||normalizeFileClue(r.label,null)?.name!==r.label||!validHandle(r.handle)||r.handle.name!==r.label)throw Error('Folder connection is unreadable.');
 return {owner,revision:r.revision,label:r.label,handle:r.handle};
}
/** Single IndexedDB transaction for each revision-checked edit. A deleted
 * owner's tombstone and connection live in the same store, so even an older
 * tab cannot recreate a deleted owner's grant. Handles never leave the browser. */
async function transact<T>(owner:string,mode:IDBTransactionMode,fn:(row:Row|null,objectStore:IDBObjectStore,raw:unknown)=>T,validate=true):Promise<T>{
 if(!ownerPattern.test(owner))throw Error('Invalid account.');
 const db=await open();
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction(store,mode),os=tx.objectStore(store),req=os.get(owner);
  let result:T,problem:unknown;
  req.onsuccess=()=>{try{result=fn(validate?validateRow(owner,req.result):null,os,req.result);}catch(e){problem=e;tx.abort();}};
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(problem??tx.error??Error('Folder storage changed.'));
  tx.onerror=()=>reject(problem??tx.error??Error('Folder storage failed.'));
 });}finally{db.close();}
}
export function readRememberedFolder(owner:string):Promise<RememberedFolder|null>{
 return transact(owner,'readonly',row=>row&&'retired'in row?null:row);
}
export function replaceRememberedFolder(owner:string,expected:string|null,next:RememberedFolder|null,isCurrent:()=>boolean):Promise<boolean>{
 return transact(owner,'readwrite',(row,os)=>{
  if(!isCurrent()||row&&'retired'in row|| (row?.revision??null)!==expected)return false;
  if(next){
   const checked=validateRow(owner,next);if(!checked||'retired'in checked)throw Error('Invalid folder connection.');
   os.put(checked);
  }else os.delete(owner);
  return true;
 });
}
/** Explicit recovery only removes an actually unreadable row for this exact
 * owner. Never remove a valid replacement, or the deletion tombstone. */
export function forgetDamagedRememberedFolder(owner:string,isCurrent:()=>boolean):Promise<boolean>{
 return transact(owner,'readwrite',(_row,os,raw)=>{
  if(!isCurrent()||raw===undefined)return false;
  try{validateRow(owner,raw);return false;}catch{if(!isCurrent())return false;os.delete(owner);return true;}
 },false);
}
/** Confirmed account deletion, including retry on next launch. A separate
 * retirement tombstone contains no filename, folder label or access handle. */
export function retireRememberedFolder(owner:string):Promise<void>{
 return transact(owner,'readwrite',(_row,os)=>{os.put({owner,retired:true} satisfies Retired);},false);
}
/** Bounded, user-initiated metadata read. No byte-reading API, paths, hidden
 * background polling, partial list on failure, or automatic save. Verify the
 * exact grant before and throughout traversal and again after the final read. */
export async function scanRememberedFolder(handle:ReadDirectory,isCurrent:()=>Promise<boolean>):Promise<FolderPickResult>{
 const files:FileClue[]=[];let entries=0;
 try{
  const walk=async(dir:ReadDirectory,depth:number):Promise<'ok'|'too_large'|'unavailable'>=>{
   if(depth>32)return 'too_large';
   if(!await isCurrent())return 'unavailable';
   for await(const entry of dir.values()){
    if(++entries>2000)return 'too_large';
    if(!await isCurrent())return 'unavailable';
    if(entry.kind==='directory'){
     const status=await walk(entry,depth+1);if(status!=='ok')return status;
    }else if(entry.kind==='file'){
     if(files.length>=FILE_SCAN_LIMIT)return 'too_large';
     const file=await entry.getFile();
     if(!await isCurrent())return 'unavailable';
     const clue=normalizeFileClue(file.name,file.lastModified);
     if(!clue||clue.name!==file.name||file.name!==entry.name||!Number.isSafeInteger(file.lastModified)||file.lastModified<=0||file.lastModified>8.64e15)return 'unavailable';
     files.push(clue);
    }else return 'unavailable';
   }
   return 'ok';
  };
  const status=await walk(handle,0);
  return status==='ok'&&await isCurrent()?{status:'ok',files}:status==='too_large'?{status}:{status:'unavailable'};
 }catch{return {status:'unavailable'};}
}
