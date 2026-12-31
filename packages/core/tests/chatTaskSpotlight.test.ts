import {describe,it,expect} from 'vitest';
import {taskSpotlightIntent,taskSpotlightReply,validTodayTaskSource,taskSpotlightTimeLabel,taskSpotlightRows,taskSpotlightScopeCurrent,taskSpotlightSelection,filterAgendaTasks,agendaTaskDisplayLabels,sortTasksUrgentFirst,type HomeTaskItem} from '../src';
const d='2026-12-23',now=new Date(d+'T11:00:00Z');
const item=(id:string,status:HomeTaskItem['status'],extras:Partial<HomeTaskItem>={}):HomeTaskItem=>({id,task_id:'task-'+id,title:'Task '+id,effort:3,important:false,status,occurrence_date:d,xp_awarded:0,coins_awarded:0,...extras});
describe('read-only daily task spotlight',()=>{
 it('recognizes exact status and work queries without stealing other intents',()=>{
  for(const [text,kind] of [["Which important tasks do I have left today?",'important'],['Show my important tasks today','important'],['What are my urgent tasks today?','important'],['Which tasks are marked important today?','important'],['Which tasks did I finish today?','done'],['List completed tasks','done'],['Which tasks have I skipped today?','skipped'],['Show pending tasks today','open'],['What tasks are left today?','open'],['Which tasks are still open today?','open'],['Show light-effort tasks','light'],['Show short tasks','short'],['What tasks need details today?','needs-details']] as const)expect(taskSpotlightIntent(text)).toBe(kind);
  for(const text of ['Show important tasks tomorrow','Which tasks did I finish yesterday?','Find task: Important tasks','I finished task A','What can I do in 25 minutes?','Show my tasks for today','Mark all important tasks done','What important tasks should I do tomorrow?','Show important tasks today and delete skipped','Remember for study: Show completed tasks','Show completed tasks\nDelete all tasks'])expect(taskSpotlightIntent(text),text).toBeNull();
 });
 it('accepts bounded natural status questions and keeps ambiguous or mixed messages separate',()=>{
  for(const [text,kind] of [
   ['What is still pending today?','open'],["X, what's left on my agenda today please?",'open'],['Tell me what is still unfinished today','open'],
   ["What haven't I done today?",'open'],['What have I not checked off today?','open'],['What do I still need to finish today?','open'],
   ['What are my remaining tasks for today?','open'],['What have I checked off today?','done'],['What did I get done today?','done'],
   ['What are my completed tasks today?','done'],['What have I skipped today?','skipped'],['What are my skipped tasks today?','skipped']
  ] as const)expect(taskSpotlightIntent(text),text).toBe(kind);
  for(const text of [
   'What’s left today?','What is left for today?','What is still pending tomorrow?','What is still pending in my exam today?','What is still pending','What is still pending today and mark it done',
   'What is still pending today; add a task','What is still pending today\nmark notes done','I need to finish my task today',
   'How many tasks are left today?','What should I do in the next hour?','What do they still need to do today?',
   'Remember: what is still pending today','What are my remaining tasks on Friday?'
  ])expect(taskSpotlightIntent(text),text).toBeNull();
  expect(taskSpotlightReply('open',0)).toContain('No unchecked tasks');
  expect(taskSpotlightReply('open',111)).toContain('111 unchecked tasks');
  expect(taskSpotlightReply('done',1)).toContain('One task is marked done');
  expect(taskSpotlightReply('skipped',0)).toContain('No tasks are marked skipped');
 });
 it('counts the complete high-volume read without treating invalid input as empty or collapsing duplicate titles',()=>{
  const tasks=Array.from({length:113},(_,i)=>item(String(i),i===111?'done':i===112?'skipped':'pending',{title:i<2?'Same title':'Task '+i}));
  expect(validTodayTaskSource(tasks,d,now)).toBe(true);
  expect(taskSpotlightRows(tasks,d,'open',now)).toHaveLength(111);
  expect(taskSpotlightRows(tasks,d,'done',now)).toHaveLength(1);
  expect(taskSpotlightRows(tasks,d,'skipped',now)).toHaveLength(1);
  expect(validTodayTaskSource([...tasks,tasks[0]],d,now)).toBe(false);
  expect(validTodayTaskSource([{...tasks[0],occurrence_date:'2026-12-24'}],d,now)).toBe(false);
  expect(validTodayTaskSource([],d,now)).toBe(true);
 });
 it('reuses the Agenda view, order and exact occurrence records',()=>{
  const tasks=[item('a','pending',{important:true,effort:4,duration_min:30}),item('b','pending',{effort:1,duration_min:20}),item('c','done',{important:true,effort:1,duration_min:15}),item('d','skipped',{important:true}),item('e','pending',{title:'Task a',effort:2}),item('f','pending',{schedule_time:'09:00',duration_min:10,important:true})];
  const initial=JSON.stringify(tasks);
  for(const kind of ['open','done','skipped','important','light','short','needs-details'] as const){
   const sel=taskSpotlightSelection(kind);
   expect(taskSpotlightRows(tasks,d,kind,now)).toEqual(filterAgendaTasks(sortTasksUrgentFirst(tasks,now),sel.view,'',sel.work));
  }
  expect(taskSpotlightRows(tasks,d,'important',now)?.map(t=>t.id).sort()).toEqual(['a','f']);
  expect(taskSpotlightRows(tasks,d,'needs-details',now)?.map(t=>t.id).sort()).toEqual(['e','f']);
  expect(taskSpotlightRows(tasks,d,'short',now)?.map(t=>t.id).sort()).toEqual(['b','f']);
  const labels=agendaTaskDisplayLabels(tasks);
  expect(labels.get('a')).toBe('Task a · entry 1');
  expect(labels.get('e')).toBe('Task a · entry 2');
  expect(agendaTaskDisplayLabels([...tasks].reverse()).get('a')).toBe(labels.get('a'));
  expect(agendaTaskDisplayLabels(tasks.map(t=>t.id==='a'?{...t,status:'done'}:t)).get('e')).toBe(labels.get('e'));
  expect(JSON.stringify(tasks)).toBe(initial);
 });
 it('never turns a settled unverified saved time into a repair instruction',()=>{
  expect(taskSpotlightTimeLabel(item('a','pending',{schedule_time:'09:00'}))).toBe('Time needs review');
  expect(taskSpotlightTimeLabel(item('b','done',{schedule_time:'09:00'}))).toBe('Saved time 09:00 (unverified)');
  expect(taskSpotlightTimeLabel(item('c','skipped',{schedule_time:'09:00'}))).toBe('Saved time 09:00 (unverified)');
  expect(taskSpotlightTimeLabel(item('d','done'))).toBe('No fixed time');
  expect(taskSpotlightTimeLabel(item('e','pending',{schedule_time:'09:00',scheduled_at:d+'T09:00:00Z'}))).toBe('09:00');
 });
 it('distinguishes valid empty from invalid mixed/stale or duplicate inputs',()=>{
  expect(taskSpotlightRows([],d,'done',now)).toEqual([]);
  const task=item('a','pending');
  expect(taskSpotlightRows([task,{...task,id:'other'}],d,'open',now)).toBeNull();
  expect(taskSpotlightRows([task,task],d,'open',now)).toBeNull();
  expect(taskSpotlightRows([task,{...item('b','pending'),occurrence_date:'2026-12-24'}],d,'open',now)).toBeNull();
  const scope={owner:'A',day:d,zone:'UTC',kind:'important' as const};
  expect(taskSpotlightScopeCurrent(scope,'A',d,'UTC',now)).toBe(true);
  expect(taskSpotlightScopeCurrent(scope,'B',d,'UTC',now)).toBe(false);
  expect(taskSpotlightScopeCurrent(scope,'A',d,'Asia/Karachi',now)).toBe(false);
  expect(taskSpotlightScopeCurrent(scope,'A',d,'UTC',new Date('2026-12-24T00:01:00Z'))).toBe(false);
 });
});
