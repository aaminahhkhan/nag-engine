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

 await actor(A);
 const initialCoins=await val('select count(*)::int from coin_ledger where user_id=$1',[A]),initialTrust=await val('select count(*)::int from trust_ledger where user_id=$1',[A]);
 const equip=async(title,expected=null)=>(await db.query('select equip_lifequest_title($1,$2) as r',[title,expected])).rows[0].r;
 assert.equal((await equip('steady_steps')).outcome,'locked');
 const equipCharacter=async(character,expected=null,owner=A)=>(await db.query('select equip_lifequest_character($1,$2,$3) as r',[character,expected,owner])).rows[0].r;
 assert.equal((await equipCharacter('violet_traveler')).outcome,'locked');
 await assert.rejects(equipCharacter('moon_traveler',null,B),/account_changed/);
 await assert.rejects(db.query('select equip_lifequest_title($1,$2,$3)',['steady_steps',null,B]),/account_changed/);
 await assert.rejects(db.query('update user_state set equipped_character=$1 where user_id=$2',['moon_traveler',A]),/permission denied/i);

 await assert.rejects(db.query("update user_state set title_level_reached=25 where user_id=$1",[A]),/permission denied/i);
 await db.exec('reset role');
 await db.query('update user_state set level=5 where user_id=$1',[A]);
 await actor(A);
 assert.equal((await equip('steady_steps')).outcome,'equipped');
 assert.equal((await equipCharacter('violet_traveler')).equipped_character,'violet_traveler');
 assert.equal((await equipCharacter('violet_traveler')).outcome,'equipped');
 assert.equal((await equipCharacter('unknown','violet_traveler')).outcome,'locked');
 assert.equal((await equipCharacter('moon_traveler')).outcome,'changed');
 assert.equal((await equipCharacter('moon_traveler','violet_traveler')).equipped_character,'moon_traveler');

 assert.equal((await equip('steady_steps')).outcome,'equipped');
 assert.equal((await equip('own_rhythm','steady_steps')).outcome,'locked');
 await db.exec('reset role');
 await db.query('update user_state set level=20 where user_id=$1',[A]);
 await actor(A);
 assert.equal((await equip('own_rhythm','steady_steps')).equipped_title,'own_rhythm');
 assert.equal((await equip(null,'steady_steps')).outcome,'changed');
 await db.exec('reset role');
 await db.query('update user_state set level=2 where user_id=$1',[A]);
 await actor(A);
 assert.equal(await val('select title_level_reached from user_state where user_id=$1',[A]),20);
 assert.equal(await val('select equipped_character from user_state where user_id=$1',[A]),'moon_traveler');
 assert.equal((await equipCharacter(null,'moon_traveler')).equipped_character,null);
 assert.equal((await equipCharacter('violet_traveler')).outcome,'equipped');

 assert.equal((await equip(null,'own_rhythm')).outcome,'equipped');
 assert.equal((await equip('quiet_resolve')).equipped_title,'quiet_resolve');
 assert.equal(await val('select count(*)::int from coin_ledger where user_id=$1',[A]),initialCoins);
 assert.equal(await val('select count(*)::int from trust_ledger where user_id=$1',[A]),initialTrust);
 await actor(B);
 assert.equal((await equip('quiet_resolve')).outcome,'locked');
 await assert.rejects(equipCharacter(null,'violet_traveler',A),/account_changed/);
 assert.equal((await equipCharacter('violet_traveler',null,B)).outcome,'locked');
 assert.equal((await db.query('select equipped_character from user_state where user_id=$1',[A])).rows.length,0);

 assert.equal((await db.query('select equipped_title from user_state where user_id=$1',[A])).rows.length,0);
 // Exercise a pre-cutover task reward crossing level five, then undo the historical award after switching modes.
 await db.exec('reset role');
 await db.exec("update config set value=to_jsonb('legacy_capped'::text) where key='task_earning_model'");
 await db.query("update user_state set level=4,xp_total=(select ((value #>> '{}')::int*16)-1 from config where key='level_xp_base') where user_id=$1",[B]);
 await db.query("insert into xp_ledger(user_id,delta,reason) select $1,((value #>> '{}')::int*16)-1,'qa_fixture' from config where key='level_xp_base'",[B]);
 await actor(B);
 const day=await val("select (public._now() at time zone 'UTC')::date::text");
 const task=(await db.query("select * from create_task('Title milestone task','one_off',2::smallint,false,null,10,null,$1::date)",[day])).rows[0];
 await val("select complete_occurrence($1,gen_random_uuid())",[task.occurrence_id]);
 assert.equal(await val('select level from user_state where user_id=$1',[B]),5);
 assert.equal((await equip('steady_steps')).outcome,'equipped');
 await db.exec("reset role;update config set value=to_jsonb('focus'::text) where key='task_earning_model'");await actor(B);
 await val("select uncomplete_occurrence($1,gen_random_uuid())",[task.occurrence_id]);
 assert.equal(await val('select level from user_state where user_id=$1',[B]),4);
 assert.equal(await val('select title_level_reached from user_state where user_id=$1',[B]),5);
 assert.equal(await val('select equipped_title from user_state where user_id=$1',[B]),'steady_steps');
 await db.exec('reset role;set role anon');
 await assert.rejects(db.query("select equip_lifequest_title('steady_steps',null)"),/permission denied/i);
 await assert.rejects(db.query("select equip_lifequest_character('violet_traveler',null,$1)",[A]),/permission denied/i);
 console.log('Earned titles and characters PASS: exact unlocks, stale selection, retry, durable level history, no wallet/trust effect, owner isolation.');
}finally{await db.close();}
