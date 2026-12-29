import {describe,it,expect} from 'vitest';
import {checkSelectedTextFile,previewSelectedText,previewNativeSelectedText,searchTextEvidence,selectedTextExcerpt,MAX_SELECTED_TEXT_BYTES} from '../src/planner/selectedTextEvidence';
const enc=(s:string)=>new TextEncoder().encode(s);
const preview=(s:string,name='test.md',mime='text/markdown')=>{const bytes=enc(s);return previewSelectedText(name,mime,bytes.length,bytes);};
describe('explicit bounded text file evidence',()=>{
 it('keeps exact selected text and numbered lines; no markup parsing',()=>{
  expect(preview('\uFEFFFirst\r\n\r\n   **Draft** <script> اردو  \r\n'+ 'a'.repeat(401))).toEqual({preview:{name:'test.md',lines:[{number:1,text:'First'},{number:3,text:'**Draft** <script> اردو'}],skipped:1}});
 });
 it('refuses paths, unsafe or unsupported file types and bytes',()=>{
  for(const [name,type,size] of [['../notes.txt','text/plain',1],['notes.pdf','',1],['notes.txt','application/pdf',1],['notes.txt','text/plain',0],['notes.txt','text/plain',MAX_SELECTED_TEXT_BYTES+1]] as const)
   expect(checkSelectedTextFile(name,type,size)).toBeTruthy();
  expect(previewSelectedText('notes.txt','',1,new Uint8Array([255]))).toEqual({error:'This file is not valid UTF-8 plain text.'});
  expect(previewSelectedText('notes.txt','',2,enc('x'))).toEqual({error:'The selected file changed or could not be read completely.'});
  expect(preview('one\u0000two')).toHaveProperty('error');
  expect(preview('one\u202Etwo')).toHaveProperty('error');
 });
 it('rejects malformed native payloads and decodes the same Unicode on both runtimes',()=>{
  const bytes=Array.from(enc('Notes: اردو 🌿'));
  const payload={status:'ok',name:'work.txt',mimeType:'text/plain',size:bytes.length,bytes,uri:'never included'};
  expect(previewNativeSelectedText(payload)).toEqual(preview('Notes: اردو 🌿','work.txt','text/plain'));
  for(const bad of [{...payload,size:bytes.length+1},{...payload,bytes:[256]},{...payload,bytes:Array.from({length:bytes.length},()=>-1)},{...payload,name:'../work.txt'},{...payload,status:'cancelled'},{...payload,status:'__proto__'}])
   expect(previewNativeSelectedText(bad)).toHaveProperty('error');
  for(const seq of [[0xc0,0x80],[0xed,0xa0,0x80],[0xe2,0x82],[0x80],[0xf4,0x90,0x80,0x80]])
   expect(previewNativeSelectedText({status:'ok',name:'bad.txt',mimeType:'text/plain',size:seq.length,bytes:seq})).toEqual({error:'This file is not valid UTF-8 plain text.'});
 });
 it('does not silently truncate long lines or create blank notes',()=>{
  expect(preview('  \n'+ 'x'.repeat(401))).toHaveProperty('error');
  expect(preview('a'.repeat(400))).toHaveProperty('preview');
 });
});

describe('literal evidence search and exact excerpts',()=>{
 const result=preview('PRIVATE\nWorksheet draft\n\nReviewed examples\n'+ 'x'.repeat(399)+'\n'+ 'z'.repeat(401));
 if(!('preview'in result))throw new Error('fixture missing');
 const file=result.preview;
 it('finds only visible exact literal matches, preserving original numbers',()=>{
  expect(searchTextEvidence(file,'  WORKSHEET ')).toEqual([{number:2,text:'Worksheet draft'}]);
  expect(searchTextEvidence(file,'[.*]')).toEqual([]);
  expect(searchTextEvidence(file,'z')).toEqual([]);
  expect(searchTextEvidence(file,'')).toEqual(file.lines);
 });
 it('chooses lines across searches in source order without including any others',()=>{
  expect(selectedTextExcerpt(file,[4,2])).toBe('Worksheet draft\nReviewed examples');
  expect(selectedTextExcerpt(file,[1])).toBe('PRIVATE');
  for(const ids of [[],[2,2],[3],[6],[0],[NaN],[2,5]])expect(selectedTextExcerpt(file,ids)).toBeNull();
 });
});
