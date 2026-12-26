import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000921',B='00000000-0000-4000-8000-000000000922',today='2026-12-24',zone='UTC';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>crypto.randomUUID(),date=n=>new Date(Date.parse(today+'T00:00Z')+n*86400000).toISOString().slice(0,10);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'comparison-a@example.invalid'),($2,'comparison-b@example.invalid')",[A,B]);await db.exec("update profiles set timezone='UTC';update config set value='true'::jsonb where key='dev_tools_enabled'");
 const offset=Math.round((Date.parse(today+'T12:00Z')-Date.now())/60000);await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset]);
 const task=async(title,kind='one_off',days=[1,2,3,4,5,6,7],owner=A)=>({id:await val("insert into tasks(user_id,title,kind,effort,important,created_at,recurrence,routine_start_date) values($1,$2,$3,1,false,$4,$5::jsonb,$6) returning id",[owner,title,kind,date(-40)+'T00:00Z',kind==='routine'?JSON.stringify({days}):null,kind==='routine'?date(-40):null]),title,kind,owner});
 const occ=async(t,n,status='done',when=date(n)+'T09:00Z')=>val("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3,$4,$5) returning id",[t.owner,t.id,date(n),status,when]);
 const closure=async(n,total,done,owner=A)=>db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day,created_at) values($1,$2,$3,$4,$5,$6)",[owner,date(n),total,done,done===total&&total>0,date(n+1)+'T12:00Z']);
 const promise=async(params,starts=date(-40)+'T00:00Z',owner=A,ends=null)=>val("insert into promises(user_id,text,check_type,params,starts_at,status,ends_at) values($1,'Repeat promise','task_linked',$2::jsonb,$3,'active',$4) returning id",[owner,JSON.stringify(params),starts,ends]);

 const source=-3, pending=await task('Read paper'),done=await task('Actual calculation'),unknown=await task('Unknown time'),orphan=await task('Removed note'),foreign=await task('Other owner note','one_off',[],B);
 const a=await occ(pending,source,'pending',null),b=await occ(done,source),c=await occ(unknown,source,'done',null),d=await occ(orphan,source,'pending',null);
 await occ(foreign,source);await closure(source,4,2);
 const p=await promise({task_goal:'all'}),selected=await promise({task_goal:'selected',task_id:pending.id,task_kind:'one_off',task_title:pending.title});
 const deadline=await promise({task_goal:'deadline',task_id:done.id,task_kind:'one_off',task_title:done.title,deadline_zone:'UTC',deadline_clock:'08:00'});
 const wk=await task('Weekly task','routine',[1,3,5]),weekly=await promise({task_goal:'weekly',task_id:wk.id,task_kind:'routine',task_title:wk.title,week_days:[1,3,5],week_zone:'UTC',min_tasks:2,start_day:date(-10)});
 await occ(wk,-10);await occ(wk,-8,'pending',null);await occ(wk,-6);
 const result=async(pid,n,decision='broken',delta=-2,owner=A)=>val('insert into promise_results(user_id,promise_id,result_date,result,trust_delta) values($1,$2,$3,$4,$5) returning id',[owner,pid,date(n),decision,delta]);
 const r=await result(p,source),sr=await result(selected,source),dr=await result(deadline,source),wr=await result(weekly,-4,'kept',2);
 const otherPromise=await promise({task_goal:'all'},date(-40)+'T00:00Z',B),otherResult=await result(otherPromise,source,'kept',2,B);
 await actor(A);
 const correct=(id,title,revision,status)=>val('select correct_closed_task_history($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[A,zone,today,date(source),id,title,'pending',revision,status,uuid()]);
 assert.equal((await correct(a,pending.title,0,'done')).outcome,'saved');
 assert.equal((await correct(a,pending.title,1,'skipped')).outcome,'saved');
 assert.equal((await correct(d,orphan.title,0,'done')).outcome,'saved');
 await db.exec('reset role');await db.query('delete from tasks where id=$1',[orphan.id]);
 const state=await val('select to_jsonb(s) from user_state s where user_id=$1',[A]),results=await val('select jsonb_agg(to_jsonb(r) order by id) from promise_results r where user_id=$1',[A]),corrections=await val('select jsonb_agg(to_jsonb(c) order by id) from task_history_corrections c where user_id=$1',[A]);
 await actor(A);
 const read=(pid,id,decision='broken',delta=-2,owner=A,z=zone,day=today)=>val('select review_saved_task_promise_records($1,$2,$3,$4,$5,$6,$7)',[owner,z,day,pid,id,decision,delta]);
 const comparison=await read(p,r);assert.equal(comparison.scope_status,'available');assert.equal(comparison.rows.length,4);
 const personal=comparison.rows.find(x=>x.occurrence_id===a);assert.equal(personal.canonical_status,'pending');assert.equal(personal.evidence,'not_completed');assert.equal(personal.personal_report.revision,2);assert.equal(personal.personal_report.reported_status,'skipped');
 assert.equal(comparison.rows.find(x=>x.occurrence_id===c).evidence,'unknown_time');
 const removed=comparison.rows.find(x=>x.occurrence_id===d);assert.equal(removed.canonical_status,null);assert.equal(removed.evidence,'source_unavailable');assert.equal(removed.title_source,'personal_report');assert.equal(removed.personal_report.reported_status,'done');
 assert.equal((await read(selected,sr)).rows.length,1);assert.equal((await read(deadline,dr)).rows[0].evidence,'after_cutoff');
 const week=await read(weekly,wr,'kept',2);assert.equal(week.rows.length,3);assert.equal(week.start_day,date(-10));assert.equal(week.target,2);
 await assert.rejects(read(p,r,'kept',2));await assert.rejects(read(p,sr));await assert.rejects(read(otherPromise,otherResult,'kept',2));await assert.rejects(read(p,r,'broken',-2,B));await assert.rejects(read(p,r,'broken',-2,A,'Asia/Karachi'));
 await db.exec('reset role');
 const malformed=await promise({task_goal:'deadline',task_kind:'one_off',task_id:done.id,deadline_zone:'Asia/Karachi',deadline_clock:'08:00'}),mr=await result(malformed,source);
 const many=await promise({task_goal:'all'}),manyResult=await result(many,-8);
 for(let i=0;i<101;i++){const t=await task('Bounded '+i);await occ(t,-8,'pending',null);}
 await actor(A);
 assert.equal((await read(malformed,mr)).scope_status,'rule_unavailable');assert.deepEqual((await read(malformed,mr)).rows,[]);
 const bounded=await read(many,manyResult);assert.equal(bounded.scope_status,'too_many');assert.deepEqual(bounded.rows,[]);
 // Exclude deliberately added independent fixtures from original ledger comparison.
 await db.exec('reset role');await db.query('delete from promise_results where id in ($1,$2)',[mr,manyResult]);await db.query('delete from promises where id in ($1,$2)',[malformed,many]);
 await db.exec('reset role');assert.deepEqual(await val('select to_jsonb(s) from user_state s where user_id=$1',[A]),state);
 assert.deepEqual(await val('select jsonb_agg(to_jsonb(r) order by id) from promise_results r where user_id=$1',[A]),results);
 assert.deepEqual(await val('select jsonb_agg(to_jsonb(c) order by id) from task_history_corrections c where user_id=$1',[A]),corrections);
 await db.exec('set role anon');await assert.rejects(read(p,r));
 console.log('Saved task promise comparison PASS: immutable result, exact all/selected/deadline/weekly scope, latest personal revision, orphan report, unknown time, owner/refusal and zero state writes.');
}finally{await db.close();}
