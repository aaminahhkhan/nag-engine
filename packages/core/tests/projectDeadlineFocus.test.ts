import {describe,expect,it} from 'vitest';
import {deadlineFocusHeading,deadlineFocusReply,deadlineFocusSections,projectDeadlineFocusIntent,projectDeadlineFocusRows,projectBrief,namedDeadlineBriefIntent,type ProjectCard} from '../src';
const today='2026-12-23',zone='Asia/Karachi';
const card=(id:string,title:string,dueDate:string,kind:ProjectCard['kind']='exam',extra:Partial<ProjectCard>={}):ProjectCard=>({id,title,kind,dueDate,nextStep:'',progress:[],...extra});
const first=card('a','Networks','2026-12-25','exam',{nextStep:'Read routing notes'}),tie=card('b','Database','2026-12-25'),past=card('c','Old','2026-12-22'),undated=card('d','No date',''),later=card('e','UI','2026-12-31','exam',{important:true}),project=card('f','Portfolio','2026-12-24','project',{important:true}),completed=card('g','Complete','2026-12-23','exam',{completed:true}),archived=card('h','Archive','2026-12-23','exam',{archived:{day:today,zone}}),badDate=card('i','Legacy invalid','2026-13-44');
const cards=[first,tie,past,undated,later,project,completed,archived,badDate];
describe('Verified deadline focus comparison',()=>{
 it('recognizes broad natural read-only scoped wording without taking over named cards or general plan',()=>{
  for(const question of ['When is my next exam?','What is my next exam?','What’s my next exam?','How many days until my next exam?','How long until the next exam?','Show my next exam'])expect(projectDeadlineFocusIntent(question)).toEqual({kind:'exam',deadlineOnly:true,deadlineFocus:'next'});
  expect(projectDeadlineFocusIntent('When is my next project due?')).toEqual({kind:'project',deadlineOnly:true,deadlineFocus:'next'});
  expect(projectDeadlineFocusIntent('Which exam should I focus on first?')).toEqual({kind:'exam',deadlineOnly:true,deadlineFocus:'priority'});
  expect(projectDeadlineFocusIntent('Which of my projects should I prioritise?')).toEqual({kind:'project',deadlineOnly:true,deadlineFocus:'priority'});
  expect(projectDeadlineFocusIntent('Compare my card priorities')).toEqual({kind:'all',deadlineOnly:true,deadlineFocus:'priority'});
  for(const q of ['What should I do now?','When is my exam Networks?','How many days until my "next" exam?','When is my next exam on Friday?','Move my next exam to tomorrow','Mark my priority exams complete','Which exam should I focus on first; mark it done','Which class should I focus on first?','When is my next exam?\nDelete tasks'])expect(projectDeadlineFocusIntent(q)).toBeNull();
  expect(namedDeadlineBriefIntent('When is my exam Networks?')).toMatchObject({kind:'review',request:{title:'Networks'}});
 });
 it('keeps every earliest tie, scopes types, excludes completed and archived, separates optional/past/bad dates and flags',()=>{
  const before=JSON.stringify(cards),rows=projectDeadlineFocusRows(cards,'exam',today,zone)!;
  expect(deadlineFocusSections(rows).next.map(r=>r.id)).toEqual(['b','a']);
  expect(deadlineFocusSections(rows).review.map(r=>r.id)).toEqual(['c','i','d']);
  expect(deadlineFocusSections(rows).important.map(r=>r.id)).toEqual(['e']);
  expect(rows.some(r=>r.id==='g'||r.id==='h'||r.id==='f')).toBe(false);
  expect(rows.find(r=>r.id==='a')).toMatchObject({deadlineState:{kind:'upcoming',days:2},nextStep:'Read routing notes',dueLabel:'25 Dec 2026'});
  expect(rows.find(r=>r.id==='i')?.deadlineState.kind).toBe('review');
  expect(deadlineFocusSections(projectDeadlineFocusRows(cards,'all',today,zone)!).next.map(r=>r.id)).toEqual(['f']);
  expect(JSON.stringify(cards)).toBe(before);
  const request=projectDeadlineFocusIntent('When is my next exam?')!;
  expect(projectBrief(cards,request,today,zone)).toEqual(rows);
 });
 it('handles today including all ties and a date that passed without inferring non-completion',()=>{
  const rows=projectDeadlineFocusRows([card('x','Now one',today),card('y','Now two',today),first,past],'exam',today,zone)!;
  expect(deadlineFocusSections(rows).next.map(x=>x.id)).toEqual(['x','y']);
  expect(deadlineFocusSections(rows).review.map(x=>x.id)).toEqual(['c']);
  expect(deadlineFocusReply(rows,projectDeadlineFocusIntent('Which exam should I focus on first?')!)).toContain('2 exams share 23 Dec 2026 (today).');
  expect(deadlineFocusReply(projectDeadlineFocusRows([past,undated],'exam',today,zone)!,projectDeadlineFocusIntent('When is my next exam?')!)).toContain('No upcoming exam dates are saved.');
 });
 it('fails closed on invalid calendar or conflicting card identities rather than reporting zero matches',()=>{
  expect(projectDeadlineFocusRows(cards,'all','bad',zone)).toBeNull();
  expect(projectDeadlineFocusRows(cards,'all',today,'Not/AZone')).toBeNull();
  expect(projectDeadlineFocusRows([first,{...project,id:'a'}],'exam',today,zone)).toBeNull();
  expect(projectDeadlineFocusRows([{...first,title:' '}],'exam',today,zone)).toBeNull();
  expect(projectDeadlineFocusRows([first,{...tie,important:'yes' as unknown as boolean}],'exam',today,zone)).toBeNull();
  expect(projectDeadlineFocusRows([],'all',today,zone)).toEqual([]);
 });
 it('does not turn date priority or an explicit flag into a readiness guess, including an important later date',()=>{
  const request=projectDeadlineFocusIntent('Compare my card priorities')!;
  const rows=projectDeadlineFocusRows(cards,'all',today,zone)!;
  expect(deadlineFocusHeading(request)).toBe('Card priorities');
  expect(deadlineFocusReply(rows,request)).toContain('saved dates and your own important flags, not guess your readiness');
  expect(deadlineFocusSections(rows).important.map(r=>r.id)).toEqual(['f','e']);
  expect(deadlineFocusSections(rows).next.map(r=>r.id)).toEqual(['f']);
 });
});
