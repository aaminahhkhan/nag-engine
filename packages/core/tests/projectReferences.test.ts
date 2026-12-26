import {describe,expect,it} from 'vitest';
import {MAX_PROJECT_REFERENCES,parseProjectReference,reviewProjectReference,validProjectReferences,type ProjectReference} from '../src';
const ref=(id:string,url:string,label='Course notes'):ProjectReference=>({id,label,url});
describe('explicit private project reference links',()=>{
 it('normalizes only HTTPS resources, rejects unsafe schemes, credentials and malformed addresses',()=>{
  expect(parseProjectReference(ref('a',' https://EXAMPLE.invalid/path ',' Notes '))).toEqual({value:{id:'a',label:'Notes',url:'https://example.invalid/path'}});
  for(const url of ['javascript:alert(1)','file:///secret','data:text/html,x','http://example.invalid','//example.invalid','https://','https://user:password@example.invalid/','https://example.invalid\\@private.invalid','https://example.invalid/bad space','https://example.invalid/\u202Efoo'])
   expect(parseProjectReference(ref('a',url)),url).toHaveProperty('error');
  expect(parseProjectReference(ref('a','https://example.invalid',''))).toHaveProperty('error');
 });
 it('maintains the exact original list, reviews add/edit/removal and refuses duplicates',()=>{
  const old=[ref('a','https://example.invalid/notes')];
  const added=reviewProjectReference(old,ref('b','https://example.invalid/lesson'),null);expect(added).toHaveProperty('value');
  expect(old).toHaveLength(1);
  expect(reviewProjectReference(old,ref('b','https://EXAMPLE.invalid/notes'),null)).toHaveProperty('error');
  expect(reviewProjectReference(old,ref('b','https://example.invalid','new'),'a')).toHaveProperty('error');
  expect(reviewProjectReference(old,null,'missing')).toHaveProperty('error');
  expect(reviewProjectReference(old,ref('a','https://example.invalid/other','Changed'),'a')).toEqual({value:[ref('a','https://example.invalid/other','Changed')]});
  expect(reviewProjectReference(old,null,'a')).toEqual({value:[]});
  expect(old).toEqual([ref('a','https://example.invalid/notes')]);
 });
 it('refuses malformed or oversized saved records instead of erasing them',()=>{
  const full=Array.from({length:MAX_PROJECT_REFERENCES},(_,i)=>ref('r'+i,'https://example.invalid/'+i));
  expect(validProjectReferences(full)).toBe(true);
  expect(reviewProjectReference(full,ref('more','https://example.invalid/more'),null)).toHaveProperty('error');
  expect(validProjectReferences([...full,ref('more','https://example.invalid/more')])).toBe(false);
  expect(validProjectReferences([ref('a','https://EXAMPLE.invalid/notes')])).toBe(false);
  expect(validProjectReferences([{...ref('a','https://example.invalid/notes'),path:'secret'}])).toBe(false);
  expect(validProjectReferences([ref('a','https://example.invalid/notes'),ref('b','https://example.invalid/notes')])).toBe(false);
  expect(validProjectReferences([ref('a','https://example.invalid/notes'),ref('a','https://example.invalid/other')])).toBe(false);
 });
});
