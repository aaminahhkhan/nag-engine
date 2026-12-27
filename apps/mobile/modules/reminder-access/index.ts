import {requireOptionalNativeModule} from 'expo-modules-core';
import {Platform} from 'react-native';
export type AlarmTiming='exact'|'approximate'|'unknown';
type ReminderAccessNative={timing():Promise<unknown>;openTimingSettings():Promise<boolean>};
const native=Platform.OS==='android'?requireOptionalNativeModule<ReminderAccessNative>('LifeQuestReminderAccess'):null;
export async function readAlarmTiming():Promise<AlarmTiming>{
 if(!native)return 'unknown';
 try{const result=await native.timing();return result==='exact'||result==='approximate'?result:'unknown';}catch{return 'unknown';}
}
export async function openAlarmTimingSettings():Promise<boolean>{
 if(!native)return false;
 try{return await native.openTimingSettings()===true;}catch{return false;}
}
