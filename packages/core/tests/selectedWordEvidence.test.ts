import {describe,it,expect} from 'vitest';
import {zipSync,strToU8} from 'fflate';
import {checkSelectedWordFile,previewSelectedWord,previewNativeSelectedWord,WORD_MIME,MAX_SELECTED_WORD_BYTES,MAX_WORD_XML_BYTES} from '../src/planner/selectedWordEvidence';
import {searchTextEvidence,selectedTextExcerpt} from '../src/planner/selectedTextEvidence';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const C='http://schemas.openxmlformats.org/package/2006/content-types';
const manifest='<Types xmlns="'+C+'"><Override PartName="/word/document.xml" ContentType="'+WORD_MIME+'.main+xml"/></Types>';
const doc=(body:string)=>'<w:document xmlns:w="'+W+'"><w:body>'+body+'</w:body></w:document>';
const p=(t:string)=>'<w:p><w:r><w:t xml:space="preserve">'+t+'</w:t></w:r></w:p>';
const make=(body:string,types=manifest,extra:Record<string,Uint8Array>={},level:0|6=6)=>zipSync({'[Content_Types].xml':strToU8(types),'word/document.xml':strToU8(body),...extra},{level});
const show=(bytes:Uint8Array)=>previewSelectedWord('worksheet.docx',WORD_MIME,bytes.length,bytes);
describe('selected bounded Word main-body evidence',()=>{
 it('keeps paragraph order, split runs, XML entities, Unicode and table paragraphs; never reads headers or relationship targets',()=>{
  const xml=doc(p('Draft &amp; test اردو')+p('')+'<w:p><w:r><w:t>Three</w:t><w:tab/><w:t>examples</w:t></w:r><w:r><w:t> ready</w:t></w:r></w:p><w:tbl><w:tr><w:tc>'+p('Table cell')+'</w:tc></w:tr></w:tbl>'+p('x'.repeat(401)));
  for(const level of [0,6] as const){
   const result=show(make(xml,manifest,{'word/header1.xml':strToU8('private header'),'word/_rels/document.xml.rels':strToU8('https://should-not-be-read.invalid')},level));
   expect(result).toEqual({preview:{name:'worksheet.docx',lines:[{number:1,text:'Draft & test اردو'},{number:3,text:'Three examples ready'},{number:4,text:'Table cell'}],skipped:1}});
   if('preview'in result){expect(searchTextEvidence(result.preview,'examples')).toEqual([{number:3,text:'Three examples ready'}]);expect(selectedTextExcerpt(result.preview,[4,1])).toBe('Draft & test اردو\nTable cell');}
  }
 });
 it('omits deleted and moved-from content, directly hidden runs, drawings, instructions and alternate content',()=>{
  const x=doc('<w:p><w:r><w:t>Visible </w:t></w:r><w:del><w:r><w:delText>DELETED</w:delText></w:r></w:del><w:moveFrom><w:r><w:t>MOVED</w:t></w:r></w:moveFrom><w:r><w:rPr><w:vanish/></w:rPr><w:t>HIDDEN</w:t></w:r><w:r><w:instrText>FIELD</w:instrText></w:r><w:r><w:rPr><w:vanish w:val="false"/></w:rPr><w:t>note</w:t><w:drawing><w:txbxContent>'+p('DRAWING')+'</w:txbxContent></w:drawing></w:r></w:p>');
  expect(show(make(x))).toEqual({preview:{name:'worksheet.docx',lines:[{number:1,text:'Visible note'}],skipped:0}});
 });
 it('refuses unsupported names, size, non-Word/renamed ZIP, macro content, malformed XML and DTD',()=>{
  for(const [name,mime,size] of [['../x.docx',WORD_MIME,1],['x.docm',WORD_MIME,1],['x.docx','application/pdf',1],['x.docx',WORD_MIME,0],['x.docx',WORD_MIME,MAX_SELECTED_WORD_BYTES+1]] as const)expect(checkSelectedWordFile(name,mime,size)).toBeTruthy();
  for(const bytes of [strToU8('not ZIP'),make(doc(p('OK')),manifest.replace('.main+xml','.macroEnabled.main+xml')),make(doc(p('OK')),manifest,{'word/vbaProject.bin':new Uint8Array([1])}),make(doc(p('OK')),manifest,{'../evil':new Uint8Array([1])}),make('<!DOCTYPE w:document [<!ENTITY x SYSTEM "file:///private">]>'+doc(p('&x;'))),make(doc(p('bad &entity;'))),make(doc(p('bad &#x202E;'))),make(doc(p('bad')).slice(0,-3)),make(doc(p('x'.repeat(MAX_WORD_XML_BYTES))))])expect(show(bytes)).toHaveProperty('error');
 });
 it('checks central/local size and CRC; rejects deceptive inflated length',()=>{
  const good=make(doc(p('a'.repeat(400))+p('OK'))),eocd=good.length-22;
  const edit=(fn:(d:DataView,b:Uint8Array)=>void)=>{const b=good.slice();fn(new DataView(b.buffer),b);return b;};
  const part=(view:DataView)=>{const first=view.getUint32(eocd+16,true);return first+46+view.getUint16(first+28,true)+view.getUint16(first+30,true)+view.getUint16(first+32,true);};
  for(const bytes of [
   edit(d=>{const o=part(d);d.setUint32(o+24,32,true);d.setUint32(d.getUint32(o+42,true)+22,32,true);}),
   edit(d=>{const o=part(d);d.setUint32(o+16,0,true);d.setUint32(d.getUint32(o+42,true)+14,0,true);}),
   edit(d=>{const o=part(d);d.setUint32(o+42,0,true);}),
   edit(d=>{const o=part(d);d.setUint16(o+8,1,true);}),
  ])expect(show(bytes)).toHaveProperty('error');
 });
 it('validates native bounded byte payload and preserves cancellation',()=>{
  const bytes=make(doc(p('One'))),value={status:'ok',name:'worksheet.docx',mimeType:WORD_MIME,size:bytes.length,bytes:Array.from(bytes)};
  expect(previewNativeSelectedWord(value)).toEqual(show(bytes));
  expect(previewNativeSelectedWord({...value,size:bytes.length+1})).toHaveProperty('error');
  expect(previewNativeSelectedWord({...value,bytes:[256,...value.bytes.slice(1)]})).toHaveProperty('error');
  expect(previewNativeSelectedWord({status:'cancelled'})).toEqual({error:'File selection cancelled. Nothing was saved.'});
 });
});
