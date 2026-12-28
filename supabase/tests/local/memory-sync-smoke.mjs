import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to a local PGlite installation.');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);

const db = new PGlite();
const A = '00000000-0000-4000-8000-000000000033';
const B = '00000000-0000-4000-8000-000000000034';
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table public.profiles(user_id uuid primary key, timezone text);
    create function auth.uid() returns uuid stable language sql
       as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  await db.query('insert into auth.users values ($1), ($2)', [A,B]);
  await db.query('insert into public.profiles values ($1,$2),($3,$4)',[A,'Asia/Karachi',B,'America/Los_Angeles']);
  await db.exec(await readFile(new URL('../../migrations/20261223065424_private_memory_sync.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../migrations/20261228112154_personal_memory_scope.sql',import.meta.url),'utf8'));
  let currentOwner=A;
  const identify = async (owner) => {
    currentOwner=owner||A;
    await db.exec('reset role; set role authenticated;');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  };
  const read = async (expected=currentOwner) => (await db.query('select public.lifequest_memory_sync_read($1) as result',[expected])).rows[0].result;
  const write = async (action, rev = null, notes = null, expected=currentOwner) =>
    (await db.query('select public.lifequest_memory_sync_write($1, $2, $3, $4::jsonb) as result',
      [expected, action, rev, notes === null ? null : JSON.stringify(notes)])).rows[0].result;
  const marker = { id:'example-note',text:'Review arrays',scope:'study',kind:'commitment',
    useInChat:false,updatedAt:'2026-12-09T00:00:00.000Z', expiresOn:null };
  await db.exec('set role anon');
  await assert.rejects(read, /permission denied/);
  await identify('');
  await assert.rejects(read, /authentication_required/);
  await identify(A);
  await assert.rejects(() => read(B), /account_changed/);
  await assert.rejects(() => write('enable',0,null,B), /account_changed/);
  assert.deepEqual(await read(), { revision:0, enabled:false, notes:[] });
  await assert.rejects(() => write('replace',0,[marker]), /sync_not_enabled/);
  assert.deepEqual(await write('enable',0), { revision:1, enabled:true });
  assert.deepEqual(await read(), { revision:1, enabled:true, notes:[] });
  await assert.rejects(() => write('replace',1,[marker,marker]), /invalid_selection/);
  await assert.rejects(() => write('replace',1,[{...marker,kind:'temporary',expiresOn:'2000-01-01'}]), /invalid_selection/);
  await assert.rejects(() => write('replace',1,[{...marker,updatedAt:'2026-12-35T00:00:00.000Z'}]), /invalid_selection/);
  await assert.rejects(() => write('replace',1,[{...marker,useInChat:'false'}]), /invalid_selection/);
  assert.deepEqual(await read(), { revision:1, enabled:true, notes:[] });
  assert.deepEqual(await write('replace',1,[{...marker, ownerId:B, transcript:'not for storage'}]),
    { revision:2, enabled:true });
  assert.deepEqual(await read(), { revision:2, enabled:true, notes:[marker] });
  await assert.rejects(() => db.query('select * from lifequest_private.memory_sync'), /permission denied/);

  await identify(B);
  await assert.rejects(() => write('replace',2,[marker],A), /account_changed/);
  await assert.rejects(() => write('disable',null,null,A), /account_changed/);
  assert.deepEqual(await read(), { revision:0, enabled:false, notes:[] });
  assert.deepEqual(await write('disable'), { revision:1, enabled:false });
  await identify(A);
  assert.deepEqual(await read(), { revision:2, enabled:true, notes:[marker] });
  assert.deepEqual(await write('replace',2,[]), { revision:3, enabled:true });
  await assert.rejects(() => write('replace',2,[marker]), /stale_review/);
  assert.deepEqual(await read(), { revision:3, enabled:true, notes:[] });
  await write('replace',3,[marker]);
  assert.deepEqual(await write('disable'), { revision:5, enabled:false });
  await db.exec('reset role');
  const profileDay=(await db.query('select lifequest_private.memory_sync_day($1)::text as actual, (now() at time zone $2)::date::text as expected',[A,'Asia/Karachi'])).rows[0];
  assert.equal(profileDay.actual,profileDay.expected);
  assert.deepEqual((await db.query('select notes from lifequest_private.memory_sync where owner_id = $1',[A])).rows[0].notes,[]);
  // Seed a synthetic expired row at the storage boundary to model time passing.
  await db.query('update lifequest_private.memory_sync set enabled = true, notes = $2::jsonb where owner_id = $1',
    [A, JSON.stringify([{...marker,kind:'temporary',expiresOn:'2000-01-01'}])]);
  await identify(A);
  assert.deepEqual(await read(), { revision:6, enabled:true, notes:[] });
  await db.exec('reset role');
  assert.deepEqual((await db.query('select notes from lifequest_private.memory_sync where owner_id=$1',[A])).rows[0].notes,[]);
  await identify(A);await write('disable');
  assert.deepEqual(await write('enable',7), { revision:8, enabled:true });
  await assert.rejects(() => write('replace',4,[marker]), /stale_review/);
  assert.deepEqual(await read(), { revision:8, enabled:true, notes:[] });
  const personal={...marker,id:'personal-note',scope:'personal',text:'Enjoy quiet puzzle games',kind:'preference'};
  await assert.rejects(()=>write('replace',8,[{...personal,plannerRestMinutes:15}]),/invalid_selection/);
  await assert.rejects(()=>write('replace',8,[{...personal,scope:'unknown'}]),/invalid_selection/);
  assert.deepEqual(await read(),{revision:8,enabled:true,notes:[]});
  assert.deepEqual(await write('replace',8,[personal]),{revision:9,enabled:true});
  assert.deepEqual(await read(),{revision:9,enabled:true,notes:[personal]});
  await identify(B);assert.deepEqual(await read(),{revision:1,enabled:false,notes:[]});
  await assert.rejects(()=>read(A),/account_changed/);
  await identify(A);
  assert.deepEqual(await write('disable'),{revision:10,enabled:false});
  assert.deepEqual(await read(),{revision:10,enabled:false,notes:[]});
  await db.exec('reset role');
  await db.query('delete from auth.users where id = $1', [A]);
  assert.equal((await db.query('select count(*)::int as n from lifequest_private.memory_sync where owner_id = $1',[A])).rows[0].n,0);
  console.log('Memory sync database checks passed: defaults, authentication, isolation, validation, stale writes, revocation, expiry, account deletion.');
} finally {
  await db.close();
}
