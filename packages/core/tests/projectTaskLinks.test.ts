import {describe,it,expect} from 'vitest';
import {applyProjectTaskLinkChange,inspectProjectCardDocument,projectTaskCandidateStillMatches,projectTaskLinkFromRow,projectTaskLinkQuery,projectBriefIntent,projectBrief,projectCardsForAgendaTask,readProjectTaskLinks,validProjectTaskLinks,type ProjectCard,type SavedTaskRow} from '../src';
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',today='2026-12-23';
const candidate:SavedTaskRow={id:'00000000-0000-4000-8000-000000000003',task_id:'00000000-0000-4000-8000-000000000004',day:today,title:'Prepare unit notes',kind:'one_off',status:'pending',archived:false,important:true,minutes:25,clock:null,at:null,corrected_status:null,carried_on:null};
const link=projectTaskLinkFromRow(candidate,owner)!;
const task={id:candidate.task_id,user_id:owner,title:candidate.title,kind:'one_off',archived_at:null};
const occurrence={id:candidate.id,user_id:owner,task_id:candidate.task_id,occurrence_date:today,status:'pending'};
const base:ProjectCard={id:'card-A',title:'Teaching project',kind:'project',dueDate:'',nextStep:'Review units',progress:[]};
describe('Agenda references on a long-term card',()=>{
 it('validates exact saved links, bounded search and refuses routines, repeats and foreign refs',()=>{
  expect(projectTaskLinkQuery(' Prepare  unit notes ','',today)).toEqual({title:'Prepare unit notes',start:'2026-11-23',end:'2027-12-23'});
  expect(projectTaskLinkQuery('Reading','2027-01-03',today)).toEqual({title:'Reading',start:'2027-01-03',end:'2027-01-03'});
  for(const d of ['2027-02-30','2025-01-01','2028-01-01'])expect(projectTaskLinkQuery('Reading',d,today)).toBeNull();
  expect(projectTaskLinkQuery('line\nbreak','',today)).toBeNull();
  expect(projectTaskLinkFromRow({...candidate,kind:'routine'},owner)).toBeNull();
  expect(validProjectTaskLinks([link],owner)).toBe(true);
  expect(validProjectTaskLinks([link],other)).toBe(false);
  expect(validProjectTaskLinks([link,link],owner)).toBe(false);
  expect(validProjectTaskLinks([{...link,status:'done'}],owner)).toBe(false);
 });
 it('reports current exact canonical dates and states, never assuming completion on missing results',()=>{
  const current=readProjectTaskLinks([link],owner,[occurrence],[task])!;
  expect(current).toEqual([{link,current:{title:candidate.title,day:today,status:'pending',archived:false}}]);
  expect(projectTaskCandidateStillMatches(candidate,current[0],owner)).toBe(true);
  const moved=readProjectTaskLinks([link],owner,[{...occurrence,occurrence_date:'2027-01-02',status:'done'}],[{...task,title:'Renamed'}])!;
  expect(moved[0].current).toEqual({title:'Renamed',day:'2027-01-02',status:'done',archived:false});
  expect(projectTaskCandidateStillMatches(candidate,moved[0],owner)).toBe(false);
  expect(readProjectTaskLinks([link],owner,[],[task])).toEqual([{link,current:null}]);
  expect(readProjectTaskLinks([link],owner,[occurrence],[])).toEqual([{link,current:null}]);
  expect(readProjectTaskLinks([link],owner,[{...occurrence,status:'skipped'}],[{...task,archived_at:'2026-12-24T01:00:00Z'}])![0].current).toMatchObject({archived:true,status:'skipped'});
  for(const bad of [[{...occurrence,user_id:other}],[{...occurrence,task_id:other}],[{...occurrence,id:other,task_id:undefined}],[{...occurrence,status:'guessed'}],[occurrence,occurrence]])expect(readProjectTaskLinks([link],owner,bad,[task])).toBeNull();
  expect(readProjectTaskLinks([link],owner,[occurrence],[{...task,user_id:other}])).toBeNull();
 });
 it('exposes only a saved reference count for exact named X chat, not an inferred task status',()=>{
  const named=projectBriefIntent('Show related Agenda tasks for project Teaching project');
  expect(named).toEqual({kind:'project',title:'Teaching project',relatedTasks:true});
  expect(projectBriefIntent('What tasks are linked to my project Teaching project?')).toEqual(named);
  const cards=[{...base,taskLinks:[link]},{...base,id:'other',title:'Different card'}];
  const rows=projectBrief(cards,named!,today,'UTC');
  expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({taskLinkCount:1,id:base.id,complete:false});
  expect(JSON.stringify(rows)).not.toContain('titleAtLink');
  expect(projectBrief([base],named!,today,'UTC')[0].taskLinkCount).toBe(0);
  expect(projectBriefIntent('Mark related Agenda tasks for project Teaching project')).toBeNull();
 });
 it('projects related cards from both exact Agenda IDs, never a same-name occurrence or duplicate card',()=>{
  const cards=[{...base,taskLinks:[link]},{...base,id:'other',taskLinks:[link]},{...base,id:'archive',archived:{day:today,zone:'UTC'},taskLinks:[link]},
   {...base,id:'duplicate',taskLinks:[link]},{...base,id:'duplicate',taskLinks:[link]}];
  const task={id:link.occurrenceId,task_id:link.taskId,kind:'one_off'};
  expect(projectCardsForAgendaTask(cards,owner,task).map(row=>row.id)).toEqual(['card-A','other']);
  expect(projectCardsForAgendaTask(cards,owner,{...task,id:other})).toEqual([]);
  expect(projectCardsForAgendaTask(cards,owner,{...task,task_id:other})).toEqual([]);
  expect(projectCardsForAgendaTask(cards,other,task)).toEqual([]);
  expect(projectCardsForAgendaTask(cards,owner,{...task,kind:'routine'})).toEqual([]);
 });
 it('changes only one exact local card, refuses peer changes and preserves all Agenda evidence',()=>{
  const cards=[base,{...base,id:'other'}];const before=JSON.stringify(cards);
  const saved=applyProjectTaskLinkChange(cards,base,owner,link,'add');
  if('error'in saved)throw Error(saved.error);
  expect(saved.cards[0]).toEqual({...base,taskLinks:[link]});
  expect(saved.cards[1]).toBe(cards[1]);
  expect(JSON.stringify(cards)).toBe(before);
  expect(applyProjectTaskLinkChange(saved.cards,base,owner,link,'add')).toHaveProperty('error');
  expect(applyProjectTaskLinkChange(saved.cards,saved.cards[0],owner,link,'add')).toHaveProperty('error');
  expect(applyProjectTaskLinkChange([{...base,completed:true}],{...base,completed:true},owner,link,'add')).toHaveProperty('error');
  expect(applyProjectTaskLinkChange(saved.cards,saved.cards[0],other,link,'remove')).toHaveProperty('error');
  expect(inspectProjectCardDocument(JSON.stringify(saved.cards),owner)).toMatchObject({kind:'valid',cards:[{taskLinks:[link]},cards[1]]});
  expect(inspectProjectCardDocument(JSON.stringify(saved.cards),other)).toMatchObject({kind:'recoverable'});
  const removed=applyProjectTaskLinkChange(saved.cards,saved.cards[0],owner,link,'remove');
  expect(removed).toEqual({cards:[{...base,taskLinks:[]},cards[1]]});
 });
});
