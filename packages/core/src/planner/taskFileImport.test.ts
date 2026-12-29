import {describe,it,expect} from 'vitest';
import {reviewTaskTextFile,reviewNativeTaskTextFile} from './taskFileImport';
const day='2026-12-23';
const bytes=(s:string)=>new TextEncoder().encode(s);
const review=(s:string,today=day)=>reviewTaskTextFile('My tasks.md','text/markdown',bytes(s).length,bytes(s),today);
describe('review a user-authored task list',()=>{
 it('preserves explicit days, estimates and importance; defaults only visible undated rows',()=>{
  const result=review('Add tasks:\r\n- Write test tomorrow for 25 minutes | important | effort: 4\r\n- Read HCI on Friday for an hour\r\n- Organize notes');
  expect(result).toEqual({draft:{name:'My tasks.md',day,rows:[
   {title:'Write test',day:'2026-12-24',durationMinutes:25,important:true,effort:4},
   {title:'Read HCI',day:'2026-12-25',durationMinutes:60,important:false,effort:2},
   {title:'Organize notes',day,durationMinutes:null,important:false,effort:2}
  ]}});
 });
 it('accepts one authored task and different dates for the same title',()=>{
  expect(review('Add tasks: Read notes')).toHaveProperty('draft.rows');
  expect(review('Add tasks: Read notes today; Read notes tomorrow')).toHaveProperty('draft.rows');
 });
 it('rejects arbitrary notes, checked Markdown, malformed lists, ambiguous schedules, and duplicate dated tasks as a whole',()=>{
  for(const raw of ['Meeting notes\nRead notes','Add tasks:\n- [x] Already done','Add tasks:\n- [ ] Read', 'Add tasks: # Heading','Add tasks:\n# Heading\nRead', 'Add tasks: Write test tomorrow; Call at 6 pm','Add tasks: Read every day','Add tasks: Read next Friday','Add tasks: Read | effort: 9','Add tasks: Read notes today; read  notes today','Add tasks: '+Array.from({length:9},(_,i)=>'Task '+i).join(';')]){
   expect(review(raw),raw).toHaveProperty('error');
  }
 });
 it('refuses invalid calendar dates, invalid encoding, mismatched bytes, unsupported native payload',()=>{
  expect(review('Add tasks: Read','2026-02-31')).toHaveProperty('error');
  expect(reviewTaskTextFile('tasks.txt','text/plain',1,Uint8Array.of(255),day)).toHaveProperty('error');
  expect(reviewTaskTextFile('tasks.txt','text/plain',2,Uint8Array.of(1),day)).toHaveProperty('error');
  expect(reviewTaskTextFile('tasks.pdf','application/pdf',1,Uint8Array.of(65),day)).toHaveProperty('error');
  expect(reviewNativeTaskTextFile({status:'ok',name:'tasks.txt',mimeType:'text/plain',size:1,bytes:[999]},day)).toHaveProperty('error');
  const b=bytes('Add tasks: Read');
  expect(reviewNativeTaskTextFile({status:'ok',name:'tasks.txt',mimeType:'text/plain',size:b.length,bytes:[...b]},day)).toHaveProperty('draft.rows');
 });
});
