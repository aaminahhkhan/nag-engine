import {parseProofBackupList,parseProofBackupRead,parseProofBackupReceipt,type AchievementProofCard,type ProofBackupMeta} from '@foundation/core';
import {supabase} from './supabase';

async function verify(owner:string,current:()=>boolean){
 if(!supabase||!current())throw Error('Your account changed. The operation cannot continue here.');
 const {data,error}=await supabase.auth.getSession();
 if(error||data.session?.user.id!==owner||!current())throw Error('Your signed-in account changed. This operation cannot be confirmed here.');
}
export async function listAchievementBackups(owner:string,current:()=>boolean){
 await verify(owner,current);
 const {data,error}=await supabase!.rpc('lifequest_achievement_backups',{expected_owner:owner});
 await verify(owner,current);
 const parsed=!error&&parseProofBackupList(data,owner);
 if(!parsed)throw Error('Couldn’t read your private backup list. Try again; your local memories stay here.');
 return parsed;
}
export async function saveAchievementBackup(owner:string,revision:number,card:AchievementProofCard,current:()=>boolean,verifyLocal:()=>Promise<boolean>){
 await verify(owner,current);
 // Auth lookup is asynchronous: verify the source again after it, immediately
 // before issuing the photo-bearing request, while its local record is locked.
 if(!await verifyLocal()||!current())throw Error('The local memory changed. Review it again before copying.');
 const {data,error}=await supabase!.rpc('lifequest_save_achievement_backup',{expected_owner:owner,expected_revision:revision,selected_card:card});
 await verify(owner,current);
 const result=!error&&parseProofBackupReceipt(data,owner,card.id,'save');
 if(!result)throw Error('Couldn’t confirm this backup. Open the backup list or retry the same reviewed copy.');
 return result;
}
export async function readAchievementBackup(owner:string,meta:ProofBackupMeta,current:()=>boolean){
 await verify(owner,current);
 const {data,error}=await supabase!.rpc('lifequest_read_achievement_backup',{expected_owner:owner,selected_id:meta.id,selected_token:meta.token});
 await verify(owner,current);
 const card=!error&&parseProofBackupRead(data,owner,meta);
 if(!card)throw Error('This cloud copy changed or could not be read. Refresh your backup list.');
 return card;
}
export async function removeAchievementBackup(owner:string,revision:number,meta:ProofBackupMeta,current:()=>boolean){
 await verify(owner,current);
 const {data,error}=await supabase!.rpc('lifequest_remove_achievement_backup',{expected_owner:owner,expected_revision:revision,selected_id:meta.id,selected_token:meta.token});
 await verify(owner,current);
 const result=!error&&parseProofBackupReceipt(data,owner,meta.id,'remove');
 if(!result)throw Error('Couldn’t confirm removal. Refresh the backup list before trying again.');
 return result;
}
