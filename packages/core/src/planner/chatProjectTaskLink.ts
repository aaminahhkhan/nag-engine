import {savedTaskLookupIntent,type SavedTaskQuery,type SavedTaskRow} from './chatSavedTaskLookup';
import {MAX_PROJECT_TASK_LINKS,projectTaskLinkQuery,projectTaskLinkFromRow,validProjectTaskLinks} from './projectTaskLinks';
import {validProjectDate,type ProjectCard,type ProjectInput} from './projects';

export type ChatProjectTaskLinkRequest={cardKind:ProjectInput['kind'];title:string;taskName:string;taskDate:string};
export type ChatProjectTaskLinkSeed={owner:string;day:string;zone:string;original:ProjectCard;agendaLinkQuery:SavedTaskQuery;taskName:string;taskDate:string};
const key=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const exactTitle=(raw:string,max:number)=>{
 if(typeof raw!=='string')return null;
 const text=raw.trim(),quoted=/^(?:"([^"]+)"|“([^”]+)”)$/.exec(text),value=(quoted?.[1]??quoted?.[2]??text).trim();
 if(!value||value.length>max||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069;|"><“”]/u.test(value)||/^(?:it|that|everything|all tasks|my tasks|all cards)$/i.test(value))return null;
 return value;
};

/** Reserve explicit linking before task creation or a general Chat fallback.
 * A delimiter within a quoted literal name is not a second destination. */
export function parseChatProjectTaskLink(message:string,today:string):ChatProjectTaskLinkRequest|'clarify'|null{
 const text=message.trim(),prefix=/^(?:please\s+)?link\s+(?:(?:my|the)\s+)?(?:saved\s+)?(?:agenda\s+)?task\b/i.exec(text);
 if(!prefix)return null;
 if(!validProjectDate(today)||text.length>400||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069;|]/u.test(text))return 'clarify';
 const body=text.slice(prefix[0].length).replace(/^\s*:\s*|^\s+/,'').trim().replace(/[.!?]+$/,'').trim();
 let quote='',split=-1,delimiterLength=0,kind:ProjectInput['kind']|undefined;
 for(let i=0;i<body.length;i++){
  const ch=body[i];
  if(quote){if(ch===quote)quote='';continue;}
  if(ch==='"'||ch==='“'){quote=ch==='“'?'”':ch;continue;}
  if(ch==='”')return 'clarify';
  const match=/^\s+to\s+(?:my\s+|the\s+)?(project|exam)\s+/i.exec(body.slice(i));
  if(match){if(split>=0)return 'clarify';split=i;delimiterLength=match[0].length;kind=match[1].toLowerCase() as ProjectInput['kind'];i+=delimiterLength-1;}
 }
 if(quote||split<0||!kind)return 'clarify';
 const source=body.slice(0,split).trim(),card=exactTitle(body.slice(split+delimiterLength),100);
 if(!card||!source||(!/^["“]/.test(source)&&/\b(?:and then|also|plus|or)\b/i.test(source)))return 'clarify';
 const lookup=savedTaskLookupIntent('Find task: '+source,today);
 if(lookup?.kind!=='lookup')return 'clarify';
 const taskName=lookup.query.title;
 if(!exactTitle(taskName,120))return 'clarify';
 const taskDate=lookup.query.start===lookup.query.end?lookup.query.start:'';
 const query=projectTaskLinkQuery(taskName,taskDate,today);
 if(!query||JSON.stringify(query)!==JSON.stringify(lookup.query))return 'clarify';
 return {cardKind:kind,title:card,taskName,taskDate};
}
const validRequest=(request:ChatProjectTaskLinkRequest,day:string)=>
 (request.cardKind==='exam'||request.cardKind==='project')&&exactTitle(request.title,100)===request.title&&exactTitle(request.taskName,120)===request.taskName&&typeof request.taskDate==='string'&&!!projectTaskLinkQuery(request.taskName,request.taskDate,day);

export function chatProjectTaskLinkCards(cards:readonly ProjectCard[],request:ChatProjectTaskLinkRequest,owner:string,day:string):ProjectCard[]|null{
 if(!owner||!validRequest(request,day))return null;
 const matches=cards.filter(c=>c.kind===request.cardKind&&key(c.title)===key(request.title));
 if(!matches.length||matches.length>8||matches.some(c=>c.archived||c.completed||cards.filter(row=>row.id===c.id).length!==1||!validProjectTaskLinks(c.taskLinks??[],owner)||(c.taskLinks?.length??0)>=MAX_PROJECT_TASK_LINKS))return null;
 // These are the actual fields presented in the existing card picker. A
 // hidden ID/ordinal cannot resolve two otherwise indistinguishable cards.
 const visible=matches.map(c=>JSON.stringify([key(c.title),c.dueDate,c.nextStep,c.kind,c.kind==='exam'?c.studyPlan?.sessions.length??0:c.learningPath?.length??0,c.progress.length]));
 if(new Set(visible).size!==matches.length)return null;
 return matches;
}

export function makeChatProjectTaskLinkSeed(card:ProjectCard,request:ChatProjectTaskLinkRequest,owner:string,day:string,zone:string):ChatProjectTaskLinkSeed{
 return {owner,day,zone,original:card,taskName:request.taskName,taskDate:request.taskDate,agendaLinkQuery:projectTaskLinkQuery(request.taskName,request.taskDate,day)!};
}
export function verifyChatProjectTaskLinkSeed(seed:ChatProjectTaskLinkSeed|undefined,owner:string,day:string,zone:string,cards:readonly ProjectCard[]):ProjectCard|null{
 if(!seed||!owner||!zone||seed.owner!==owner||seed.day!==day||seed.zone!==zone||!validProjectDate(day))return null;
 if(!seed.original)return null;
 const request={cardKind:seed.original.kind,title:seed.original.title,taskName:seed.taskName,taskDate:seed.taskDate};
 const matches=chatProjectTaskLinkCards(cards,request,owner,day),query=projectTaskLinkQuery(seed.taskName,seed.taskDate,day);
 if(!matches||!query||JSON.stringify(query)!==JSON.stringify(seed.agendaLinkQuery))return null;
 const same=matches.filter(card=>card.id===seed.original.id&&JSON.stringify(card)===JSON.stringify(seed.original));
 return same.length===1?same[0]:null;
}

/** Confirmation must still identify the exact requested name and optional date.
 * An explicit user-selected date may narrow a date-free search, never widen it. */
export function chatProjectTaskLinkCandidateMatches(seed:ChatProjectTaskLinkSeed,row:SavedTaskRow,owner:string):boolean{
 const query=seed.agendaLinkQuery;
 return seed.owner===owner&&!!query&&key(row.title)===key(query.title)&&row.day>=query.start&&row.day<=query.end&&!!projectTaskLinkFromRow(row,owner);
}
