import {parseLearningRoadmap,type LearningRoadmapRow} from './learningRoadmap';
import {validProjectDate,type ProjectCard} from './projects';

export type ChatLearningRoadmapRequest={title:string;text:string;rows:LearningRoadmapRow[]};
export type ChatLearningRoadmapIntent={kind:'review';request:ChatLearningRoadmapRequest}|{kind:'clarify';error:string};
const nameKey=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();

/** Only an explicit learning-roadmap capture command; never reinterpret
 * general task creation, learning questions or project creation. */
export function parseChatLearningRoadmap(message:string):ChatLearningRoadmapIntent|null{
  const prefix=/^(?:please\s+)?(?:add|draft)\s+(?:learning steps|a learning roadmap|learning roadmap)\b\s*/i.exec(message.trim());
  if(!prefix)return null;
  const rest=message.trim().slice(prefix[0].length);
  const match=/^(?:to|for)\s+(?:my\s+)?(?:"([^"]+)"|“([^”]+)”|([^:]+))\s*:\s*([\s\S]*)$/i.exec(rest);
  if(!match)return {kind:'clarify',error:'Tell me the exact existing project name, then a colon and your learning steps.'};
  const title=(match[1]??match[2]??match[3]).trim(),text=match[4].trim();
  if(!title||title.length>100)return {kind:'clarify',error:'Use the exact saved project name (up to 100 characters).'};
  const parsed=parseLearningRoadmap(text);
  return 'error'in parsed?{kind:'clarify',error:parsed.error}:{kind:'review',request:{title,text,rows:parsed.rows}};
}
export function chatLearningRoadmapMatches(cards:readonly ProjectCard[],title:string):ProjectCard[]{
  const counts=new Map<string,number>();
  for(const card of cards)counts.set(card.id,(counts.get(card.id)??0)+1);
  return cards.filter(card=>card.kind==='project'&&!card.completed&&nameKey(card.title)===nameKey(title)&&counts.get(card.id)===1);
}
/** Local navigation draft only. The editor still owns the explicit selected
 * review and exact current-card CAS on confirmation. */
export type ChatLearningRoadmapSeed={owner:string;day:string;zone:string;original:ProjectCard;text:string};
export function verifyChatLearningRoadmapSeed(seed:ChatLearningRoadmapSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):string|null{
  if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectDate(day)||!seed.original||typeof seed.text!=='string')return null;
  const matches=cards.filter(card=>card.id===seed.original.id);
  if(matches.length!==1||matches[0].kind!=='project'||matches[0].completed||JSON.stringify(matches[0])!==JSON.stringify(seed.original))return null;
  if('error'in parseLearningRoadmap(seed.text))return null;
  return seed.text;
}
