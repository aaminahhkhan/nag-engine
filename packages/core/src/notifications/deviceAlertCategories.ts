/** Per-device selections. Existing v1 selections migrate without enabling
 * prayer alerts. The account-wide X switch and quiet hours still gate them.
 * Medication remains independent. */
export const deviceAlertCategories=['task','study','care','prayer'] as const;
export type DeviceAlertCategory=typeof deviceAlertCategories[number];
export type DeviceAlertPreferences=Readonly<Record<DeviceAlertCategory,boolean>>;
export const defaultDeviceAlertPreferences:DeviceAlertPreferences=Object.freeze({task:true,study:true,care:true,prayer:false});
export const pausedDeviceAlertPreferences:DeviceAlertPreferences=Object.freeze({task:false,study:false,care:false,prayer:false});
export function decodeDeviceAlertPreferences(raw:string|null):DeviceAlertPreferences{
 if(raw===null)return defaultDeviceAlertPreferences;
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid device alert preferences');
 const row=value as Record<string,unknown>,keys=Object.keys(row).sort().join(',');
 if(row.version===1&&keys==='care,study,task,version'&&['task','study','care'].every(k=>typeof row[k]==='boolean'))
  return {task:row.task as boolean,study:row.study as boolean,care:row.care as boolean,prayer:false};
 if(keys!=='care,prayer,study,task,version'||row.version!==2||deviceAlertCategories.some(k=>typeof row[k]!=='boolean'))throw Error('Invalid device alert preferences');
 return {task:row.task as boolean,study:row.study as boolean,care:row.care as boolean,prayer:row.prayer as boolean};
}
export function encodeDeviceAlertPreferences(value:DeviceAlertPreferences):string{
 if(deviceAlertCategories.some(k=>typeof value[k]!=='boolean'))throw Error('Invalid device alert preferences');
 return JSON.stringify({version:2,task:value.task,study:value.study,care:value.care,prayer:value.prayer});
}
export function deviceAlertEnabled(preferences:DeviceAlertPreferences|null,category:DeviceAlertCategory,accountEnabled:boolean):boolean{
 return accountEnabled&&preferences?.[category]===true;
}
/** A single category pause is not a change to the stored X switch. */
export function accountStateForTaskPhoneAlerts<T extends {nags_enabled?:boolean}>(state:T,selection:boolean|null):T{
 return selection===true?state:{...state,nags_enabled:false};
}
