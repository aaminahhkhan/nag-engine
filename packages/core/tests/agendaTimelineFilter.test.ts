import {describe,it,expect} from 'vitest';
import {filterAgendaTimeline,timelineSources,type TimelineEntry} from '../src/planner/agendaTimeline';
const rows=timelineSources.map((source,i):TimelineEntry=>({key:'row-'+i,source,title:source,detail:'',day:'2026-12-24',time:'08:00',status:source==='check-in'||source==='roadmap'?'info':i===0?'done':'pending'}));
describe('timeline source projection',()=>{
 it('defaults to all canonical rows without changing order or identity',()=>{
  const view=filterAgendaTimeline(rows,'all');
  expect(view.visible).toEqual(rows);expect(view.visible).not.toBe(rows);expect(view.visible[0]).toBe(rows[0]);
  expect(view.counts).toEqual({all:8,task:1,study:1,deadline:1,'check-in':1,roadmap:1,personal:1,prayer:1,'private-reminder':1});
 });
 it('filters each source independently, with totals derived from the supplied date scope',()=>{
  for(const source of timelineSources)expect(filterAgendaTimeline(rows,source).visible).toEqual(rows.filter(r=>r.source===source));
  const dateRows=rows.filter(r=>r.source==='study'||r.source==='task');
  expect(filterAgendaTimeline(dateRows,'private-reminder')).toEqual({visible:[],counts:{all:2,task:1,study:1,deadline:0,'check-in':0,roadmap:0,personal:0,prayer:0,'private-reminder':0}});
  expect(filterAgendaTimeline([],'study').counts.all).toBe(0);
 });
 it('preserves distinct canonical identity and all statuses for a source',()=>{
  const two=[rows[0],{...rows[0],key:'other',status:'skipped' as const}];
  expect(filterAgendaTimeline(two,'task').visible).toEqual(two);
  expect(two[0].status).toBe('done');
 });
});
