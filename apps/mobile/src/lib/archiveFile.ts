import {Platform} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

export const canSaveArchive=Platform.OS==='web'||Platform.OS==='android';
/** No automatic sharing, no network upload. The person chooses the Android folder. */
export async function saveArchiveFile(serialized:string,stillCurrent:()=>Promise<void>):Promise<'saved'|'download-started'|'cancelled'>{
 const filename='lifequest-data-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
 return saveReviewedLocalFile(serialized,filename,'application/json',stillCurrent);
}

/** Only call with a generated non-personal filename and explicitly reviewed bytes. */
export async function saveReviewedLocalFile(serialized:string,filename:string,mime:'application/json'|'text/plain',stillCurrent:()=>Promise<void>):Promise<'saved'|'download-started'|'cancelled'>{
 if(!/^lifequest-[a-z0-9T.Z-]+\.(json|txt)$/.test(filename))throw Error('Invalid export filename.');
 await stillCurrent();
 if(Platform.OS==='web'){
  const url=URL.createObjectURL(new Blob([serialized],{type:mime}));
  try{const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();}
  finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return 'download-started';
 }
 if(Platform.OS==='android'){
  const saf=FileSystem.StorageAccessFramework;
  const permission=await saf.requestDirectoryPermissionsAsync();
  if(!permission.granted)return 'cancelled';
  await stillCurrent();
  let uri:string|undefined;
  try{
   uri=await saf.createFileAsync(permission.directoryUri,filename,mime);
   await stillCurrent();
   await saf.writeAsStringAsync(uri,serialized,{encoding:FileSystem.EncodingType.UTF8});
  }catch(error){
   if(uri)await saf.deleteAsync(uri,{idempotent:true}).catch(()=>{});
   throw Error('Could not save the export in that folder. Check storage access and try again.');
  }
  return 'saved';
 }
 throw Error('Saving an archive is supported on Android and the web in this build.');
}
