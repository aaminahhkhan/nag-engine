import {validProjectDate,type ProjectCard} from './projects';
import {readAchievementCard,type AchievementProofCard} from '../game/achievementProof';

export const MAX_PROJECT_ACHIEVEMENT_LINKS=12;
export type ProjectAchievementLink=Readonly<{owner:string;memoryId:string;memoryCreatedAt:string;titleAtLink:string;linkedOn:string;digest:string}>;
const keys=['owner','memoryId','memoryCreatedAt','titleAtLink','linkedOn','digest'];
const exactDateTime=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(v);
const digestValid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
/** Local references, not photo copies or claims of verified achievement.
 * Every link belongs to the exact project owner and identifies one immutable
 * reviewed photo memory. The digest is compared only on explicit local reads. */
export function validProjectAchievementLinks(value:unknown,owner:string):value is ProjectAchievementLink[]{
 if(!owner||!Array.isArray(value)||value.length>MAX_PROJECT_ACHIEVEMENT_LINKS)return false;
 const seen=new Set<string>();
 for(const item of value){
  if(!item||typeof item!=='object'||Object.keys(item).length!==keys.length||!keys.every(k=>Object.hasOwn(item,k))||
    item.owner!==owner||!validId(item.memoryId)||seen.has(item.memoryId)||!exactDateTime(item.memoryCreatedAt)||
    typeof item.titleAtLink!=='string'||!item.titleAtLink.trim()||item.titleAtLink.length>80||
    typeof item.linkedOn!=='string'||!validProjectDate(item.linkedOn)||!digestValid(item.digest))return false;
  seen.add(item.memoryId);
 }
 return true;
}
export function makeProjectAchievementLink(card:AchievementProofCard,owner:string,day:string,digest:string):ProjectAchievementLink|null{
 const parsed=readAchievementCard(card);
 if(!parsed)return null;
 const candidate={owner,memoryId:parsed.id,memoryCreatedAt:parsed.createdAt,titleAtLink:parsed.title,linkedOn:day,digest};
 return validProjectAchievementLinks([candidate],owner)?candidate:null;
}
export function projectAchievementStillMatches(link:ProjectAchievementLink,card:AchievementProofCard,owner:string,digest:string):boolean{
 const candidate=makeProjectAchievementLink(card,owner,link.linkedOn,digest);
 return !!candidate&&validProjectAchievementLinks([link],owner)&&keys.every(k=>candidate[k as keyof ProjectAchievementLink]===link[k as keyof ProjectAchievementLink]);
}
export function applyProjectAchievementLinkChange(cards:ProjectCard[],original:ProjectCard,owner:string,link:ProjectAchievementLink,action:'add'|'remove'):{cards:ProjectCard[]}|{error:string}{
 const found=cards.filter(c=>c.id===original.id);
 if(found.length!==1||JSON.stringify(found[0])!==JSON.stringify(original)||original.archived)return {error:'This card changed. Reopen the current card.'};
 const prior=original.achievementLinks??[];
 if(!validProjectAchievementLinks(prior,owner)||!validProjectAchievementLinks([link],owner))return {error:'The saved achievement references could not be checked.'};
 let next:ProjectAchievementLink[];
 if(action==='add'){
  next=[...prior,link];
  if(!validProjectAchievementLinks(next,owner))return {error:'That memory is already linked or this card has twelve references.'};
 }else{
  if(!prior.some(p=>JSON.stringify(p)===JSON.stringify(link)))return {error:'This memory reference changed.'};
  next=prior.filter(p=>p.memoryId!==link.memoryId);
 }
 return {cards:cards.map(c=>c.id===original.id?{...c,achievementLinks:next}:c)};
}
