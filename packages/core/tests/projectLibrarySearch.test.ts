import {describe,expect,it} from 'vitest';
import {projectLibraryMatch,type ProjectCard} from '../src';
const base:ProjectCard={id:'one',kind:'exam',title:'Networks exam',dueDate:'',nextStep:'Review subnetting',progress:[{id:'private',date:'2026-12-23',note:'private journal'}],chapters:[{id:'a',subject:'Math',title:'Algebra',difficulty:'easy',estimatedMinutes:15,status:'learning'},{id:'b',subject:'Physics',title:'Waves',difficulty:'hard',estimatedMinutes:20,status:'not-started'}],revisionQuestions:[{id:'r',prompt:'secret prompt',answer:'secret answer'}]};
describe('private card library label search',()=>{
 it('preserves title and next-step matching, tolerates case and spaces',()=>{
  expect(projectLibraryMatch(base,'networks EXAM')).toEqual({kind:'title',label:'Networks exam'});
  expect(projectLibraryMatch(base,'subnetting')).toEqual({kind:'next-step',label:'Review subnetting'});
  expect(projectLibraryMatch(base,'  ALGEBRA  math ')).toEqual({kind:'chapter',label:'Math · Algebra'});
 });
 it('does not stitch metadata from separate items or search private records',()=>{
  for(const q of ['math waves','private journal','secret prompt','secret answer','networks waves','   ','nonexistent'])expect(projectLibraryMatch(base,q)).toBeNull();
 });
 it('opens only real authored roadmap labels for a project',()=>{
  const project:ProjectCard={...base,kind:'project',title:'Course',nextStep:'',learningPath:[{id:'step',kind:'practice',title:'Practice grid layout',minutes:20,prerequisites:[]}]};
  expect(projectLibraryMatch(project,'layout grid')).toEqual({kind:'learning-step',label:'Practice grid layout'});
  expect(projectLibraryMatch(project,'algebra')).toBeNull();
  expect(projectLibraryMatch({...project,title:'Grid layout'},'grid layout')?.kind).toBe('title');
 });
});

import {projectLibraryPage,sortProjectLibrary} from '../src';
describe('large library browsing',()=>{
 it('sorts the full view without changing source cards or deadline ordering',()=>{
  const cards=[{...base,id:'z',title:'Zebra',dueDate:'2026-12-23'},{...base,id:'b',title:'ALPHA',dueDate:''},{...base,id:'a',title:'alpha',dueDate:'2026-12-31'}];
  const before=JSON.stringify(cards);
  expect(sortProjectLibrary(cards,'deadline').map(c=>c.id)).toEqual(['z','a','b']);
  expect(sortProjectLibrary(cards,'name').map(c=>c.id)).toEqual(['a','b','z']);
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('never drops a row at page boundaries and clamps after result shrink',()=>{
  const rows=Array.from({length:25},(_,i)=>i);
  expect([0,1,2,3].flatMap(i=>projectLibraryPage(rows,i).rows)).toEqual(rows);
  expect(projectLibraryPage(rows,3)).toMatchObject({start:24,end:25,total:25,page:3,pages:4,rows:[24]});
  expect(projectLibraryPage(rows.slice(0,10),3)).toMatchObject({start:8,end:10,page:1,pages:2,rows:[8,9]});
  expect(projectLibraryPage([],99)).toMatchObject({page:0,pages:1,total:0,rows:[]});
  expect(projectLibraryPage(rows,NaN).page).toBe(0);
 });
});
