import {describe,it,expect} from 'vitest';
import {AccountEventQueues,accountEventKey,type QueueStorage,type QueuedEvent} from '../src';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const event=(id:string,title:string):QueuedEvent=>({client_event_id:id,type:'task_created',payload:{title},screen:'chat',occurred_at:'2026-12-23T00:00:00Z'});
const E1='00000000-0000-4000-8000-000000000073',E2='00000000-0000-4000-8000-000000000074';
describe('account-scoped event queues',()=>{
  it('keeps offline A events out of B, retains legacy bytes and replays A only after return',async()=>{
    const values=new Map([['@lifequest/event_queue','unowned legacy bytes']]);
    const storage:QueueStorage={getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value)}};
    let owner=A,online=false;
    const received:Array<[string,string]>=[];
    const send=async(subject:string,e:QueuedEvent)=>{if(!online||owner!==subject)throw new Error('not signed in');received.push([subject,e.client_event_id]);return{logged:true};};
    let queues=new AccountEventQueues(storage,send);
    await queues.forOwner(A).enqueue(event(E1,'Private A'));
    expect((await queues.forOwner(A).flush()).failed).toBe(1);
    owner=B;online=true;
    queues=new AccountEventQueues(storage,send);
    await queues.forOwner(B).enqueue(event(E2,'Private B'));
    await queues.forOwner(B).flush();
    expect(received).toEqual([[B,E2]]);
    expect((await queues.forOwner(A).getQueue())[0].client_event_id).toBe(E1);
    expect((await queues.forOwner(A).flush()).failed).toBe(1);
    owner=A;
    await queues.forOwner(A).flush();
    expect(received).toEqual([[B,E2],[A,E1]]);
    expect(values.get('@lifequest/event_queue')).toBe('unowned legacy bytes');
    expect(queues.forOwner(A)).toBe(queues.forOwner(A));
    expect(()=>queues.forOwner('')).toThrow();
  });
  it('does not overwrite an unreadable owner-specific queue',async()=>{
    const values=new Map([[accountEventKey(A),'{damaged']]);
    const storage:QueueStorage={getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value)}};
    const queue=new AccountEventQueues(storage,async()=>({logged:true})).forOwner(A);
    await expect(queue.enqueue(event(E1,'Private'))).rejects.toThrow();
    await expect(queue.flush()).rejects.toThrow();
    expect(values.get(accountEventKey(A))).toBe('{damaged');
  });
});
