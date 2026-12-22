import assert from 'node:assert/strict';
import {test} from 'node:test';
import {agendaTimeline} from '../../../packages/core/src/planner/agendaTimeline.ts';
import {localAIConfig,parseLocalAIOutput,askLocalPlannerAI} from '../src/lib/localPlannerAI.ts';
const day='2026-12-22', tz='Asia/Karachi';
const task={id:'1',task_id:'t',title:'Class',kind:'routine',effort:1,important:false,
  schedule_time:'13:00',scheduled_at:day+'T08:00:00Z',duration_min:60,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0};
const study={id:'1',title:'Exam',kind:'exam',dueDate:'2026-12-25',nextStep:'',progress:[],
  studyPlan:{targetMinutes:20,sessions:[{id:'1',day,minutes:20,topic:'Arrays',complete:false,onAgenda:true,reminderTime:'14:00'}]}};
const prayer={id:'1',prayer:'asr',occurrence_date:day,window_start:day+'T10:00:00Z',window_end:day+'T12:00:00Z',status:'pending'};
test('timeline uses profile timezone, multiple source namespaces, date order and canonical status',()=>{
  const rows=agendaTimeline([task,task,{...task,id:'2',title:'Flexible',scheduled_at:null,schedule_time:null,status:'done'}],[study],[prayer],day,tz);
  assert.deepEqual(rows.map(r=>[r.title,r.time,r.status]),[
    ['Class','13:00','pending'],['Arrays','14:00','pending'],['Asr','15:00','pending'],
    ['Flexible',null,'done'],['Exam',null,'pending']]);
  assert.equal(rows[2].endTime,'17:00');
  assert.equal(rows[2].prayerId,prayer.id);
  assert.deepEqual(rows[1].studyRef,{cardId:'1',sessionId:'1'});
  assert.equal(rows[4].cardId,'1');
  assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
  assert.equal(task.status,'pending');
});
test('timeline omits past and unlinked data; status changes appear from the source',()=>{
  const rows=agendaTimeline([{...task,occurrence_date:'2026-12-21'}],
    [{...study,studyPlan:{...study.studyPlan,sessions:[{...study.studyPlan.sessions[0],onAgenda:false}]}}],[],day,tz);
  assert.deepEqual(rows.map(r=>r.source),['deadline']);
  assert.equal(agendaTimeline([{...task,status:'done'}],[],[],day,tz)[0].status,'done');
  const completedStudy={...study,studyPlan:{...study.studyPlan,sessions:[{...study.studyPlan.sessions[0],complete:true}]}};
  assert.equal(agendaTimeline([], [completedStudy], [], day,tz).find(row=>row.source==='study').status,'done');
});
const config=localAIConfig('http://127.0.0.1:11434','qwen2.5:3b');
const message='Today please help me prepare the slides for 20 minutes';
const output=JSON.stringify({kind:'draft',title:'Prepare the slides',durationMinutes:20});
test('AI requires an explicitly configured private host, no keys or URL paths',()=>{
  assert.ok(config);
  assert.ok(localAIConfig('http://192.168.1.2:11434','qwen'));
  for(const url of ['https://cloud.example','http://127.0.0.1.evil.example','http://user:pass@localhost:11434','http://localhost:11434/path','file:///tmp/x','http://8.8.8.8','http://172.32.1.5','http://localhost?x=1']){
    assert.equal(localAIConfig(url,'qwen'),null,url);
  }
  assert.equal(localAIConfig('http://localhost',''),null);
});
test('AI drafts are validated, ambiguous and medical requests never become task drafts',()=>{
  assert.deepEqual(parseLocalAIOutput(output,message),{kind:'draft',title:'Prepare the slides',durationMinutes:20});
  for(const input of ['Tomorrow prepare slides','Today prepare slides at 18:00','Today prepare slides and write notes','Today remind me to take medication','Today I need to move a task','Today prepare slides']){
    assert.equal(parseLocalAIOutput(output,input).kind,'clarify',input);
  }
  for(const data of ['bad json','{}',JSON.stringify({kind:'draft',title:'',durationMinutes:20}),JSON.stringify({kind:'draft',title:'x',durationMinutes:9999}),JSON.stringify({kind:'delete'})])
    assert.equal(parseLocalAIOutput(data,message).kind,'clarify');
});
test('adapter sends only one message, does not write, and falls back on provider error',async()=>{
  const request=async (url,options)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat');
    assert.equal(options.redirect,'error');
    const body=JSON.parse(options.body);
    assert.equal(body.messages.length,2);
    assert.equal(body.messages[1].content,message);
    assert.equal(body.stream,false);
    return {ok:true,json:async()=>({message:{content:output}})};
  };
  assert.equal((await askLocalPlannerAI(config,message,new AbortController().signal,request)).kind,'draft');
  assert.equal((await askLocalPlannerAI(config,message,new AbortController().signal,async()=>({ok:false}))).kind,'unavailable');
  const cancelled=new AbortController();cancelled.abort();
  assert.equal((await askLocalPlannerAI(config,message,cancelled.signal,async()=>{throw new Error('must not call');})).kind,'unavailable');
});
