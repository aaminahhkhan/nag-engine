import {Inflate} from 'fflate';
import {createWordXmlParser} from './wordXmlParser.js';
import {normalizeFileClue} from './fileEvidence';
import {validProjectProgressNote} from './projectProgress';
import type {TextEvidenceLine,TextEvidenceResult} from './selectedTextEvidence';

export const MAX_SELECTED_WORD_BYTES=262_144;
export const MAX_WORD_XML_BYTES=131_072;
export const WORD_MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const malformed='This Word document could not be verified. Choose a standard, unencrypted .docx with a small main text body.';
const unsafe=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const wordNamespaces=new Set(['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main']);
const contentTypesNamespaces=new Set(['http://schemas.openxmlformats.org/package/2006/content-types','http://purl.oclc.org/ooxml/package/content-types']);
export function checkSelectedWordFile(name:string,type:string,size:number):string|undefined{
 const clue=normalizeFileClue(name,null);
 if(!clue||clue.name!==name||!/\.docx$/i.test(name)||!['',WORD_MIME].includes(type.toLowerCase()))return 'Choose one standard .docx Word document.';
 if(!Number.isSafeInteger(size)||size<1||size>MAX_SELECTED_WORD_BYTES)return 'Choose a nonempty Word document of at most 256 KB.';
}
const strictUtf8=(bytes:Uint8Array)=>decodeURIComponent(Array.from(bytes,b=>'%'+b.toString(16).padStart(2,'0')).join('')).replace(/^\uFEFF/,'');
function crc32(bytes:Uint8Array):number{
 let crc=0xffffffff;
 for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
type Entry={name:string;flags:number;method:number;crc:number;packed:number;size:number;offset:number};
/** Read only two explicitly named package parts, never inflate or follow other
 * entries. No extraction paths, ZIP64, split archive, encrypted entry or
 * overlapping central/local record accepted. CRC and bounded actual output
 * are checked even if the file lies about expanded size. */
function packageParts(data:Uint8Array):{manifest:string;document:string}{
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength),length=data.length;
 const u16=(i:number)=>view.getUint16(i,true),u32=(i:number)=>view.getUint32(i,true);
 let end=-1;
 for(let i=length-22;i>=Math.max(0,length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===length){end=i;break;}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('directory');
 const count=u16(end+10),size=u32(end+12),start=u32(end+16);
 if(count<2||count>512||start+size!==end||start<30)throw Error('directory bounds');
 const entries=new Map<string,Entry>();let offset=start;
 for(let i=0;i<count;i++){
  if(offset+46>end||u32(offset)!==0x02014b50)throw Error('entry');
  const flags=u16(offset+8),method=u16(offset+10),crc=u32(offset+16),packed=u32(offset+20),size=u32(offset+24),nl=u16(offset+28),el=u16(offset+30),cl=u16(offset+32),local=u32(offset+42);
  if(!nl||nl>512||offset+46+nl+el+cl>end||u16(offset+34)||local+30>start||flags&0x2041||packed===0xffffffff||size===0xffffffff)throw Error('entry bounds');
  const name=strictUtf8(data.subarray(offset+46,offset+46+nl));
  if(!name||unsafe.test(name)||name.startsWith('/')||name.includes('\\')||name.split('/').includes('..')||entries.has(name)||/vbaProject\.bin$/i.test(name))throw Error('unsafe package entry');
  entries.set(name,{name,flags,method,crc,packed,size,offset:local});offset+=46+nl+el+cl;
 }
 if(offset!==end)throw Error('directory length');
 const extract=(name:string,limit:number):string=>{
  const entry=entries.get(name);if(!entry||entry.size<1||entry.size>limit||entry.packed<1||![0,8].includes(entry.method)||(entry.flags&~0x080e)!==0)throw Error('part');
  const p=entry.offset;
  if(u32(p)!==0x04034b50||u16(p+6)!==entry.flags||u16(p+8)!==entry.method)throw Error('local header');
  const nl=u16(p+26),el=u16(p+28),begin=p+30+nl+el,finish=begin+entry.packed;
  if(!nl||nl>512||begin>start||finish>start||strictUtf8(data.subarray(p+30,p+30+nl))!==name)throw Error('local bounds');
  if([...entries.values()].some(e=>e!==entry&&e.offset>=p&&e.offset<finish))throw Error('overlapping records');
  if(!(entry.flags&8)&&(u32(p+14)!==entry.crc||u32(p+18)!==entry.packed||u32(p+22)!==entry.size))throw Error('local size');
  const zipped=data.subarray(begin,finish);let result:Uint8Array;
  if(entry.method===0){if(entry.packed!==entry.size)throw Error('stored length');result=zipped;}
  else{
   result=new Uint8Array(entry.size);let written=0,ended=false;
   const decoder=new Inflate((chunk,final)=>{if(written+chunk.length>entry.size||written+chunk.length>limit)throw Error('expanded size');result.set(chunk,written);written+=chunk.length;ended=final;});
   // Small compressed chunks bound peak output per push even for an
   // adversarial deflate stream; never trust the advertised expanded size.
   for(let n=0;n<zipped.length;n+=128)decoder.push(zipped.subarray(n,Math.min(n+128,zipped.length)),n+128>=zipped.length);
   if(!ended||written!==entry.size)throw Error('expanded length');
  }
  if(crc32(result)!==entry.crc)throw Error('CRC');
  return strictUtf8(result);
 };
 return {manifest:extract('[Content_Types].xml',32768),document:extract('word/document.xml',MAX_WORD_XML_BYTES)};
}
const xml=(source:string)=>{const parser=createWordXmlParser();parser.on('doctype',()=>{throw Error('doctype');});parser.on('error',e=>{throw e;});return parser;};
function validateManifest(source:string){
 const parser=xml(source);let root=false,main=0,depth=0;
 parser.on('opentag',tag=>{depth++;if(depth===1){root=tag.local==='Types'&&contentTypesNamespaces.has(tag.uri);if(!root)throw Error('content types');}
  if(depth===2&&contentTypesNamespaces.has(tag.uri)&&tag.local==='Override'&&tag.attributes.PartName?.value==='/word/document.xml'){
   if(tag.attributes.ContentType?.value!==WORD_MIME+'.main+xml')throw Error('not a standard Word document');main++;
  }});
 parser.on('closetag',()=>{depth--;});parser.write(source).close();
 if(!root||main!==1)throw Error('missing document type');
}
function documentLines(source:string):{lines:TextEvidenceLine[];skipped:number}{
 const parser=xml(source),stack:{uri:string;local:string}[]=[];let body=false,bodyCount=0,ignored=0,paragraph:null|string=null,paragraphDepth=0,index=0,skipped=0,run:null|string=null,runDepth=0,runHidden=false;
 const lines:TextEvidenceLine[]=[];
 const excluded=new Set(['del','moveFrom','drawing','pict','object','altChunk','txbxContent','instrText','delText']);
 const isExcluded=(tag:{uri:string;local:string})=>wordNamespaces.has(tag.uri)&&excluded.has(tag.local)||tag.uri==='http://schemas.openxmlformats.org/markup-compatibility/2006'&&tag.local==='AlternateContent';
 const append=(text:string)=>{if(run!==null)run+=text;else if(paragraph!==null)paragraph+=text;};
 parser.on('opentag',tag=>{
  const word=wordNamespaces.has(tag.uri);stack.push({uri:tag.uri,local:tag.local});
  if(stack.length>96)throw Error('XML nesting');
  if(stack.length===1&&(!word||tag.local!=='document'))throw Error('document root');
  if(stack.length===2&&word&&tag.local==='body'){body=true;bodyCount++;}
  if(body&&isExcluded(tag))ignored++;
  if(!body||ignored||!word)return;
  if(tag.local==='p'){if(paragraph!==null)throw Error('nested paragraph');paragraph='';paragraphDepth=stack.length;index++;}
  else if(paragraph!==null&&tag.local==='r'){if(run!==null)throw Error('nested run');run='';runDepth=stack.length;runHidden=false;}
  else if(run!==null&&(tag.local==='vanish'||tag.local==='webHidden')&&stack.at(-2)?.local==='rPr'){const value=Object.values(tag.attributes).find(a=>a?.local==='val'&&wordNamespaces.has(a.uri))?.value;runHidden=runHidden||!['0','false','off'].includes(value??'');}
  else if(paragraph!==null&&(tag.local==='tab'||tag.local==='br'||tag.local==='cr'))append(' ');
 });
 const textNode=(text:string)=>{const last=stack.at(-1);if(body&&!ignored&&paragraph!==null&&last?.local==='t'&&wordNamespaces.has(last.uri)){
  if(unsafe.test(text))throw Error('unsafe text');append(text);
 }};
 parser.on('text',textNode);parser.on('cdata',textNode);
 parser.on('closetag',tag=>{
  const word=wordNamespaces.has(tag.uri);
  if(body&&!ignored&&word&&tag.local==='r'&&stack.length===runDepth&&run!==null){if(!runHidden&&paragraph!==null)paragraph+=run;run=null;runDepth=0;runHidden=false;}
  if(body&&!ignored&&word&&tag.local==='p'&&stack.length===paragraphDepth&&paragraph!==null){
   const value=paragraph.trim();
   if(value){if(paragraph.length>400||!validProjectProgressNote(value))skipped++;else lines.push({number:index,text:value});}
   paragraph=null;paragraphDepth=0;
  }
  if(body&&isExcluded(tag))ignored--;
  if(stack.length===2&&word&&tag.local==='body')body=false;
  stack.pop();
 });
 parser.write(source).close();if(bodyCount!==1||paragraph!==null||run!==null||ignored)throw Error('incomplete document');
 return {lines,skipped};
}
/** User-selected main document body only, not the rendered layout. No text
 * outside selected paragraphs is written to the existing progress editor. */
export function previewSelectedWord(name:string,type:string,expectedSize:number,bytes:Uint8Array):TextEvidenceResult{
 const invalid=checkSelectedWordFile(name,type,expectedSize);if(invalid)return {error:invalid};
 if(bytes.length!==expectedSize)return {error:'The selected file changed or could not be read completely.'};
 try{
  const {manifest,document}=packageParts(bytes);validateManifest(manifest);
  const {lines,skipped}=documentLines(document);
  if(!lines.length)return {error:'No nonempty main-body paragraphs of up to 400 characters were found.'};
  return {preview:{name,lines,skipped}};
 }catch{return {error:malformed};}
}
export function previewNativeSelectedWord(value:unknown):TextEvidenceResult{
 if(!value||typeof value!=='object')return {error:malformed};
 const r=value as Record<string,unknown>;
 if(r.status==='cancelled')return {error:'File selection cancelled. Nothing was saved.'};
 if(r.status==='too_large')return {error:'Choose a nonempty Word document of at most 256 KB.'};
 if(r.status==='invalid_type')return {error:'Choose one standard .docx Word document.'};
 if(r.status!=='ok'||typeof r.name!=='string'||typeof r.mimeType!=='string'||typeof r.size!=='number'||!Array.isArray(r.bytes))return {error:malformed};
 const invalid=checkSelectedWordFile(r.name,r.mimeType,r.size);if(invalid)return {error:invalid};
 if(r.bytes.length!==r.size||r.bytes.some(b=>typeof b!=='number'||!Number.isInteger(b)||b<0||b>255))return {error:'The selected file changed or could not be read completely.'};
 return previewSelectedWord(r.name,r.mimeType,r.size,Uint8Array.from(r.bytes));
}
