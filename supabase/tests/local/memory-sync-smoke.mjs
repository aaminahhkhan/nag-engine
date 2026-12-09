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
    create function auth.uid() returns uuid stable language sql
       as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  await db.query('insert into auth.users values ($1), ($2)', [A,B]);
  await db.exec(await readFile(new URL('../../proposals/lifequest_memory_sync.sql',import.meta.url),'utf8'));
  const identify = async (owner) => {
    await db.exec('reset role; set role authenticated;');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
  };
  const read = async () => (await db.query('select public.lifequest_memory_sync_read() as result')).rows[0].result;
  const write = async (action, rev = null, notes = null) =>
    (await db.query('select public.lifequest_memory_sync_write($1, $2, $3::jsonb) as result',
      [action, rev, notes === null ? null : JSON.stringify(notes)])).rows[0].result;
  const marker = { id:'example-note',text:'Review arrays',scope:'study',kind:'commitment',
    useInChat:false,updatedAt:'2026-12-09T00:00:00.000Z', expiresOn:null };
  await db.exec('set role anon');
  await assert.rejects(read, /permission denied/);
  await identify('');
  await assert.rejects(read, /authentication_required/);
  await identify(A);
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
  assert.deepEqual((await db.query('select notes from lifequest_private.memory_sync where owner_id = $1',[A])).rows[0].notes,[]);
  // Seed a synthetic expired row at the storage boundary to model time passing.
  await db.query('update lifequest_private.memory_sync set enabled = true, notes = $2::jsonb where owner_id = $1',
    [A, JSON.stringify([{...marker,kind:'temporary',expiresOn:'2000-01-01'}])]);
  await identify(A);
  assert.deepEqual(await read(), { revision:5, enabled:true, notes:[] });
  await write('disable');
  assert.deepEqual(await write('enable',6), { revision:7, enabled:true });
  await assert.rejects(() => write('replace',4,[marker]), /stale_review/);
  assert.deepEqual(await read(), { revision:7, enabled:true, notes:[] });
  await db.exec('reset role');
  await db.query('delete from auth.users where id = $1', [A]);
  assert.equal((await db.query('select count(*)::int as n from lifequest_private.memory_sync where owner_id = $1',[A])).rows[0].n,0);
  console.log('Memory sync database checks passed: defaults, authentication, isolation, validation, stale writes, revocation, expiry, account deletion.');
} finally {
  await db.close();
}
