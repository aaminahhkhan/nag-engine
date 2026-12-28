/** Device-specific phone alert selections. The existing account-wide X switch,
 * quiet hours and each saved reminder still gate delivery. Medication is never
 * a category here and remains on its independent existing schedule. */
export const deviceAlertCategories=['task','study','care'] as const;
export type DeviceAlertCategory=typeof deviceAlertCategories[number];
export type DeviceAlertPreferences=Readonly<Record<DeviceAlertCategory,boolean>>;
export const defaultDeviceAlertPreferences:DeviceAlertPreferences=Object.freeze({task:true,study:true,care:true});
export const pausedDeviceAlertPreferences:DeviceAlertPreferences=Object.freeze({task:false,study:false,care:false});
export function decodeDeviceAlertPreferences(raw:string|null):DeviceAlertPreferences{
 if(raw===null)return defaultDeviceAlertPreferences;
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid device alert preferences');
 const row=value as Record<string,unknown>;
 if(Object.keys(row).sort().join(',')!=='care,study,task,version'||row.version!==1||deviceAlertCategories.some(k=>typeof row[k]!=='boolean'))throw Error('Invalid device alert preferences');
 return {task:row.task as boolean,study:row.study as boolean,care:row.care as boolean};
}
export function encodeDeviceAlertPreferences(value:DeviceAlertPreferences):string{
 if(deviceAlertCategories.some(k=>typeof value[k]!=='boolean'))throw Error('Invalid device alert preferences');
 return JSON.stringify({version:1,task:value.task,study:value.study,care:value.care});
}
export function deviceAlertEnabled(preferences:DeviceAlertPreferences|null,category:DeviceAlertCategory,accountEnabled:boolean):boolean{
 return accountEnabled&&preferences?.[category]===true;
}

/** A single category pause is not a change to the stored X switch. */
export function accountStateForTaskPhoneAlerts<T extends {nags_enabled?:boolean}>(state:T,selection:boolean|null):T{
 return selection===true?state:{...state,nags_enabled:false};
}
