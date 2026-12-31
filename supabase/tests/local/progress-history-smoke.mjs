import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000631',B='00000000-0000-4000-8000-000000000632';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const read=(owner,zone,day,window)=>val('select progress_history_snapshot($1,$2,$3::date,$4)',[owner,zone,day,window]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 await db.query("update profiles set timezone='Asia/Karachi' where user_id in ($1,$2)",[A,B]);
 const day=await val("select (now() at time zone 'Asia/Karachi')::date::text"),yesterday=await val("select ((now() at time zone 'Asia/Karachi')::date-1)::text"),old=await val("select ((now() at time zone 'Asia/Karachi')::date-8)::text"),future=await val("select ((now() at time zone 'Asia/Karachi')::date+1)::text");
 const insert=async(owner,title,date,status,xp,coins,archived=false)=>{
  const id=await val("insert into tasks(user_id,title,kind,archived_at) values($1,$2,'one_off',case when $3::boolean then now() else null end) returning id",[owner,title,archived]);
  await db.query('insert into task_occurrences(user_id,task_id,occurrence_date,status,xp_awarded,coins_awarded) values($1,$2,$3,$4,$5,$6)',[owner,id,date,status,xp,coins]);
 };
 await insert(A,'private done',yesterday,'done',12,2,true);await insert(A,'private pending',yesterday,'pending',0,0);await insert(A,'private skipped',day,'skipped',0,0);
 await insert(A,'older',old,'done',4,1);await insert(A,'future',future,'pending',0,0);await insert(B,'other private',yesterday,'done',90,10);
 await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2,2,1,false)",[A,yesterday]);
 await db.query("insert into coin_ledger(id,user_id,delta,reason,created_at) select ('00000000-0000-4000-8000-'||lpad((1000-n)::text,12,'0'))::uuid,$1,10,'x_daily_gift',now()-interval '1 minute'-(n/15)*interval '1 microsecond' from generate_series(0,46) n",[A]);
 await db.query("insert into coin_ledger(user_id,delta,reason) values($1,2,'task_completed')",[B]);
 const state=async()=>val("select jsonb_build_object('occurrences',(select jsonb_agg(to_jsonb(o) order by id) from task_occurrences o),'wallet',(select jsonb_agg(to_jsonb(u) order by user_id) from user_state u),'events',(select count(*) from events),'closures',(select count(*) from day_closures),'ledger',(select jsonb_agg(to_jsonb(c) order by id) from coin_ledger c))");
 const before=await state();
 await actor(A);const seven=await read(A,'Asia/Karachi',day,7);
 assert.equal(seven.days.length,7);assert.equal(seven.owner_id,A);assert.equal(seven.days.at(-1).day,day);
 assert.deepEqual(seven.days.at(-2),{day:yesterday,closed:true,done:1,pending:1,skipped:0,task_xp:12,task_coins:2});
 assert.deepEqual(seven.days.at(-1),{day,closed:false,done:0,pending:0,skipped:1,task_xp:0,task_coins:0});
 assert.equal(seven.days.some(r=>r.day===old||r.day===future),false);assert.equal(JSON.stringify(seven).includes('private'),false);
 // Match the actual PostgREST predicates. Cast timestamptz to text
 // only in this SQL harness to preserve all six source digits in JS.
 const columns='select id,user_id,delta,reason,created_at::text from coin_ledger where user_id=$1';
 const order=' order by coin_ledger.created_at desc,coin_ledger.id desc limit 11';
 const first=(await db.query(columns+order,[A])).rows;
 assert.equal(first.length,11);assert.ok(first.every(r=>r.user_id===A&&r.delta===10));
 let page=first;const all=[];
 while(true){
  all.push(...page.slice(0,10));if(page.length<=10)break;
  const last=page[9];
  page=(await db.query(columns+' and (created_at<$2::timestamptz or (created_at=$2::timestamptz and id<$3::uuid))'+order,[A,last.created_at,last.id])).rows;
 }
 assert.deepEqual(all.map(r=>r.id),Array.from({length:47},(_,i)=>'00000000-0000-4000-8000-'+String(1000-i).padStart(12,'0')));
 assert.equal(new Set(all.map(r=>r.created_at)).size,4);
 const anchor=first[0],anchored=(await db.query(columns+' and (created_at<$2::timestamptz or (created_at=$2::timestamptz and id<=$3::uuid))'+order,[A,anchor.created_at,anchor.id])).rows;
 assert.deepEqual(anchored,first);
 assert.equal((await db.query(columns+' and (created_at<$2::timestamptz or (created_at=$2::timestamptz and id<$3::uuid))'+order,[B,anchor.created_at,anchor.id])).rows.length,0);
 assert.match(await val("select indexdef from pg_indexes where indexname='coin_ledger_owner_recent_idx'"),/user_id, created_at DESC, id DESC/);
 assert.equal((await db.query('select id from coin_ledger where user_id=$1',[B])).rows.length,0);
 await assert.rejects(db.query("insert into coin_ledger(user_id,delta,reason) values($1,500,'fake')",[A]),/permission denied/);
 const month=await read(A,'Asia/Karachi',day,30);assert.equal(month.days.length,30);assert.equal(month.days.find(r=>r.day===old).done,1);
 await assert.rejects(read(B,'Asia/Karachi',day,7),/account_changed/);
 await assert.rejects(read(A,'UTC',day,7),/calendar_changed/);
 await assert.rejects(read(A,'Asia/Karachi',yesterday,7),/calendar_changed/);
 await assert.rejects(read(A,'Asia/Karachi',day,365),/invalid_progress_window/);
 await actor(B);assert.equal((await read(B,'Asia/Karachi',day,7)).days.at(-2).task_xp,90);assert.equal((await db.query('select id from coin_ledger where user_id=$1',[A])).rows.length,0);
 await db.exec('reset role');assert.deepEqual(await state(),before);
 await db.exec('set role anon');await assert.rejects(read(A,'Asia/Karachi',day,7),/permission denied/);
 console.log('Progress history PASS: bounded dates, exact owner/calendar, archived status and task credits, empty history, other-account isolation, no names or writes; all 47 exact wallet receipts across timestamp ties and microsecond boundaries, anchored first page, receipt index, RLS and direct write refusal.');
}finally{await db.close();}
