import { describe, expect, it } from 'vitest';
import { proposeLifeDay, type LifeItem } from '../src/planner/lifeDay';
const date = (h:number,m=0) => new Date(Date.UTC(2026,11,9,h,m)).toISOString();
const item = (id:string, domain:LifeItem['domain'], durationMinutes:number, priority:LifeItem['priority']=3):LifeItem =>
 ({id,title:id,domain,durationMinutes,priority,flexibility:'flexible'});
describe('whole-life daily proposal',()=>{
 it('keeps classes fixed and fits study without overlaps',()=>{
   const plan=proposeLifeDay([
    {...item('class','study',120),flexibility:'fixed',startAt:date(9)},
    item('exam-prep','exam',60,5),item('lunch','food',30,4)
   ],date(8),date(15));
   expect(plan.slots).toHaveLength(3);
   expect(plan.slots.find(x=>x.id==='class')?.startAt).toBe(date(9));
   expect(plan.requiresApproval).toBe(true);
   for(let i=1;i<plan.slots.length;i++)
     expect(Date.parse(plan.slots[i].startAt)).toBeGreaterThanOrEqual(Date.parse(plan.slots[i-1].endAt));
 });
 it('does not force overflow tasks into a full day',()=>{
   const plan=proposeLifeDay([item('work','work',120)],date(9),date(10));
   expect(plan.unscheduled).toEqual(['work']);
 });
 it('reports overlapping fixed commitments instead of moving them',()=>{
   const plan=proposeLifeDay([
    {...item('a','work',60),flexibility:'fixed',startAt:date(9)},
    {...item('b','supplement',10),flexibility:'fixed',startAt:date(9,30)}
   ],date(8),date(12));
   expect(plan.conflicts).toHaveLength(1);
   expect(plan.slots.find(x=>x.id==='b')?.startAt).toBe(date(9,30));
 });
 it('does not schedule completed items',()=>{
   expect(proposeLifeDay([{...item('done','learning',20),completed:true}],date(8),date(10)).slots).toEqual([]);
 });
 it('rejects duplicate ids',()=>{
   expect(()=>proposeLifeDay([item('a','work',20),item('a','work',20)],date(8),date(10))).toThrow();
 });
});

describe('integration acceptance cases', () => {
 it('does not use free time beyond the requested window before an outside commitment', () => {
   const plan = proposeLifeDay([
     {...item('later','work',60), flexibility:'fixed', startAt:date(18)},
     item('study','study',90)
   ], date(9), date(10));
   expect(plan.unscheduled).toEqual(['study']);
   expect(plan.slots.find(slot => slot.id === 'study')).toBeUndefined();
 });
 it('detects overlapping commitments nested inside a longer class', () => {
   const plan = proposeLifeDay([
     {...item('class','study',180), flexibility:'fixed', startAt:date(9)},
     {...item('breakfast','food',10), flexibility:'fixed', startAt:date(9,30)},
     {...item('work','work',20), flexibility:'fixed', startAt:date(10)}
   ], date(8), date(13));
   expect(plan.conflicts).toHaveLength(2);
 });
});
