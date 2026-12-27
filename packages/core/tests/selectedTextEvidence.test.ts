import {describe,it,expect} from 'vitest';
import {checkSelectedTextFile,previewSelectedText,MAX_SELECTED_TEXT_BYTES} from '../src/planner/selectedTextEvidence';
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
 it('does not silently truncate long lines or create blank notes',()=>{
  expect(preview('  \n'+ 'x'.repeat(401))).toHaveProperty('error');
  expect(preview('a'.repeat(400))).toHaveProperty('preview');
 });
});
