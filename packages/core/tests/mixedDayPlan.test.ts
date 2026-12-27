import {describe,it,expect} from 'vitest';
import {previewMixedDay,previewAgendaBatch,applyStudySlots,parseAgendaPlanSnapshot,type AgendaPlanSource,type ProjectCard} from '../src';
const today='2026-12-23',day='2026-12-24',zone='UTC',now=new Date(today+'T11:00:00Z'),owner='00000000-0000-4000-8000-000000000001';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const at=(t:string)=>day+'T'+t+':00.000Z';
const row=(n:number,patch:Partial<AgendaPlanSource>={}):AgendaPlanSource=>({id:id(n),task_id:id(n+100),title:'Task '+n,day,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false,...patch});
const snap=(rows:AgendaPlanSource[])=>parseAgendaPlanSnapshot({owner_id:owner,today,day,zone,at:now.toISOString(),rows},owner,today,day,zone)!;
const cards:ProjectCard[]=[{id:'exam',kind:'exam',title:'Testing',dueDate:'2026-12-26',nextStep:'',progress:[],studyPlan:{targetMinutes:45,sessions:[{id:'s1',topic:'Edge cases',day,minutes:45,onAgenda:true,complete:false}]}}];
const w={start:'08:00',end:'10:00',rest:10};
describe('staged whole-day review',()=>{
 it('shows exact first-domain priority, never overlaps, and keeps independent source bytes',()=>{
  const source=snap([row(2,{important:true}),row(3,{minutes:40})]),before=JSON.stringify([source,cards]);
  const study=previewMixedDay(source,cards,[],now,w,'study'),tasks=previewMixedDay(source,cards,[],now,w,'tasks');
  if('error'in study||'error'in tasks)throw Error(JSON.stringify({study,tasks}));
  expect(study.study[0].time).toBe('08:10');expect(study.task.plan.rows.map(r=>r.time)).toEqual(['09:05']);
  expect(study.rows.map(r=>r.kind)).toEqual(['rest','study','task']);expect(study.task.notScheduled).toBe(1);
  expect(tasks.task).toEqual(previewAgendaBatch(source,now,w,[]));expect(tasks.studyLeft).toBe(1);
  expect(tasks.rows.map(r=>r.kind)).toEqual(['rest','task','task']);
  const spaced=previewMixedDay(snap([row(2,{minutes:25})]),cards,[],now,{start:'14:00',end:'16:00',rest:15},'tasks');
  if('error'in spaced)throw Error(spaced.error);
  expect(spaced.study[0].time).toBe('14:45');expect(spaced.studyWindow.taskBufferMinutes).toBe(5);
  expect(JSON.stringify([source,cards])).toBe(before);
  const written=applyStudySlots(cards,{day,zone,at:now.toISOString(),today,tasks:[]},study.studyWindow,[],now,study.study);
  expect(written?.[0].studyPlan?.sessions[0]).toMatchObject({plannedTime:'08:10',reminderTime:null});
 });
 it('preserves a prior overnight fixed row and a private reminder without exposing hidden data to a task request',()=>{
  const fixed=row(7,{kind:'routine',clock:'08:20',at:at('08:20'),minutes:20,title:'Class'});
  const previous=row(9,{day:today,clock:'23:50',at:today+'T23:50:00Z',minutes:30});
  const privateBlock={id:'private',title:'Private reminder',starts_at:at('09:10'),ends_at:at('09:11'),domain:'medication' as const};
  const p=previewMixedDay(snap([row(2,{minutes:20}),fixed,previous]),cards,[privateBlock],now,{start:'08:00',end:'11:00',rest:10},'study');
  if('error'in p)throw Error(p.error);
  expect(p.rows.some(r=>r.title==='Class'&&r.kind==='fixed')).toBe(true);
  expect(p.rows.some(r=>r.title==='Private reminder'&&r.kind==='fixed')).toBe(true);
  expect(JSON.stringify(p.task.plan)).not.toContain('Private reminder');
  expect(p.study[0].time).toBe('09:11');
 });
 it('refuses unknown scheduled duration, impossible rest, invalid snapshot and existing overlaps with new work',()=>{
  expect(previewMixedDay(snap([row(7,{clock:'08:20',at:at('08:20'),minutes:null})]),cards,[],now,w,'study')).toHaveProperty('error');
  expect(previewMixedDay(snap([row(2)]),cards,[],now,{...w,rest:120},'tasks')).toHaveProperty('error');
  expect(previewMixedDay(snap([row(8,{clock:'08:05',at:at('08:05'),minutes:20})]),cards,[],now,w,'study')).toMatchObject({error:expect.stringContaining('rest overlaps')});
  expect(previewMixedDay(snap([row(2)]),cards,[],new Date(day+'T00:00:00Z'),w,'study')).toHaveProperty('error');
  const result=previewMixedDay(snap([]),cards,[],now,{start:'08:00',end:'08:25',rest:10},'tasks');
  expect(result).toMatchObject({studyLeft:1,study:[],rows:[{kind:'rest'}]});
 });
});
