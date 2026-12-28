import {describe,expect,it} from 'vitest';
import {FILE_SCAN_LIMIT,reviewProjectFolder} from '@foundation/core';
import {parseNativeFolderResult,folderPickNotice,formatFileTimestamp} from '../src/lib/folderMetadata';
import {newTextPickerToken} from '../modules/folder-evidence/pickerToken';
describe('explicit native folder listing bridge',()=>{
 it('shares the exact native text-picker token contract for both file features and same-millisecond requests',()=>{
  const tokens=Array.from({length:20},()=>newTextPickerToken());
  expect(tokens.every(token=>/^text-[0-9]+-[0-9]+$/.test(token))).toBe(true);
  expect(new Set(tokens).size).toBe(tokens.length);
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
