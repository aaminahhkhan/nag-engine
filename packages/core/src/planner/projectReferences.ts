/** Explicit, device-local user-authored links. No fetch, preview or file access. */
export type ProjectReference={id:string;label:string;url:string};
export const MAX_PROJECT_REFERENCES=12;
const unusual=/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;
export function parseProjectReference(input:ProjectReference):{value:ProjectReference}|{error:string}{
 const {id}=input,label=input.label.trim(),raw=input.url.trim();
 if(!id||id.length>100||!/^[a-zA-Z0-9:_-]+$/.test(id)||!label||label.length>80||unusual.test(label))
  return {error:'Enter a reference name up to 80 characters.'};
 if(!raw||raw.length>1024||!/^https:\/\//i.test(raw)||/\s|\\/u.test(raw)||unusual.test(raw))
  return {error:'Enter a complete HTTPS link without spaces or credentials.'};
 try{
  const parsed=new URL(raw);
  if(parsed.protocol!=='https:'||!parsed.hostname||parsed.username||parsed.password||parsed.href.length>1024)
   return {error:'Enter a complete HTTPS link without spaces or credentials.'};
  return {value:{id,label,url:parsed.href}};
 }catch{return {error:'Enter a valid HTTPS link.'};}
}
export function validProjectReferences(value:unknown):value is ProjectReference[]{
 if(!Array.isArray(value)||value.length>MAX_PROJECT_REFERENCES)return false;
 const ids=new Set<string>(),urls=new Set<string>();
 for(const item of value){
  if(!item||typeof item!=='object'||Object.keys(item).length!==3||typeof item.id!=='string'||typeof item.label!=='string'||typeof item.url!=='string')return false;
  const parsed=parseProjectReference(item);
  if('error'in parsed||parsed.value.label!==item.label||parsed.value.url!==item.url||ids.has(item.id)||urls.has(item.url))return false;
  ids.add(item.id);urls.add(item.url);
 }
 return true;
}
/** All changes are reviewed against the exact original list. Rejected edits do
 * not disturb another reference or imply that any linked work is complete. */
export function reviewProjectReference(prior:readonly ProjectReference[],input:ProjectReference|null,editingId:string|null):{value:ProjectReference[]}|{error:string}{
 if(!validProjectReferences(prior))return {error:'The saved references need to be reopened.'};
 if(editingId&&!prior.some(r=>r.id===editingId))return {error:'This reference changed. Open its current version.'};
 if(!input)return editingId?{value:prior.filter(r=>r.id!==editingId)}:{error:'Choose a saved reference first.'};
 const parsed=parseProjectReference(input);if('error'in parsed)return parsed;
 const entry=parsed.value;
 if(editingId?entry.id!==editingId:prior.some(r=>r.id===entry.id))return {error:'This reference identity changed. Open it again.'};
 if(prior.some(r=>r.url===entry.url&&r.id!==entry.id))return {error:'This exact link is already saved on the card.'};
 if(!editingId&&prior.length>=MAX_PROJECT_REFERENCES)return {error:'Remove a reference before adding another.'};
 return {value:editingId?prior.map(r=>r.id===editingId?entry:r):[...prior,entry]};
}
