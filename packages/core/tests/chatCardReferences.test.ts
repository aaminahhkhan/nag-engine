import {describe,it,expect} from 'vitest';
import {applyCardReferenceCapture,cardReferenceCandidates,isPrivateCardReferenceText,parseCardReferenceIntent,type CardReferenceCaptureReview,type ProjectCard} from '../src';
const card=(id:string,title:string,kind:ProjectCard['kind']='project',fields:Partial<ProjectCard>={}):ProjectCard=>({id,title,kind,dueDate:'2027-01-30',nextStep:'Work',progress:[],...fields});
const owner='ownerA',day='2026-12-23',zone='Asia/Karachi';
describe('private card reference commands',()=>{
 it('recognizes explicit capture and read requests without copying private drafts into ordinary prompts',()=>{
  expect(parseCardReferenceIntent('Save reference for project Cedar portfolio | Guide | https://EXAMPLE.invalid/Notes?x=2')).toEqual({kind:'capture',cardKind:'project',title:'Cedar portfolio',label:'Guide',url:'https://EXAMPLE.invalid/Notes?x=2'});
  expect(parseCardReferenceIntent('Save this link to My Networks | Docs | https://example.invalid')).toMatchObject({kind:'capture',title:'My Networks'});
  expect(parseCardReferenceIntent('Show my saved reference links for exam: Cedar networks?')).toEqual({kind:'read',cardKind:'exam',title:'Cedar networks'});
  for(const text of ['Save reference','Save reference for project Cedar | Label','Save link for Cedar | Label | x | y','Show reference links']){expect(isPrivateCardReferenceText(text)).toBe(true);expect(parseCardReferenceIntent(text)?.kind).toBe('clarify');}
  for(const text of ['What is a link?','Add task: save reference','Talk with local AI: open links','Remember my link'])expect(parseCardReferenceIntent(text)).toBeNull();
 });
 it('chooses exact title/kind, excludes archived edits, includes completed/archived reads and never guesses',()=>{
  const a=card('1','Cedar'),b=card('2','CEDAR','exam'),c=card('3','Cedar','project',{archived:{day,zone}}),d=card('4','My Cedar'),e=card('5','Cedar','exam',{completed:true});
  const capture=parseCardReferenceIntent('Save link for Cedar | Label | https://example.invalid')!,read=parseCardReferenceIntent('Show references for Cedar')!;
  if(capture.kind!=='capture'||read.kind!=='read')throw Error('bad intent');
  expect(cardReferenceCandidates([a,b,c,d,e],capture)?.map(x=>x.id)).toEqual(['1','2','5']);
  expect(cardReferenceCandidates([a,b,c,d,e],{...capture,cardKind:'exam'})?.map(x=>x.id)).toEqual(['2','5']);
  expect(cardReferenceCandidates([a,b,c,d,e],read)?.map(x=>x.id)).toEqual(['1','2','3','5']);
  expect(cardReferenceCandidates([a,b,c,d,e],{...read,title:'My Cedar'})?.map(x=>x.id)).toEqual(['4']);
  expect(cardReferenceCandidates([a,b],{...read,title:'Ceda'})).toEqual([]);
  expect(cardReferenceCandidates([a,a],read)).toBeNull();
 });
 it('uses the shared HTTPS link policy, guards exact owner/card and avoids duplicates or changed fields',()=>{
  const a=card('1','Cedar'),b=card('2','Other'),cards=[a,b],before=JSON.stringify(cards);
  const review:CardReferenceCaptureReview={owner,day,zone,original:a,reference:{id:'ref-1',label:'  Guide  ',url:'https://EXAMPLE.invalid'}};
  const result=applyCardReferenceCapture(review,owner,day,zone,cards);
  expect(result).toEqual({cards:[{...a,references:[{id:'ref-1',label:'Guide',url:'https://example.invalid/'}]},b]});
  expect(JSON.stringify(cards)).toBe(before);
  expect('error'in applyCardReferenceCapture(review,'ownerB',day,zone,cards)).toBe(true);
  expect('error'in applyCardReferenceCapture(review,owner,'2026-12-24',zone,cards)).toBe(true);
  expect('error'in applyCardReferenceCapture(review,owner,day,'UTC',cards)).toBe(true);
  expect('error'in applyCardReferenceCapture(review,owner,day,zone,[{...a,nextStep:'New'},b])).toBe(true);
  if(!('cards'in result))throw Error('bad result');
  expect('error'in applyCardReferenceCapture({...review,original:result.cards[0],reference:{...review.reference,id:'ref-2'}},owner,day,zone,result.cards)).toBe(true);
  for(const url of ['javascript:alert(1)','http://example.invalid','https://username:password@example.invalid','https://x.invalid/has space'])expect('error'in applyCardReferenceCapture({...review,reference:{...review.reference,url}},owner,day,zone,cards)).toBe(true);
  expect('error'in applyCardReferenceCapture({...review,original:{...a,archived:{day,zone}}},owner,day,zone,[{...a,archived:{day,zone}},b])).toBe(true);
  const full={...a,references:Array.from({length:12},(_,i)=>({id:'old-'+i,label:'Old '+i,url:'https://example.invalid/'+i}))};
  expect(applyCardReferenceCapture({...review,original:full},owner,day,zone,[full,b])).toEqual({error:'Remove a reference before adding another.'});
 });
});
