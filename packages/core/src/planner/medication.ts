export type MedicationOutcome = 'taken'|'skipped'|'snoozed'|'not_sure';

export type MedicationInput = {
  name:string;
  dose:string;
  unit:string;
  instructions:string;
  times:string[];
  startDate:string;
  endDate:string|null;
  source:string;
};

export type MedicationReminder = MedicationInput & {
  id:string;
  active:boolean;
  createdAt:string;
};

export type MedicationRecord = {
  id:string;
  reminderId:string;
  scheduledDate:string;
  /** null only for records migrated from the first review build. */
  scheduledTime:string|null;
  outcome:MedicationOutcome;
  recordedAt:string;
  correctionOf:string|null;
};

export type MedicationStore = {
  version:1;
  reminders:MedicationReminder[];
  records:MedicationRecord[];
};

export const emptyMedicationStore=():MedicationStore=>({version:1,reminders:[],records:[]});

const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const timePattern=/^([01]\d|2[0-3]):[0-5]\d$/;
const isDate=(value:string)=>{
  if(!datePattern.test(value))return false;
  const [y,m,d]=value.split('-').map(Number);
  const parsed=new Date(Date.UTC(y,m-1,d));
  return parsed.getUTCFullYear()===y&&parsed.getUTCMonth()===m-1&&parsed.getUTCDate()===d;
};
const clean=(value:string,max:number)=>value.trim().slice(0,max);

export function validateMedicationInput(input:MedicationInput):
  {value:MedicationInput}|{error:string}{
  const name=clean(input.name,100),dose=clean(input.dose,40),unit=clean(input.unit,30);
  const instructions=clean(input.instructions,400),source=clean(input.source,160);
  const startDate=input.startDate.trim(),endDate=input.endDate?.trim()||null;
  const times=[...new Set(input.times.map(value=>value.trim()))].sort();
  if(!name)return {error:'Enter the medication or supplement name.'};
  if(!dose||!unit)return {error:'Enter the dose exactly as written and its unit.'};
  if(!source)return {error:'Enter where these instructions came from.'};
  if(!isDate(startDate)||!!endDate&&!isDate(endDate))return {error:'Use valid start and end dates in YYYY-MM-DD format.'};
  if(endDate&&endDate<startDate)return {error:'End date cannot be before the start date.'};
  if(!times.length||times.some(value=>!timePattern.test(value)))return {error:'Enter at least one valid reminder time in HH:MM format.'};
  return {value:{name,dose,unit,instructions,times,startDate,endDate,source}};
}

export function createMedicationReminder(input:MedicationInput,id:string,createdAt:string):MedicationReminder{
  const checked=validateMedicationInput(input);
  if('error' in checked)throw new Error(checked.error);
  if(!id.trim()||!Number.isFinite(Date.parse(createdAt)))throw new Error('Invalid medication reminder identity.');
  return {...checked.value,id:id.trim(),active:true,createdAt};
}

const outcomes:MedicationOutcome[]=['taken','skipped','snoozed','not_sure'];
export function recordMedicationOutcome(store:MedicationStore,input:{
  id:string;reminderId:string;scheduledDate:string;scheduledTime:string;outcome:MedicationOutcome;recordedAt:string;correctionOf?:string|null;
}):MedicationStore{
  const reminder=store.reminders.find(item=>item.id===input.reminderId);
  if(!reminder)throw new Error('Medication reminder not found.');
  if(!isDate(input.scheduledDate)||!timePattern.test(input.scheduledTime)||
    !reminder.times.includes(input.scheduledTime)||!outcomes.includes(input.outcome)||!input.id.trim()||
    !Number.isFinite(Date.parse(input.recordedAt)))throw new Error('Invalid medication record.');
  const correction=input.correctionOf
    ? store.records.find(item=>item.id===input.correctionOf):undefined;
  if(input.correctionOf&&(!correction||correction.reminderId!==input.reminderId||
    correction.scheduledDate!==input.scheduledDate||correction.scheduledTime!==input.scheduledTime))
    throw new Error('Invalid medication correction.');
  if(store.records.some(item=>item.id===input.id))throw new Error('Medication record already exists.');
  return {...store,records:[...store.records,{
    id:input.id.trim(),reminderId:input.reminderId,scheduledDate:input.scheduledDate,
    scheduledTime:input.scheduledTime,outcome:input.outcome,recordedAt:input.recordedAt,correctionOf:correction?.id??null,
  }]};
}

export function latestMedicationOutcome(store:MedicationStore,reminderId:string,date:string,time?:string){
  return [...store.records].reverse().find(item=>item.reminderId===reminderId&&item.scheduledDate===date&&
    (time===undefined||item.scheduledTime===time))??null;
}

export function activeMedicationReminders(store:MedicationStore,date:string){
  return store.reminders.filter(item=>item.active&&item.startDate<=date&&(!item.endDate||item.endDate>=date));
}

export function decodeMedicationStore(raw:string|null):MedicationStore{
  if(raw===null)return emptyMedicationStore();
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object')throw new Error('Invalid medication store.');
  const value=parsed as Partial<MedicationStore>;
  if(value.version!==1||!Array.isArray(value.reminders)||!Array.isArray(value.records))throw new Error('Invalid medication store.');
  const reminderIds=new Set<string>();
  for(const item of value.reminders){
    if(!item||typeof item!=='object')throw new Error('Invalid medication reminder.');
    const reminder=item as MedicationReminder;
    const checked=validateMedicationInput(reminder);
    if('error' in checked||typeof reminder.id!=='string'||!reminder.id||reminderIds.has(reminder.id)||
      typeof reminder.active!=='boolean'||typeof reminder.createdAt!=='string'||
      !Number.isFinite(Date.parse(reminder.createdAt)))throw new Error('Invalid medication reminder.');
    reminderIds.add(reminder.id);
  }
  const recordIds=new Set<string>();
  for(const item of value.records){
    if(!item||typeof item!=='object')throw new Error('Invalid medication record.');
    const record=item as MedicationRecord;
    if(typeof record.id!=='string'||!record.id||recordIds.has(record.id)||!reminderIds.has(record.reminderId)||
      !isDate(record.scheduledDate)||
      !(record.scheduledTime===null||record.scheduledTime===undefined||
        typeof record.scheduledTime==='string'&&timePattern.test(record.scheduledTime))||
      typeof record.scheduledTime==='string'&&!value.reminders.find(reminder=>reminder.id===record.reminderId)?.times.includes(record.scheduledTime)||
      !outcomes.includes(record.outcome)||
      typeof record.recordedAt!=='string'||!Number.isFinite(Date.parse(record.recordedAt))||
      !(record.correctionOf===null||typeof record.correctionOf==='string'))throw new Error('Invalid medication record.');
    recordIds.add(record.id);
  }
  const migratedRecords=value.records.map(record=>({...record,scheduledTime:record.scheduledTime??null}));
  for(const [index,record] of migratedRecords.entries()){
    if(record.correctionOf&&!migratedRecords.slice(0,index).some(previous=>previous.id===record.correctionOf&&
      previous.reminderId===record.reminderId&&previous.scheduledDate===record.scheduledDate&&
      previous.scheduledTime===record.scheduledTime))
      throw new Error('Invalid medication correction.');
  }
  return {...value,records:migratedRecords} as MedicationStore;
}
