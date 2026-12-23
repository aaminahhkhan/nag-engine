import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import { achievementPhoto, type AchievementPhoto } from '@foundation/core';

/** Bound camera photos before decoding to keep the app responsive. Store only
 * a fresh JPEG; source names, EXIF/location, and original bytes aren't saved. */
export async function normalizeAchievementPhoto(uri:string):Promise<AchievementPhoto|null>{
  const context=ImageManipulator.manipulate(uri,{maxWidth:1024,maxHeight:1024});
  let image:ImageRef|undefined;
  let output:string|undefined;
  try{
    image=await context.renderAsync();
    const result=await image.saveAsync({format:SaveFormat.JPEG,compress:.72,base64:true});
    output=result.uri;
    return achievementPhoto(result.base64);
  }finally{
    // Release only the generated image and cache path, never the user's original.
    image?.release();
    context.release();
    if(Platform.OS==='web'){
      if(output?.startsWith('blob:'))URL.revokeObjectURL(output);
      if(uri.startsWith('blob:'))URL.revokeObjectURL(uri);
    }else if(output&&output!==uri&&output.startsWith(Paths.cache.uri)){
      try{const file=new File(output);if(file.exists)file.delete();}catch{/* OS may already have cleared its cache. */}
    }
  }
}
