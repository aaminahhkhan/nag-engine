import {describe,expect,it} from 'vitest';
import {FILE_SCAN_LIMIT,reviewProjectFolder} from '@foundation/core';
import {parseNativeFolderResult,folderPickNotice,formatFileTimestamp} from '../src/lib/folderMetadata';
import {newTextPickerToken,newWordPickerToken} from '../modules/folder-evidence/pickerToken';
describe('explicit native folder listing bridge',()=>{
 it('shares the exact native text-picker token contract for both file features and same-millisecond requests',()=>{
  const tokens=Array.from({length:20},()=>newTextPickerToken());
  expect(tokens.every(token=>/^text-[0-9]+-[0-9]+$/.test(token))).toBe(true);
  expect(new Set(tokens).size).toBe(tokens.length);
  const words=Array.from({length:20},()=>newWordPickerToken());
  expect(words.every(token=>/^word-[0-9]+-[0-9]+$/.test(token))).toBe(true);
  expect(new Set([...tokens,...words]).size).toBe(tokens.length+words.length);
 });
 it('copies only filename and date metadata, including duplicates for ambiguity checks',()=>{
  const input={status:'ok',files:[
   {name:'Test.pdf',modifiedAt:123,get uri(){throw Error('private URI read');},get path(){throw Error('private path read');}},
   {name:'TEST.pdf',modifiedAt:null,bytes(){throw Error('private bytes read');}}
  ]};
  const parsed=parseNativeFolderResult(input);
  expect(parsed).toEqual({status:'ok',files:[{name:'Test.pdf',modifiedAt:123},{name:'TEST.pdf',modifiedAt:null}]});
  if(parsed.status!=='ok')throw Error('missing metadata');
  const day='2026-12-23',context={owner:'fixture',day,zone:'UTC'},at=Date.parse(day+'T12:00Z');
  const card={id:'one',title:'Test',kind:'project' as const,dueDate:'',nextStep:'',progress:[],completed:false,fileEvidence:{name:'Test.pdf',modifiedAt:null,checkedAt:at-1000,source:'manual' as const}};
  const review=reviewProjectFolder([card],parsed.files,context,at);
  expect('review'in review&&review.review.rows[0].kind).toBe('ambiguous');
 });
 it('rejects malformed, oversize and incomplete returns without a partial file list',()=>{
  for(const result of [null,{status:'ok'},{status:'ok',files:[null]},{status:'ok',files:[{name:'x',modifiedAt:NaN}]},{status:'ok',files:[{name:'x',modifiedAt:undefined}]}]){
   expect(parseNativeFolderResult(result)).toEqual({status:'unavailable'});
  }
  const files=Array.from({length:FILE_SCAN_LIMIT+1},()=>({get name(){throw Error('No partial read');},modifiedAt:null}));
  expect(parseNativeFolderResult({status:'ok',files})).toEqual({status:'too_large'});
 });
 it('formats real file instants in the saved profile zone',()=>{
  const at=Date.parse('2026-12-23T12:00:00Z');
  expect(formatFileTimestamp(at,'Asia/Karachi')).toBe(new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Karachi'}).format(at));
  expect(formatFileTimestamp(at,'Asia/Karachi')).not.toBe(formatFileTimestamp(at,'UTC'));
  expect(formatFileTimestamp(null,'UTC')).toBe('File date unavailable');
 });
 it('preserves explicit cancellation and errors without treating them as empty evidence',()=>{
  for(const status of ['cancelled','too_large','busy','unavailable'] as const){
   expect(parseNativeFolderResult({status,files:[{name:'must-not-be-returned',modifiedAt:null}]})).toEqual({status});
   expect(folderPickNotice(status)).not.toMatch(/saved [1-9]/i);
  }
  expect(parseNativeFolderResult({status:'ok',files:[]})).toEqual({status:'ok',files:[]});
 });
});

import {scanRememberedFolder,type ReadDirectory} from '../src/lib/rememberedFolder';
function directory(entries:unknown[],name='fixture'):ReadDirectory{
 return {kind:'directory',name,requestPermission:async()=>{throw Error('Scanner never requests permission');},
  async *values(){for(const e of entries)yield e as ReadDirectory;}};
}
function file(name:string,at=123){
 return {kind:'file',name,async getFile(){return {name,lastModified:at,arrayBuffer(){throw Error('Private bytes read');},get webkitRelativePath(){throw Error('Private path read');}};}};
}
describe('explicit remembered-folder read',()=>{
 it('keeps nested duplicate names and reads metadata only',async()=>{
  const folder=directory([file('Exam.txt'),directory([file('Exam.txt',124),file('Report.pdf',125)])]);
  expect(await scanRememberedFolder(folder,async()=>true)).toEqual({status:'ok',files:[{name:'Exam.txt',modifiedAt:123},{name:'Exam.txt',modifiedAt:124},{name:'Report.pdf',modifiedAt:125}]});
 });
 it('returns no partial list when permission or the exact connection is lost during reading',async()=>{
  let current=true;
  const folder=directory([file('First.txt'),{kind:'file',name:'Second.txt',async getFile(){current=false;return {name:'Second.txt',lastModified:123};}}, {kind:'file',name:'Must not read',getFile(){throw Error('Unexpected read');}}]);
  expect(await scanRememberedFolder(folder,async()=>current)).toEqual({status:'unavailable'});
 });
 it('rejects an oversized listing, bad timestamps, path labels and deep/cyclic trees without partial evidence',async()=>{
  expect(await scanRememberedFolder(directory(Array.from({length:FILE_SCAN_LIMIT+1},()=>file('Exam.txt'))),async()=>true)).toEqual({status:'too_large'});
  expect(await scanRememberedFolder(directory([file('Good.txt'),file('../bad.txt')]),async()=>true)).toEqual({status:'unavailable'});
  expect(await scanRememberedFolder(directory([file('Bad.txt',NaN)]),async()=>true)).toEqual({status:'unavailable'});
  const loop:ReadDirectory={kind:'directory',name:'loop',requestPermission:async()=> 'granted',async *values(){yield loop;}};
  expect(await scanRememberedFolder(loop,async()=>true)).toEqual({status:'too_large'});
 });
});
