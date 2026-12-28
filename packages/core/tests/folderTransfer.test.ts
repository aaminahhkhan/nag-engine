import {describe,expect,it} from 'vitest';
import {createFolderTransfer,parseFolderTransfer,parseNativeFolderTransfer,reviewProjectFolder,applyProjectFolderReview,restoreFileEvidence,MAX_FOLDER_TRANSFER_BYTES,type ProjectCard} from '../src';
const at=Date.parse('2026-12-23T12:00Z'),day='2026-12-23',context={owner:'a',day,zone:'Asia/Karachi'};
const bytes=(text:string)=>new TextEncoder().encode(text);
const names=[{name:'Physics Notes final.pdf',modifiedAt:123},{name:'Physics Notes final.pdf',modifiedAt:456},{name:'Cedar lesson.md',modifiedAt:null},{name:'اردو notes.txt',modifiedAt:888}];
const card=(id:string,title:string):ProjectCard=>({id,title,kind:'project',dueDate:'',nextStep:'Read',completed:false,progress:[]});
function created(){const result=createFolderTransfer(names,at);if('error'in result)throw Error(result.error);return result;}
describe('private desktop folder handoff',()=>{
 it('roundtrips only names and dates, including duplicate names and Unicode, with exact version',()=>{
  const out=created();
  expect(JSON.parse(out.text)).toEqual({format:'lifequest-folder-list-v1',capturedAt:at,files:names});
  expect(parseFolderTransfer(bytes(out.text),at+1)).toEqual({snapshot:{capturedAt:at,files:names}});
  expect(parseNativeFolderTransfer({status:'ok',name:'lifequest-folder-list.txt',size:bytes(out.text).length,bytes:[...bytes(out.text)]},at+1)).toEqual({snapshot:out.snapshot});
 });
 it('fails closed for extra fields, path, unsupported version, future timestamps, invalid UTF8 or length',()=>{
  const base=JSON.parse(created().text);
  for(const value of [{...base,path:'private'}, {...base,format:'unknown'}, {...base,capturedAt:at+1},
   {...base,files:[{name:'folder/private.txt',modifiedAt:null}]},{...base,files:[{name:'foo.txt',modifiedAt:null,content:'private'}]},
   {...base,files:[{name:'foo.txt',modifiedAt:1.5}]},{...base,files:[{name:' foo.txt',modifiedAt:null}]}])
   expect(parseFolderTransfer(bytes(JSON.stringify(value)),at)).toHaveProperty('error');
  expect(parseFolderTransfer(Uint8Array.from([0xff]),at)).toHaveProperty('error');
  expect(parseFolderTransfer(new Uint8Array(MAX_FOLDER_TRANSFER_BYTES+1),at)).toHaveProperty('error');
  expect(createFolderTransfer(Array.from({length:1001},()=>names[0]),at)).toHaveProperty('error');
  expect(createFolderTransfer(Array.from({length:400},()=>({name:'x'.repeat(174)+'.txt',modifiedAt:null})),at)).toHaveProperty('error');
  expect(parseNativeFolderTransfer({status:'ok',name:'list.txt',size:2,bytes:[1]},at)).toHaveProperty('error');
  expect(parseNativeFolderTransfer({status:'cancelled'},at)).toHaveProperty('error');
  expect(parseNativeFolderTransfer({status:'unavailable'},at)).toHaveProperty('error',expect.stringContaining('document chooser'));
  expect(parseNativeFolderTransfer({status:'busy'},at)).toHaveProperty('error',expect.stringContaining('already open'));
  expect(parseNativeFolderTransfer({status:'changed'},at)).toHaveProperty('error',expect.stringContaining('changed'));
  expect(parseNativeFolderTransfer({status:'invalid_type'},at)).toHaveProperty('error',expect.stringContaining('.txt'));
 });
 it('does not replace a newer clue; saves only chosen historical source, original timestamp and exact account review',()=>{
  const cards=[card('physics','Physics Notes'),card('cedar','Cedar lesson'),{...card('older','اردو notes'),fileEvidence:{name:'اردو notes.txt',modifiedAt:null,checkedAt:at+1,source:'manual' as const}}];
  const result=reviewProjectFolder(cards,names,context,at+100,at);if('error'in result)throw Error(result.error);
  expect(result.review.rows.map(r=>r.kind)).toEqual(['no_suggestion','suggested','older_snapshot']);
  const selection=[{cardId:'cedar',file:names[2]}];
  expect(applyProjectFolderReview(cards,result.review,selection,{...context,owner:'b'},at+200)).toHaveProperty('error');
  expect(applyProjectFolderReview(cards,result.review,[{cardId:'older',file:names[3]}],context,at+200)).toHaveProperty('error');
  const save=applyProjectFolderReview(cards,result.review,selection,context,at+200);if('error'in save)throw Error(save.error);
  expect(save.cards[1].fileEvidence).toEqual({...names[2],checkedAt:at+100,source:'transfer',transferredAt:at});
  expect(restoreFileEvidence(save.cards[1].fileEvidence)).toEqual(save.cards[1].fileEvidence);
  expect(save.cards[0]).toBe(cards[0]);expect(save.cards[2]).toBe(cards[2]);expect(save.cards[1].completed).toBe(false);
 });
});
