import {describe,it,expect} from 'vitest';
import {parseRecentPromiseOverflow,parseOlderActivePromises,parsePromiseArchivePage,promiseArchiveCursor,promiseArchiveFilter,comparePromiseCursor} from '../src/promises/promiseArchive';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(n:number,created_at='2026-12-21T02:00:00.000001+00:00',status='ended')=>({id:id(n),user_id:'owner',text:'Promise '+n,check_type:'vow',weight:1,starts_at:created_at,created_at,ends_at:null,status});
describe('bounded saved promise archive',()=>{
  const before=promiseArchiveCursor(row(40))!;
  it('attests the bounded recent snapshot before using its cursor',()=>{
    const data=Array.from({length:51},(_,i)=>row(60-i));
    const recent=parseRecentPromiseOverflow(data,'owner')!;
    expect(recent.rows).toHaveLength(50);expect(recent.before.id).toBe(id(11));
    expect(parseRecentPromiseOverflow([...data.slice(0,50),{...data[50],user_id:'foreign'}],'owner')).toBeNull();
    expect(parseRecentPromiseOverflow([...data.slice(0,50),data[49]],'owner')).toBeNull();
  });
  it('keeps truly older active promises independently',()=>{
    expect(parseOlderActivePromises([row(1,undefined,'active')],'owner')).toHaveLength(1);
    expect(parseOlderActivePromises([row(1)],'owner')).toBeNull();
    expect(parseOlderActivePromises([{...row(1,undefined,'active'),user_id:'foreign'}],'owner')).toBeNull();
    expect(parseOlderActivePromises(Array.from({length:101},(_,i)=>row(i,undefined,'active')),'owner')).toBeNull();
  });
  it('uses exact time and UUID through tied and sub-millisecond timestamps',()=>{
    expect(promiseArchiveFilter(before)).toContain('id.lt.'+id(40));
    expect(comparePromiseCursor(promiseArchiveCursor(row(99,'2026-12-21T02:00:00.000000Z'))!,before)).toBeLessThan(0);
    const input=Array.from({length:21},(_,i)=>row(39-i));
    const page=parsePromiseArchivePage(input,'owner',before)!;
    expect(page.rows).toHaveLength(20);expect(page.next?.id).toBe(id(20));
    expect(parsePromiseArchivePage([row(19)],'owner',page.next!)?.next).toBeNull();
  });
  it('rejects stale, repeated, unsorted, foreign and malformed results',()=>{
    for(const input of [[row(40)],[row(41)],[row(38),row(39)],[row(39),row(39)],[{...row(39),user_id:'foreign'}],[row(39,undefined,'active')],[{...row(39),created_at:'invalid'}]]){
      expect(parsePromiseArchivePage(input,'owner',before)).toBeNull();
    }
    expect(promiseArchiveFilter({...before,id:'malicious,or(...)'})).toBeNull();
  });
});
