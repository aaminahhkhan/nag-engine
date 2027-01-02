import {describe,it,expect} from 'vitest';
import {makeProjectAchievementLink,validProjectAchievementLinks,projectAchievementStillMatches,applyProjectAchievementLinkChange,inspectProjectCardDocument,applyProjectArchiveChange,type ProjectCard,type AchievementProofCard} from '../src';
const owner='00000000-0000-4000-8000-000000000071',other='00000000-0000-4000-8000-000000000072',day='2026-12-23',digest='a'.repeat(64);
const memory:AchievementProofCard={id:'memory-one',title:'My finished demo',note:'Private note, not copied',createdAt:'2026-12-22T12:00:00.000Z',photo:{mime:'image/png',base64:'iVBORw0KGgoAAAAB'}};
const card:ProjectCard={id:'card-1',title:'Demo project',kind:'project',dueDate:'',nextStep:'Check test result',progress:[],completed:true};
describe('exact local achievement references',()=>{
 it('stores metadata and digest only, accepts exact immutable source, rejects wrong owner and changed source',()=>{
  const link=makeProjectAchievementLink(memory,owner,day,digest)!;
  expect(link).toEqual({owner,memoryId:memory.id,titleAtLink:memory.title,memoryCreatedAt:memory.createdAt,linkedOn:day,digest});
  expect(JSON.stringify(link)).not.toContain(memory.note);expect(JSON.stringify(link)).not.toContain(memory.photo.base64);
  expect(projectAchievementStillMatches(link,memory,owner,digest)).toBe(true);
  expect(projectAchievementStillMatches(link,memory,other,digest)).toBe(false);
  expect(projectAchievementStillMatches(link,{...memory,title:'Renamed'},owner,digest)).toBe(false);
  expect(projectAchievementStillMatches(link,memory,owner,'b'.repeat(64))).toBe(false);
  expect(projectAchievementStillMatches(link,{...memory,createdAt:'2026-12-21T12:00:00.000Z'},owner,digest)).toBe(false);
  expect(makeProjectAchievementLink(memory,owner,day,'bad')).toBeNull();
  expect(makeProjectAchievementLink(memory,owner,'2026-02-30',digest)).toBeNull();
 });
 it('changes only one original completed card without progress/rewards, preserves archive and restores same references',()=>{
  const link=makeProjectAchievementLink(memory,owner,day,digest)!,cards=[card,{...card,id:'other'}];
  const out=applyProjectAchievementLinkChange(cards,card,owner,link,'add');if('error'in out)throw Error(out.error);
  expect(out.cards[0]).toEqual({...card,achievementLinks:[link]});expect(out.cards[1]).toBe(cards[1]);expect(cards[0]).toEqual(card);
  const archived=applyProjectArchiveChange(out.cards,out.cards[0],'archive',{day,zone:'UTC'});if('error'in archived)throw Error(archived.error);
  expect(archived.cards[0].achievementLinks).toEqual([link]);
  const reopened=applyProjectArchiveChange(archived.cards,archived.cards[0],'restore',{day,zone:'UTC'});if('error'in reopened)throw Error(reopened.error);
  expect(reopened.cards[0]).toEqual(out.cards[0]);
  expect(applyProjectAchievementLinkChange(out.cards,card,owner,link,'remove')).toHaveProperty('error');
  expect(applyProjectAchievementLinkChange(out.cards,out.cards[0],owner,link,'add')).toHaveProperty('error');
  expect(applyProjectAchievementLinkChange(out.cards,out.cards[0],other,link,'remove')).toHaveProperty('error');
  expect(applyProjectAchievementLinkChange(out.cards,out.cards[0],owner,link,'remove')).toMatchObject({cards:[{...card,achievementLinks:[]},cards[1]]});
 });
 it('validates bounded exact owner document before opening; never discards other readable cards',()=>{
  const link=makeProjectAchievementLink(memory,owner,day,digest)!;
  expect(validProjectAchievementLinks([link,link],owner)).toBe(false);expect(validProjectAchievementLinks([{...link,photo:memory.photo}],owner)).toBe(false);
  expect(validProjectAchievementLinks(Array.from({length:13},(_,i)=>({...link,memoryId:'memory-'+i})),owner)).toBe(false);
  expect(inspectProjectCardDocument(JSON.stringify([{...card,achievementLinks:[link]}]),owner)).toMatchObject({kind:'valid',cards:[{achievementLinks:[link]}]});
  expect(inspectProjectCardDocument(JSON.stringify([{...card,achievementLinks:[{...link,owner:other}]},{...card,id:'ok'}]),owner)).toMatchObject({kind:'recoverable',review:{cards:[{id:'ok'}],rejected:[{position:1,reason:'invalid'}]}});
 });
});
