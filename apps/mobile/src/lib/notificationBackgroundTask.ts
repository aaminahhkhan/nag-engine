import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import {plannerReminderResponse} from '@foundation/core';
import { MEDICATION_NOTIFICATION_OPEN_KEY, medicationNotificationResponseData, PROTECTED_NOTIFICATION_OPEN_KEY, protectedNotificationResponseData, PLANNER_NOTIFICATION_OPEN_KEY } from './notifications';

const TASK_NAME='lifequest-notification-actions';
const DEBUG_KEY='@lifequest/qa-notification-task/v1';
const isQa=process.env.EXPO_PUBLIC_LIFEQUEST_AGENDA_QA==='1';

async function writeDebug(value:string){
  if(isQa)await AsyncStorage.setItem(DEBUG_KEY,value);
}

function payloadShape(data:unknown){
  if(!data||typeof data!=='object')return typeof data;
  const value=data as Record<string,unknown>;
  const notification=value.notification&&typeof value.notification==='object'
    ?value.notification as Record<string,unknown>:null;
  const request=notification?.request&&typeof notification.request==='object'
    ?notification.request as Record<string,unknown>:null;
  const content=request?.content&&typeof request.content==='object'
    ?request.content as Record<string,unknown>:null;
  return [
    `root=${Object.keys(value).sort().join(',')||'empty'}`,
    `notification=${notification?Object.keys(notification).sort().join(','):'none'}`,
    `request=${request?Object.keys(request).sort().join(','):'none'}`,
    `content=${content?Object.keys(content).sort().join(','):'none'}`,
  ].join(';');
}

if(Platform.OS==='android'&&!TaskManager.isTaskDefined(TASK_NAME)){
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK_NAME,async({data,error})=>{
    if(error){await writeDebug('task-error');return;}
    const planner=plannerReminderResponse(data);
    if(planner){await AsyncStorage.setItem(PLANNER_NOTIFICATION_OPEN_KEY,JSON.stringify({...planner,openedAt:Date.now()}));await writeDebug('planner-task-parsed');return;}
    const parsed=medicationNotificationResponseData(data);
    if(!parsed){const protectedResponse=protectedNotificationResponseData(data);if(protectedResponse){await AsyncStorage.setItem(PROTECTED_NOTIFICATION_OPEN_KEY,JSON.stringify({...protectedResponse,openedAt:Date.now()}));await writeDebug('protected-task-parsed');return;}await writeDebug(`task-invalid:${payloadShape(data)}`);return;}
    await AsyncStorage.setItem(MEDICATION_NOTIFICATION_OPEN_KEY,JSON.stringify({
      target:parsed.target,key:parsed.key,openedAt:Date.now(),
    }));
    await writeDebug('task-parsed');
  });
}

export const notificationBackgroundTaskReady=Platform.OS!=='android'?Promise.resolve(true):
  Notifications.registerTaskAsync(TASK_NAME).then(async()=>{
    await writeDebug('registered');return true;
  }).catch(async error=>{
    await writeDebug(`registration-failed:${error instanceof Error?error.name:'unknown'}`);
    return false;
  });

export async function readNotificationBackgroundTaskDebug(){
  return isQa?AsyncStorage.getItem(DEBUG_KEY):null;
}
