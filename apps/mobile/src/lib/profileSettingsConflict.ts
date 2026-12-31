import type {GenderOption,ProfileSettingsBaseline} from './useLifeQuestData';

export type SettingsDraft={
 displayName:string;gender:GenderOption;prayers:boolean;intensity:number;nagsEnabled:boolean;
 quietStart:string;quietEnd:string;morningTime:string;eveningTime:string;
};
export type SettingsConflictSnapshot={owner:string;zone:string;baseline:ProfileSettingsBaseline};
type Row={label:string;saved:string;edit:string|null;decision:'keep'|'current'|'resolved'};
export const PROFILE_SETTINGS_CONFLICT='These settings changed on another device.';
const clock=(value?:string|null)=>value?.slice(0,5)??'';
export const stableSettingsValue=(value:unknown):string=>JSON.stringify(normalize(value));
function normalize(value:unknown):unknown{
 if(Array.isArray(value))return value.map(normalize);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,normalize(v)]));
 return value??null;
}
export function settingsDraftFrom(b:ProfileSettingsBaseline):SettingsDraft{
 return {displayName:b.display_name??'',gender:b.gender,prayers:b.prayersEnabled,intensity:b.intensity,nagsEnabled:b.nags_enabled,
  quietStart:clock(b.quiet_hours_start),quietEnd:clock(b.quiet_hours_end),morningTime:clock(b.morning_review_time),eveningTime:clock(b.evening_review_time)};
}
const onOff=(v:boolean)=>v?'On':'Off';
const intensityName=(v:number)=>v===1?'Gentle':v===3?'Direct':'Regular';
const pair=(a:string,b:string)=>a||b?(a||'Not entered')+' – '+(b||'Not entered'):'Off';
/** The server's changed group wins only after explicit review. A nonconflicting
 * authored edit is retained in the draft, not written. Quiet hours are atomic;
 * prayer location identity is compared in full, not just its toggle. */
export function planSettingsConflict(opened:ProfileSettingsBaseline,draft:SettingsDraft,current:ProfileSettingsBaseline,previouslyConflicted:ReadonlySet<string>=new Set()){
 const old=settingsDraftFrom(opened),next=settingsDraftFrom(current),result={...next},rows:Row[]=[];
 const add=(label:string,dirty:boolean,changed:boolean,same:boolean,saved:string,edit:string,keep:()=>void)=>{
  if(!dirty&&!changed)return;
  const decision=dirty&&same?'resolved':dirty&&!changed&&!previouslyConflicted.has(label)?'keep':'current';
  if(decision==='keep')keep();
  rows.push({label,saved,edit:dirty?edit:null,decision});
 };
 const nameValue=(s:string)=>s.trim()||null;
 const names=(s:string)=>nameValue(s)??'Not set';
 add('Display name',nameValue(draft.displayName)!==nameValue(old.displayName),current.display_name!==opened.display_name,nameValue(draft.displayName)===nameValue(next.displayName),names(next.displayName),names(draft.displayName),()=>{result.displayName=draft.displayName;});
 add('Gender',draft.gender!==old.gender,next.gender!==old.gender,draft.gender===next.gender,next.gender,draft.gender,()=>{result.gender=draft.gender;});
 add('X intensity',draft.intensity!==old.intensity,next.intensity!==old.intensity,draft.intensity===next.intensity,intensityName(next.intensity),intensityName(draft.intensity),()=>{result.intensity=draft.intensity;});
 add('X reminders',draft.nagsEnabled!==old.nagsEnabled,next.nagsEnabled!==old.nagsEnabled,draft.nagsEnabled===next.nagsEnabled,onOff(next.nagsEnabled),onOff(draft.nagsEnabled),()=>{result.nagsEnabled=draft.nagsEnabled;});
 const prayerChanged=stableSettingsValue(opened.prayer_location)!==stableSettingsValue(current.prayer_location)||old.prayers!==next.prayers;
 add('Prayer tracker',draft.prayers!==old.prayers,prayerChanged,draft.prayers===next.prayers,onOff(next.prayers)+(prayerChanged?' · saved configuration changed':''),onOff(draft.prayers),()=>{result.prayers=draft.prayers;});
 const quietChanged=opened.quiet_hours_start!==current.quiet_hours_start||opened.quiet_hours_end!==current.quiet_hours_end;
 add('Quiet hours',draft.quietStart.trim()!==old.quietStart||draft.quietEnd.trim()!==old.quietEnd,quietChanged,draft.quietStart.trim()===next.quietStart&&draft.quietEnd.trim()===next.quietEnd,
  pair(next.quietStart,next.quietEnd),pair(draft.quietStart.trim(),draft.quietEnd.trim()),()=>{result.quietStart=draft.quietStart;result.quietEnd=draft.quietEnd;});
 add('Morning check-in',draft.morningTime.trim()!==old.morningTime,(opened.morning_review_time??null)!==(current.morning_review_time??null),draft.morningTime.trim()===next.morningTime,next.morningTime||'Off',draft.morningTime.trim()||'Off',()=>{result.morningTime=draft.morningTime;});
 add('Evening review',draft.eveningTime.trim()!==old.eveningTime,(opened.evening_review_time??null)!==(current.evening_review_time??null),draft.eveningTime.trim()===next.eveningTime,next.eveningTime||'Off',draft.eveningTime.trim()||'Off',()=>{result.eveningTime=draft.eveningTime;});
 return {rows,draft:result,conflicted:rows.filter(row=>row.decision==='current'&&row.edit!==null).map(row=>row.label)};
}
