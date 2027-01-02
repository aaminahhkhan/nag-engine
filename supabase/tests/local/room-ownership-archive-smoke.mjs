import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000391',B='00000000-0000-4000-8000-000000000392';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);


 await db.exec("insert into x_rewards(user_id,owned,outfit_owned,equipped_outfit,gift_day) select user_id,array['lamp'],array['starter_coat','moonlit_vest'],'moonlit_vest',3 from user_state");
 await db.query("update x_rewards set owned=array['plant'] where user_id=$1",[B]);
 await actor(A);
 const rows=(await db.query('select * from x_rewards')).rows;
 assert.equal(rows.length,1);assert.equal(rows[0].user_id,A);assert.deepEqual(rows[0].owned,['lamp']);assert.equal(rows[0].equipped_outfit,'moonlit_vest');
 assert.equal((await db.query('select * from x_rewards where user_id=$1',[B])).rows.length,0);
 for(const sql of ["update x_rewards set owned=array['books']","delete from x_rewards","insert into x_rewards(user_id) values(auth.uid())"])await assert.rejects(db.query(sql),/permission denied/i);
 await actor(B);
 assert.deepEqual(await val('select owned from x_rewards'),['plant']);
 await db.exec('reset role;set role anon');
 await assert.rejects(db.query('select * from x_rewards'),/permission denied/i);
 console.log('Room ownership archive PASS: own read, no mutation privileges, no cross-account rows or anonymous read.');
}finally{await db.close();}
