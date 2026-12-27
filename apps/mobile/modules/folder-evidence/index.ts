import {requireOptionalNativeModule} from 'expo-modules-core';
import {Platform} from 'react-native';

type FolderNative={
  choose(token:string):Promise<unknown>;
  chooseText?(token:string):Promise<unknown>;
  cancel(token:string):void;
};
export const folderEvidenceNative=Platform.OS==='android'
  ?requireOptionalNativeModule<FolderNative>('LifeQuestFolderEvidence'):null;
