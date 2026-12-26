import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000611',B='00000000-0000-4000-8000-000000000612';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const call=async(action,owner=A)=>val("select x_rewards_action($1,null,$2)",[action,owner]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.query("update profiles set timezone='UTC' where user_id in ($1,$2)",[A,B]);
 await actor(A);const before=(await db.query('select xp_total,coins,trust from user_state where user_id=$1',[A])).rows[0];
 assert.equal((await call('view')).gift_photo_pieces,0);
 assert.equal((await call('gift')).gift_day,1);
 let total=10,pieces=0,pages=0;
 const amounts=[10,10,10,15,15,15,40];
 // Move the fixture's saved last date back one day (or an extended absence)
 // to exercise the real next-day canonical transition. No production clock.
 for(let i=2;i<=43;i++){
  const expected=1+(i-1)%7;
  await db.exec('reset role');await db.query("update x_rewards set last_gift_date=(statement_timestamp() at time zone 'UTC')::date-$2::integer where user_id=$1",[A,expected===5?8:1]);await actor(A);
  const preview=await call('view');assert.equal(preview.gift_day,expected);assert.equal(preview.gift_photo_pieces,pieces);assert.equal(preview.gift_note_pages,pages);
  if(expected===5)pieces=Math.min(3,pieces+1);
  if(expected===7)pages=Math.min(5,pages+1);
  // Legacy client claim still earns via the same protected row trigger.
  if(i===5)assert.equal((await val("select x_rewards_action('gift',null)")).outcome,'gift_claimed');
  else assert.equal((await call('gift')).outcome,'gift_claimed');
  total+=amounts[expected-1];
  const repeat=await call('gift');assert.equal(repeat.outcome,'already_claimed');assert.equal(repeat.gift_photo_pieces,pieces);assert.equal(repeat.gift_note_pages,pages);
  assert.equal(repeat.coins,before.coins+total);
 }
 assert.equal(pieces,3);assert.equal(pages,5);
 assert.equal(await val("select count(*) from coin_ledger where reason='x_daily_gift' and user_id=$1",[A]),43);
 assert.equal(await val("select gift_photo_pieces from x_rewards where user_id=$1",[A]),3);
 await assert.rejects(db.query("update x_rewards set gift_photo_pieces=0 where user_id=$1",[A]),/permission denied/);
 await assert.rejects(call('view',B),/account_changed/);
 await actor(B);assert.equal((await call('view',B)).gift_photo_pieces,0);assert.equal((await call('view',B)).gift_note_pages,0);assert.equal((await db.query('select gift_photo_pieces from x_rewards where user_id=$1',[A])).rows.length,0);
 await db.exec('reset role');const after=(await db.query('select xp_total,coins,trust from user_state where user_id=$1',[A])).rows[0];
 assert.deepEqual(after,{...before,coins:before.coins+total});
 console.log('Gift photo and note collection PASS: real fifth and seventh steps across six cycles, legacy claim, long gap, replay, capped collection, exact original Coins and owner isolation.');
}finally{await db.close();}
