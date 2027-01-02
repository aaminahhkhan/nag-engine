import {validLearningPath} from './learningPath';
import {validProjectDate,type ProjectCard} from './projects';

export type LearningReadRequest={title:string};
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
export function parseLearningRead(message:string):LearningReadRequest|'clarify'|null {
 const m=/^(?:please )?(?:show (?:me )?(?:my )?learning (?:path|progress)|open (?:my )?learning path|what should i learn next)\s+for\b(.*)$/i.exec(message.trim().replace(/[?.!]$/,''));
 if(!m)return null;
 let title=m[1].trim();
 if(/^["“]/.test(title)){
   const quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(title);
   if(!quoted)return 'clarify';
   title=quoted[1]??quoted[2];
 }
 return title&&title.length<=100&&!/[\r\n;|"“”\u0000]/.test(title)?{title}: 'clarify';
}
export function learningReadMatches(cards:readonly ProjectCard[],request:LearningReadRequest,today:string):ProjectCard[]|null{
 if(!validProjectDate(today))return null;
 const matches=cards.filter(c=>c.kind==='project'&&!c.archived&&!c.completed&&key(c.title)===key(request.title));
 if(matches.length>8||new Set(matches.map(c=>c.id)).size!==matches.length||
   matches.some(c=>cards.filter(other=>other.id===c.id).length!==1||!validLearningPath(c.learningPath??[])||
      c.learningPath?.some(s=>s.completedOn&&s.completedOn>today)))return null;
 // Never silently choose between indistinguishable names and deadlines.
 const identities=matches.map(c=>JSON.stringify([key(c.title),c.dueDate]));
 if(new Set(identities).size!==identities.length)return null;
 return matches.slice().sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
}
