import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000391',B='00000000-0000-4000-8000-000000000392';
const rows=async(sql,params=[]) => (await db.query(sql,params)).rows;
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await actor(A);
 assert.equal((await rows("update profiles set display_name='Nora' where user_id=$1 returning user_id",[A])).length,1);
 // Same owner's other device commits preferences before this device's name-only write.
 assert.equal((await rows("update profiles set nags_enabled=false,intensity=1,quiet_hours_start='22:00',quiet_hours_end='07:00',prayer_location=$2::jsonb where user_id=$1 returning user_id",[A,JSON.stringify({enabled:false,method:1,school:1})])).length,1);
 assert.equal((await rows("update profiles set display_name='Edited' where user_id=$1 and timezone='UTC' and display_name='Nora' returning user_id",[A])).length,1);
 const read=async()=> (await rows("select display_name,nags_enabled,intensity,quiet_hours_start::text,quiet_hours_end::text,prayer_location from profiles where user_id=$1",[A]))[0];
 assert.deepEqual(await read(),{display_name:'Edited',nags_enabled:false,intensity:1,quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00',prayer_location:{enabled:false,method:1,school:1}});
 assert.equal((await rows("update profiles set display_name='Stale' where user_id=$1 and timezone='UTC' and display_name='Nora' returning user_id",[A])).length,0);
 assert.equal((await rows("update profiles set quiet_hours_start='21:00',quiet_hours_end='07:00' where user_id=$1 and timezone='UTC' and quiet_hours_start='22:00' and quiet_hours_end='08:00' returning user_id",[A])).length,0);
 assert.equal((await rows("update profiles set prayer_location=$2::jsonb where user_id=$1 and timezone='UTC' and prayer_location is null returning user_id",[A,JSON.stringify({enabled:true,method:1,school:1})])).length,0);
 await actor(B);
 assert.equal((await rows("update profiles set display_name='Foreign' where user_id=$1 and display_name='Edited' returning user_id",[A])).length,0);
 await actor(A);assert.equal((await read()).display_name,'Edited');assert.equal((await read()).nags_enabled,false);
 console.log('Profile settings conditional update PASS: untouched preferences survive, stale name/quiet pair/prayer JSON produce no row, RLS refuses foreign owner.');
}finally{await db.close();}
