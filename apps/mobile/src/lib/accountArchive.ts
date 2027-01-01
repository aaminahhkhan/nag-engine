import AsyncStorage from './accountStorage';
import {archiveDeviceKeys,archiveCloudTables,archiveGroups,validateCountedArchivePage,validateArchiveMemory,validateArchiveFocus,validateProofArchive,makeAccountArchive,checkArchiveSize,
 type ArchiveRow,type ArchiveSection,type ArchiveGroup,type ArchiveCloudTable} from '@foundation/core';
import {supabase} from './supabase';

export type PreparedArchive=ReturnType<typeof makeAccountArchive>;
type DeviceGroup=Extract<ArchiveGroup,`device-${string}`>;
type CloudGroup=Extract<ArchiveGroup,`cloud-${string}`>;
const PAGE=200;
const MAX_PAGES=200; // reject instead of silently truncating

async function assertOwner(owner:string,stillCurrent:()=>boolean){
 if(!stillCurrent()||!supabase)throw Error('Your account changed. No export was prepared.');
 const {data,error}=await supabase.auth.getSession();
 if(error||data.session?.user.id!==owner||!stillCurrent())throw Error('Your account changed. No export was prepared.');
}
export async function verifyArchiveOwner(owner:string,stillCurrent:()=>boolean){
 await assertOwner(owner,stillCurrent);
}
async function readTable(spec:ArchiveCloudTable,owner:string,stillCurrent:()=>boolean){
 const collected:ArchiveRow[]=[];
 let cursor:string|null=null;
 let estimated=0;
 let expectedRemaining:number|null=null;
 for(let page=0;page<MAX_PAGES;page++){
  await assertOwner(owner,stillCurrent);
  let query=supabase!.from(spec.table).select('*',{count:'exact'}).eq('user_id',owner).order(spec.key,{ascending:true}).limit(PAGE);
  if(cursor!==null)query=query.gt(spec.key,cursor);
  const {data,error,count}=await query;
  if(error)throw Error('Cloud records could not be read. No partial file was prepared. Try again or select only device records.');
  await assertOwner(owner,stillCurrent);
  const checked=validateCountedArchivePage(data,owner,spec.key,cursor,count,expectedRemaining,PAGE,MAX_PAGES*PAGE);
  const rows=checked.rows;
  expectedRemaining=checked.remaining;
  estimated+=JSON.stringify(rows).length;
  if(estimated*3>24*1024*1024)throw Error('The cloud category is too large for one file. Select fewer categories.');
  collected.push(...rows);
  if(expectedRemaining===0)return collected;
  cursor=rows[rows.length-1][spec.key] as string;
 }
 throw Error('The cloud history is too large for one file. No records were silently omitted.');
}
export async function prepareAccountArchive(owner:string,selection:readonly ArchiveGroup[],stillCurrent:()=>boolean):Promise<PreparedArchive>{
 await assertOwner(owner,stillCurrent);
 const chosen=archiveGroups.filter(group=>selection.includes(group.id));
 if(!chosen.length||chosen.length!==new Set(selection).size)throw Error('Choose valid export categories.');
 const keys=chosen.some(g=>g.source==='device')?await AsyncStorage.getAllKeys():[];
 const sections:ArchiveSection[]=[];
 let estimated=0;
 for(const group of chosen){
  await assertOwner(owner,stillCurrent);
  if(group.source==='device'){
   const allowed=archiveDeviceKeys(owner,group.id as DeviceGroup,keys);
   const entries:NonNullable<ArchiveSection['device']>=[];
   // Preserve even unreadable or legacy account-owned values exactly. Read
   // only allowlisted keys and bound allocation before collecting another.
   for(const key of allowed){
    const raw=await AsyncStorage.getItem(key);
    if(!stillCurrent())throw Error('Your account changed. No export was prepared.');
    if(raw===null)throw Error('A device record changed during export. Prepare a fresh copy.');
    estimated+=raw.length+key.length;
    if(estimated*3>24*1024*1024)throw Error('Selected device records are too large. Choose fewer categories.');
    entries.push({key,encoding:'raw-utf8',value:raw});
   }
   sections.push({id:group.id,device:entries});
  }else{
   const tables:Record<string,ArchiveRow[]>={};
   if(group.id==='cloud-focus'){
    const {data,error}=await supabase!.rpc('reviewed_focus_reward_archive',{expected_owner:owner});
    if(error)throw Error('Cloud focus history could not be read. No partial file was prepared. Try again or leave focus history unselected.');
    await assertOwner(owner,stillCurrent);
    tables.focus_reward_sessions=validateArchiveFocus(data,owner);
    estimated+=JSON.stringify(tables.focus_reward_sessions).length;
    if(estimated*3>24*1024*1024)throw Error('The selected export is too large. Choose fewer categories.');
   }
   if(group.id==='cloud-memory'){
    const {data,error}=await supabase!.rpc('lifequest_memory_archive_read',{expected_owner:owner});
    if(error)throw Error('Cloud memory could not be read. No partial file was prepared. Try again or leave cloud memory unselected.');
    await assertOwner(owner,stillCurrent);
    tables.memory_notes=validateArchiveMemory(data,owner);
    estimated+=JSON.stringify(tables.memory_notes).length;
    if(estimated*3>24*1024*1024)throw Error('The selected export is too large. Choose fewer categories.');
   }
   if(group.id==='cloud-proofs'){
    const {data,error}=await supabase!.rpc('lifequest_achievement_backup_archive',{expected_owner:owner});
    if(error)throw Error('Private cloud photos could not be read. No partial file was prepared.');
    await assertOwner(owner,stillCurrent);
    tables.achievement_backups=validateProofArchive(data,owner);
    estimated+=JSON.stringify(tables.achievement_backups).length;
    if(estimated*3>24*1024*1024)throw Error('The selected export is too large. Choose fewer categories.');
   }
   for(const spec of archiveCloudTables[group.id as CloudGroup]){
    tables[spec.table]=await readTable(spec,owner,stillCurrent);
    estimated+=JSON.stringify(tables[spec.table]).length;
    if(estimated*3>24*1024*1024)throw Error('The selected export is too large. Choose fewer categories.');
   }
   sections.push({id:group.id,cloud:tables});
  }
 }
 await assertOwner(owner,stillCurrent);
 const ready=makeAccountArchive(sections,new Date());
 checkArchiveSize(ready.serialized);
 return ready;
}
