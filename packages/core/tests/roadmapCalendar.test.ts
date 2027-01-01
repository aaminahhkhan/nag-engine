import {describe,expect,it} from 'vitest';
import {agendaTimeline,currentRoadmapTimelineEntry,filterAgendaTimeline,projectHorizon,projectHorizonIntent,monthPlanDays,weeklyOverview,outstandingDaySections,dayWorkload,weeklyPlanCopy,savedRoadmapDates,type ProjectCard,type LearningStep} from '../src';
const today='2026-12-23',near='2026-12-24',far='2027-01-05',zone='Asia/Karachi';
const step=(id:string,title:string,targetDate?:string,prerequisites:string[]=[],completedOn?:string):LearningStep=>({id,title,kind:'lesson',minutes:35,prerequisites,...(targetDate?{targetDate}:{}),...(completedOn?{completedOn}:{})});
const card:ProjectCard={id:'teaching',title:'Grade 10 test',kind:'project',dueDate:'2027-01-20',nextStep:'Write questions',progress:[],learningPath:[
 step('scope','Choose scope',today,[],today),step('questions','Write questions',near,['scope']),step('answer','Check answer key',far,['questions']),step('copy','Prepare copies',far,['answer']),step('later','Unscheduled review'),step('old','Past target','2026-12-22')
]};
const scope=(text:string)=>projectHorizonIntent(text,today)!;
describe('same saved open roadmap dates across planner surfaces',()=>{
 it('projects open advisory targets into bounded card calendar and X scopes and never invents a booked time',()=>{
  const bytes=JSON.stringify(card);
  expect(projectHorizonIntent('Add learning targets next month',today)).toBeNull();
  const all=projectHorizon([card],scope('Show all card dates next 30 days'),today,zone)!;
  expect(all.targets).toBe(3);expect(all.deadlines).toBe(1);expect(all.studySessions).toBe(0);
  const targets=all.days.flatMap(d=>d.entries).filter(e=>e.type==='target');
  expect(targets.map(e=>e.target.stepId)).toEqual(['questions','answer','copy']);
  expect(targets.map(e=>e.target.waiting)).toEqual([false,true,true]);
  expect(projectHorizon([card],scope('Show my roadmap targets next month'),today,zone)?.targets).toBe(2);
  expect(projectHorizon([card],scope('Show my project milestones next 30 days'),today,zone)?.targets).toBe(3);
  expect(projectHorizon([card],scope('Show study and deadlines next 30 days'),today,zone)?.days.flatMap(d=>d.entries).some(e=>e.type==='target')).toBe(false);
  expect(savedRoadmapDates([card],today,far)?.map(x=>x.stepId)).toEqual(['answer','copy']);
  expect(savedRoadmapDates([card],today,'2026-12-22')?.map(x=>x.stepId)).toEqual(['old']);
  expect(JSON.stringify(card)).toBe(bytes);
 });
 it('keeps targets out of the booked-work totals and exports only their explicit advisory labels',()=>{
  const rows=agendaTimeline([], [card], [],today,zone);
  const targets=filterAgendaTimeline(rows,'roadmap').visible;
  expect(targets.map(r=>r.roadmap?.stepId)).toEqual(['questions','answer','copy']);
  for(const r of targets){expect(r.status).toBe('info');expect(r.time).toBeNull();expect(r.duration).toBeUndefined();expect(r.taskId).toBeUndefined();expect(r.studyRef).toBeUndefined();expect(r.detail).toContain('No time reserved');expect(currentRoadmapTimelineEntry([card],r,today)).toBe(true);}
  const week=weeklyOverview([], [card], [],today,zone),day=week.find(d=>d.day===near)!;
  expect(day.roadmapTargets).toBe(1);expect(day.openTasks).toBe(0);expect(day.studyMinutes).toBe(0);
  expect(outstandingDaySections(day).work).toEqual([]);expect(outstandingDaySections(day).roadmapTargets).toHaveLength(1);expect(dayWorkload(day)).toEqual({day:near,taskMinutes:0,studyMinutes:0,unknownCount:0,openCount:0});
  expect(weeklyPlanCopy(week,zone,{day:near,includeProtected:false})?.text).toContain('Roadmap target: Write questions · Personal target · no time reserved · Grade 10 test');
  const month=monthPlanDays(today,zone,[],[],[card],[])!;
  expect(month.find(d=>d.day===near)).toMatchObject({targets:1,study:0,tasks:0,deadlines:0});
  expect(month.find(d=>d.day===far)).toMatchObject({targets:2,study:0,tasks:0,deadlines:0});
 });
 it('refuses changed exact sources, excludes archived/completed paths, and withholds ambiguous source navigation',()=>{
  const nearRow=agendaTimeline([], [card], [],today,zone).find(r=>r.source==='roadmap'&&r.day===near)!;
  const changed={...card,learningPath:card.learningPath!.map(s=>s.id==='questions'?{...s,targetDate:'2026-12-25'}:s)};
  expect(currentRoadmapTimelineEntry([changed],nearRow,today)).toBe(false);
  expect(savedRoadmapDates([{...card,completed:true}],today,near)).toEqual([]);
  expect(savedRoadmapDates([{...card,archived:{day:today,zone}}],today,near)).toEqual([]);
  const identical={...card,id:'other'};
  expect(savedRoadmapDates([card,identical],today,near)?.map(r=>r.canOpen)).toEqual([false,false]);
  expect(savedRoadmapDates([card,{...identical,dueDate:'2027-01-21'}],today,near)?.map(r=>r.canOpen)).toEqual([true,true]);
  expect(savedRoadmapDates([card,{...card}],today,near)).toBeNull();
  expect(projectHorizon([card,{...card}],scope('Show all card dates next 30 days'),today,zone)).toBeNull();
  expect(savedRoadmapDates([{...card,learningPath:[step('broken','Broken',near,['unknown'])]}],today,near)).toBeNull();
 });
});
