import {describe,it,expect} from 'vitest';
import {inspectMedicationPhoneQueue,medicationAlertIdentifier,reviewMedicationSchedule,type MedicationStore} from '../src';
const owner='owner-a',zone='Asia/Karachi',now=new Date('2026-12-08T12:00:00Z');
const store:MedicationStore={version:1,reminders:[{id:'private-one',name:'Secret label',dose:'private dose',unit:'test',instructions:'secret',source:'private',times:['21:00'],startDate:'2026-12-08',endDate:'2026-12-09',active:true,createdAt:'2026-12-08T08:00:00Z',timeZone:zone}],records:[]};
const expected=reviewMedicationSchedule(store,zone,now).items;
const request=(i=0,o:string|undefined=owner)=>{const x=expected[i],at=x.triggerTime.getTime();return {identifier:x.id,content:{title:'private title',body:'private body',data:{kind:'medication-reminder',owner:o,reminderId:x.reminderId,scheduledDate:x.scheduledDate,scheduledTime:x.scheduledTime,lifeQuestAtMs:at}},trigger:{type:'date',repeats:false,channelId:'medication-reminders',value:at}};};
describe('private current-owner Android medication queue',()=>{
 it('uses exact actual DateTrigger, expected saved schedule, and redacts content and identifiers',()=>{
  const one=request(),two=request(1);
  const s=inspectMedicationPhoneQueue([two,one],owner,store,zone,now);
  expect(s).toEqual({checkedAtMs:+now,expectedRegular:2,items:expected.map(i=>({kind:'scheduled',atMs:+i.triggerTime})),unverified:false});
  expect(JSON.stringify(s)).not.toMatch(/private|owner|Secret/);
  expect(inspectMedicationPhoneQueue([one],owner,store,zone,now)).toMatchObject({expectedRegular:2,items:[{kind:'scheduled',atMs:+expected[0].triggerTime}]});
 });
 it('does not disclose a foreign or unowned legacy request, and refuses conflicting, stale, mismatched or duplicate current requests',()=>{
  const own=request(),other=request(1,'owner-b'),legacy=request(1);delete (legacy.content.data as {owner?:string}).owner;
  expect(inspectMedicationPhoneQueue([other,legacy],owner,store,zone,now)).toMatchObject({items:[],unverified:false,expectedRegular:2});
  for(const row of [{...own,trigger:{...own.trigger,value:own.trigger.value+1}},{...own,identifier:'lq-med:wrong:2026-12-08:2100'},{...own,trigger:{...own.trigger,channelId:'task-reminders'}},{...own,content:{...own.content,dataString:JSON.stringify(other.content.data)}}]){
   expect(inspectMedicationPhoneQueue([row],owner,store,zone,now)).toMatchObject({items:[],unverified:true});
  }
  expect(inspectMedicationPhoneQueue([own,own],owner,store,zone,now)).toMatchObject({items:[],unverified:true});
  expect(inspectMedicationPhoneQueue([own],owner,store,zone,new Date(+expected[0].triggerTime+1))).toMatchObject({items:[],unverified:true});
  expect(inspectMedicationPhoneQueue([own],owner,{...store,reminders:[]},zone,now)).toMatchObject({items:[],unverified:true,expectedRegular:0});
  expect(inspectMedicationPhoneQueue([],owner,store,'invalid-zone',now)).toBeNull();
 });
 it('requires the actual current saved snooze and accepts a validated serialized native payload',()=>{
  const slot={reminderId:'private-one',scheduledDate:'2026-12-08',scheduledTime:'21:00'},after=new Date('2026-12-08T16:01:00Z'),at=+after+600000;
  const current:MedicationStore={...store,records:[{id:'r',...slot,outcome:'snoozed',recordedAt:after.toISOString(),correctionOf:null}]};
  const row={identifier:medicationAlertIdentifier(slot,true),content:{data:{},dataString:JSON.stringify({kind:'medication-snooze',owner,...slot,lifeQuestAtMs:at})},trigger:{type:'date',repeats:false,channelId:'medication-reminders',value:at}};
  expect(inspectMedicationPhoneQueue([row],owner,current,zone,after)).toMatchObject({items:[{kind:'snoozed',atMs:at}],unverified:false});
  expect(inspectMedicationPhoneQueue([row],owner,store,zone,after)).toMatchObject({items:[],unverified:true});
  const corrected:MedicationStore={...current,records:[...current.records,{id:'c',...slot,outcome:'skipped',recordedAt:new Date(+after+1000).toISOString(),correctionOf:'r'}]};
  expect(inspectMedicationPhoneQueue([row],owner,corrected,zone,new Date(+after+1000))).toMatchObject({items:[],unverified:true});
 });
});
