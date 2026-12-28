import assert from 'node:assert/strict';
import {test} from 'vitest';
import {agendaTimeline} from '../../../packages/core/src/planner/agendaTimeline.ts';
import {localAIConfig,parseLocalAIOutput,askLocalPlannerAI,askLocalStudyAI,parseLocalStudyOutput,localStudyRequest,askLocalConversationAI,parseLocalConversationOutput,localConversationRequest,isLocalConversationCommand,decodeLocalAISetting,encodeLocalAISetting,probeLocalAI} from '../src/lib/localPlannerAI.ts';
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
  for(const model of ['gemma4:cloud','gpt-oss:120b-cloud','cloud/model'])assert.equal(localAIConfig('http://localhost:11434',model),null);
});
test('AI drafts are validated, ambiguous and medical requests never become task drafts',()=>{
  assert.deepEqual(parseLocalAIOutput(output,message),{kind:'draft',title:'Prepare the slides',durationMinutes:20});
  for(const input of ['Tomorrow prepare slides','Today prepare slides at 18:00','Today prepare slides and write notes','Today remind me to take medication','Today I need to move a task','Today prepare slides']){
    assert.equal(parseLocalAIOutput(output,input).kind,'clarify',input);
  }
  assert.equal(parseLocalAIOutput(JSON.stringify({kind:'draft',title:'Invented project',durationMinutes:20}),message).kind,'clarify');
  assert.equal(parseLocalAIOutput(JSON.stringify({kind:'draft',title:'Prepare slides',durationMinutes:20}),message).kind,'draft');
  assert.deepEqual(parseLocalAIOutput(JSON.stringify({kind:'draft',title:'Prepare slides for 20 minutes',durationMinutes:20}),message),{kind:'draft',title:'Prepare slides',durationMinutes:20});
  for(const data of ['bad json','{}',JSON.stringify({kind:'draft',title:'',durationMinutes:20}),JSON.stringify({kind:'draft',title:'x',durationMinutes:9999}),JSON.stringify({kind:'delete'})])
    assert.equal(parseLocalAIOutput(data,message).kind,'clarify');
});
test('adapter sends only one message, does not write, and falls back on provider error',async()=>{
  const request=async (url,options)=>{
    if(url.endsWith('/api/tags'))return {ok:true,text:async()=>JSON.stringify({models:[{name:config.model,size:100}]})};
    assert.equal(url,'http://127.0.0.1:11434/api/chat');
    assert.equal(options.redirect,'error');
    const body=JSON.parse(options.body);
    assert.equal(body.messages.length,2);
    assert.equal(body.messages[1].content,message);
    assert.equal(body.stream,false);assert.equal(options.credentials,'omit');assert.deepEqual(body.format.properties.durationMinutes.enum,[20]);
    return {ok:true,text:async()=>JSON.stringify({message:{content:output}})};
  };
  assert.equal((await askLocalPlannerAI(config,message,new AbortController().signal,request)).kind,'draft');
  assert.equal((await askLocalPlannerAI(config,message,new AbortController().signal,async()=>({ok:false}))).kind,'unavailable');
  const cancelled=new AbortController();cancelled.abort();
  assert.equal((await askLocalPlannerAI(config,message,cancelled.signal,async()=>{throw new Error('must not call');})).kind,'unavailable');
});

test('explicit local configuration, off and metadata probe never send user messages',async()=>{
 const c={origin:'http://127.0.0.1:11500',model:'qwen2.5:3b'};
 assert.deepEqual(decodeLocalAISetting(encodeLocalAISetting(c)),{version:1,enabled:true,...c});
 assert.deepEqual(decodeLocalAISetting(encodeLocalAISetting(null)),{version:1,enabled:false});
 assert.equal(decodeLocalAISetting(null),null);
 assert.throws(()=>encodeLocalAISetting({origin:'https://public.example',model:'x'}));
 assert.throws(()=>decodeLocalAISetting('{"version":1,"enabled":true,"origin":"http://8.8.8.8","model":"qwen"}'));
 const response=(models)=>({ok:true,headers:{get:()=>null},text:async()=>JSON.stringify({models})});
 const signal=new AbortController().signal;
 assert.equal(await probeLocalAI(c,signal,async(url,opts)=>{assert.equal(url,c.origin+'/api/tags');assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);assert.equal(opts.redirect,'error');return response([{name:c.model}]);}),'available');
 assert.equal(await probeLocalAI(c,signal,async()=>response([{name:'other'}])),'model_missing');
 assert.equal(await probeLocalAI(c,signal,async()=>response([{name:c.model,remote_model:'remote',size:0}])),'cloud_model');
 let post=0;assert.equal((await askLocalPlannerAI(c,message,signal,async(url)=>{if(url.endsWith('/api/tags'))return response([{name:c.model,remote_host:'ollama.com'}]);post++;return response([])})).kind,'unavailable');assert.equal(post,0);
 assert.equal(await probeLocalAI(c,signal,async()=>({ok:true,redirected:true})),'unavailable');
 let sent=0;
 assert.equal((await askLocalPlannerAI(c,'Today remind me to take medication',signal,async()=>{sent++;throw Error('unexpected')})).kind,'clarify');
 assert.equal(sent,0);
 assert.equal((await askLocalPlannerAI(c,message,signal,async(url)=>url.endsWith('/api/tags')?response([{name:c.model,size:100}]):({ok:true,text:async()=> 'x'.repeat(64001)}))).kind,'unavailable');
});

test('explicit educational local AI only accepts the reviewed current message and bounded structured output',async()=>{
 const explain='Explain with local AI: recursion',quiz='Quiz me with local AI: databases';
 assert.deepEqual(localStudyRequest(explain),{kind:'explain',topic:'recursion'});
 assert.equal(localStudyRequest('What are databases?'),null);
 const valid={kind:'quiz',question:'What does a primary key identify?',choices:['A row','A column'],correctChoice:0,explanation:'It uniquely identifies a row.'};
 assert.deepEqual(parseLocalStudyOutput(JSON.stringify(valid),'quiz'),valid);
 assert.equal(parseLocalStudyOutput(JSON.stringify({...valid,choices:['same',' SAME ']}),'quiz').kind,'clarify');
 assert.equal(parseLocalStudyOutput(JSON.stringify({...valid,choices:['option A','option B']}),'quiz').kind,'clarify');
 assert.equal(parseLocalStudyOutput(JSON.stringify({...valid,choices:['To store and retrieve data','To store and retrieve information']}),'quiz').kind,'clarify');
 assert.equal(parseLocalStudyOutput(JSON.stringify({...valid,correctChoice:4}),'quiz').kind,'clarify');
 assert.equal(parseLocalStudyOutput(JSON.stringify({...valid,task:'invented'}),'quiz').kind,'clarify');
 assert.equal(parseLocalStudyOutput(JSON.stringify(valid),'explain').kind,'clarify');
 let calls=0;
 const result=await askLocalStudyAI(config,quiz,new AbortController().signal,async(url,opts)=>{
  if(url.endsWith('/api/tags'))return {ok:true,text:async()=>JSON.stringify({models:[{name:config.model,size:100}]})};
  calls++;assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(opts.redirect,'error');const body=JSON.parse(opts.body);
  assert.equal(body.messages.length,2);assert.deepEqual(body.messages[1],{role:'user',content:quiz});assert.equal(body.stream,false);
  return {ok:true,text:async()=>JSON.stringify({message:{content:JSON.stringify(valid)}})};
 });
 assert.deepEqual(result,valid);assert.equal(calls,1);
 const aborted=new AbortController();aborted.abort();
 assert.equal((await askLocalStudyAI(config,quiz,aborted.signal,async()=>{throw Error('Unexpected request');})).kind,'unavailable');
 assert.equal((await askLocalStudyAI({origin:'https://public.example',model:'qwen'},quiz,new AbortController().signal,async()=>{throw Error('Unexpected request');})).kind,'unavailable');
 assert.equal((await askLocalStudyAI(config,'Show my private notes',new AbortController().signal,async()=>{throw Error('Unexpected request');})).kind,'clarify');
 assert.equal((await askLocalStudyAI(config,explain,new AbortController().signal,async()=>({ok:true,redirected:true}))).kind,'unavailable');
});

test('explicit local conversation sends only approved current text and cannot return planner actions',async()=>{
 const text='Talk with local AI: Tell me something funny about debugging.';
 const reply={kind:'reply',reply:'A missing semicolon can be the most ambitious escape artist in the room.'};
 assert.equal(localConversationRequest(text),'Tell me something funny about debugging.');
 assert.equal(localConversationRequest('hi'),null);
 assert.equal(isLocalConversationCommand('Talk with local AI: '),true);
 assert.equal(localConversationRequest('Talk with local AI: '),null);
 assert.equal(localConversationRequest('Talk with local AI: '+'a'.repeat(1201)),null);
 assert.equal(localConversationRequest('Talk with local AI: bad\u0000text'),null);
 assert.deepEqual(parseLocalConversationOutput(JSON.stringify(reply)),reply);
 for(const output of [{...reply,task:'add'}, {...reply,kind:'draft'}, {...reply,reply:'I have saved your task.'}, {...reply,reply:"I've marked your work."}, {...reply,reply:'Go to https://example.test'}, {...reply,reply:'x'.repeat(601)}, {...reply,reply:'bad\u0001text'}, {kind:'reply',reply:''}]){
   assert.equal(parseLocalConversationOutput(JSON.stringify(output)).kind,'clarify');
 }
 let requests=[],signal=new AbortController().signal;
 const server=async(url,opts)=>{
   requests.push([url,opts.method]);
   if(url.endsWith('/api/tags'))return {ok:true,text:async()=>JSON.stringify({models:[{name:config.model,size:100}]})};
   const body=JSON.parse(opts.body);assert.deepEqual(body.messages[1],{role:'user',content:text});assert.equal(body.messages.length,2);
   assert.equal(body.format.additionalProperties,false);assert.deepEqual(body.format.required,['kind','reply']);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
   return {ok:true,text:async()=>JSON.stringify({message:{content:JSON.stringify(reply)}})};
 };
 assert.deepEqual(await askLocalConversationAI(config,text,signal,server),reply);
 assert.deepEqual(requests.map(x=>x[1]),['GET','POST']);
 requests=[];assert.equal((await askLocalConversationAI(config,'What are my plans?',signal,server)).kind,'clarify');assert.equal(requests.length,0);
 const aborted=new AbortController();aborted.abort();assert.equal((await askLocalConversationAI(config,text,aborted.signal,server)).kind,'unavailable');assert.equal(requests.length,0);
 assert.equal((await askLocalConversationAI(config,text,signal,async(url)=>{assert.match(url,/api\/tags$/);return {ok:true,text:async()=>JSON.stringify({models:[{name:config.model,remote_host:'cloud.example'}]})};})).kind,'unavailable');
});
