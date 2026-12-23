import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { MEDICATION_NOTIFICATION_OPEN_KEY, medicationNotificationResponseData } from './notifications';

const TASK_NAME='lifequest-notification-actions';

if(Platform.OS==='android'){
  if(!TaskManager.isTaskDefined(TASK_NAME)){
    TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK_NAME,async({data,error})=>{
      if(error)return;
      const parsed=medicationNotificationResponseData(data);
      if(!parsed)return;
      // This handoff contains IDs/date/time only—never medication names, doses,
      // instructions, account tokens, or other live user data.
      await AsyncStorage.setItem(MEDICATION_NOTIFICATION_OPEN_KEY,JSON.stringify({
        target:parsed.target,key:parsed.key,openedAt:Date.now(),
      }));
    });
  }
  void Notifications.registerTaskAsync(TASK_NAME).catch(()=>{});
}
