import { validProjectDate, type ProjectInput } from './projects';
import {resolveChatTaskDay,CHAT_WEEKDAY_SOURCE,CHAT_NAMED_DATE_SOURCE,normalizeChatNamedDate,hasChatCalendarDateHint} from './chatTimeWords';

const months = 'January February March April May June July August September October November December'.split(' ');
const gradeNames: Record<string,string> = {'9':'Grade 9','9th':'Grade 9','ix':'Grade 9','10':'Grade 10','10th':'Grade 10','x':'Grade 10',
  '11':'First year','11th':'First year','xi':'First year','1st year':'First year','first year':'First year',
  '12':'Second year','12th':'Second year','xii':'Second year','2nd year':'Second year','second year':'Second year'};
const testRequest = /\b(?:i\s+)?(?:need to|have to|must|want to|(?:i['’]ll|i will))\s+(?:make|prepare|draft|write|create)\s+(?:new\s+|some\s+|a\s+)?(?:tests?|papers?|quizzes|exams?)\s+for\s+/i;
const ownExams = /\b(?:my (?:own )?(?:upcoming )?(?:exams?|papers?|finals)|i have (?:my (?:own )?)?(?:exams?|finals))\b/i;

export type WorkloadCapture = { items: ProjectInput[]; needsSubjects: boolean };

function absoluteCardDate(value:string):string|null {
 const text=value.trim(),dueDate=normalizeChatNamedDate(text)??text;
 return validProjectDate(dueDate)?dueDate:null;
}

/** The same profile-calendar wording policy applies to project and exam
 * cards: a clear upcoming weekday is exact, but this/next or a same-day
 * weekday presents two explicit choices. */
function resolveCardDate(phrase:string,today:string):{dueDate:string;dateChoices:string[]}|null{
 if(!validProjectDate(today))return null;
 const lower=phrase.trim().toLowerCase().replace(/^on /,'');
 const abs=absoluteCardDate(lower);
 if(abs)return {dueDate:abs,dateChoices:[]};
 if(lower==='today'||lower==='tomorrow'){
  const dueDate=resolveChatTaskDay(lower,today);return dueDate?{dueDate,dateChoices:[]}:null;
 }
 const match=new RegExp('^(?:(next|this) )?('+CHAT_WEEKDAY_SOURCE+')$','i').exec(lower);
 if(!match)return null;
 const dayNames=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
 const origin=new Date(today+'T00:00:00Z'),delta=(dayNames.indexOf(match[2])-origin.getUTCDay()+7)%7;
 const plus=(n:number)=>{const day=new Date(origin);day.setUTCDate(day.getUTCDate()+n);return day.toISOString().slice(0,10);};
 if(!match[1]&&delta>0)return {dueDate:plus(delta),dateChoices:[]};
 const first=match[1]==='next'&&delta===0?7:delta;
 return {dueDate:'',dateChoices:[plus(first),plus(first+7)].filter(validProjectDate)};
}

// Keep a month-only announcement undated. Accept only unambiguous complete dates.
function datedPersonalExam(text: string): ProjectInput | null {
  const found = new RegExp('^(?:my (.{1,90}?) (?:is|are)|i have (?:an? |my )?(.{1,90}?)(?: is| are)?) on (\\d{4}-\\d{2}-\\d{2}|'+CHAT_NAMED_DATE_SOURCE+')[.!]?$','i').exec(text);
  if (!found) return null;
  const name = (found[1] ?? found[2]).trim();
  if (!/\b(?:exam|exams|finals)\b$/i.test(name) || /^to\b/i.test(name) || !/^[\p{L}\p{N} .&'-]+$/u.test(name)
    || /\b(?:no|not|cancelled|canceled|student(?:s)?|classes|scheduled for)\b/i.test(name)) return null;
  const dueDate=absoluteCardDate(found[3]);
  if(!dueDate)return null;
  return { kind:'exam', title:name[0].toUpperCase() + name.slice(1), dueDate, nextStep:'' };
}

export function captureWorkload(input: string): WorkloadCapture | null {
  const text = input.trim().replace(/\s+/g,' ');
  if (!text || text.length > 1500) return null;
  const datedExam = datedPersonalExam(text);
  if (datedExam) return {items:[datedExam], needsSubjects:true};
  const results: ProjectInput[] = [];
  const teaching = testRequest.exec(text);
  const personal = ownExams.exec(text);
  if (teaching) {
    const before = text.slice(Math.max(0, teaching.index - 12),teaching.index);
    if (!/\b(?:don['’]t|do not|no longer)\s*$/i.test(before)) {
      const after = text.slice(teaching.index+teaching[0].length);
      // Only pick up grade names in the direct object of “tests for …”.
      const names = /^(?:(?:(?:grade|class)\s+)?(?:second year|first year|[12](?:st|nd) year|9th|10th|11th|12th|xii|xi|ix|x|9|10|11|12)\b(?:\s*,\s*(?:and\s+)?|\s*(?:&|and)\s*|\s+)?)+/i.exec(after)?.[0] ?? '';
      const ids = names.match(/\b(?:second year|first year|[12](?:st|nd) year|9th|10th|11th|12th|xii|xi|ix|x|9|10|11|12)\b/gi) ?? [];
      const grades = [...new Set(ids.map(id=>gradeNames[id.toLowerCase()]))];
      const continued = personal ? text.slice(0,personal.index) : text;
      const secondTerm = /\b(?:second|2nd) term\b/i.test(continued);
      if (grades.length) grades.forEach(grade=>results.push({kind:'project',title:grade+': draft '+(secondTerm?'second-term ':'')+'test',dueDate:'',nextStep:''}));
    }
  }
  const teachingArea = personal ? text.slice(0,personal.index) : text;
  if (results.length && /\b(?:make them prepare|help (?:them|my students) prepare|prepare (?:them|my students))\s+for\s+(?:the\s+)?board\b/i.test(teachingArea)) {
    results.push({kind:'project',title:'Plan board prep for students',dueDate:'',nextStep:''});
  }
  if (personal) {
    const before = text.slice(Math.max(0,personal.index-24),personal.index);
    const after = text.slice(personal.index+personal[0].length);
    if (!/\b(?:not|don['’]t have|finished|done with)\s*$/i.test(before) &&
        !/^\s*(?:are|were)\s+(?:over|done|finished)\b/i.test(after)) {
      const monthMatch = new RegExp('^\\s*(?:(?:are|will be|are scheduled)\\s+)?(?:in|this|next)\\s+('+months.join('|')+')\\b','i').exec(after);
      const month = months.find(value=>value.toLowerCase()===monthMatch?.[1].toLowerCase());
      if (results.length || month || /\b(?:prepare|study|revise)\b/i.test(after)) {
        results.push({kind:'exam',title: month ? month + (/\bfinals\b/i.test(personal[0]) ? ' finals' : ' exams') : 'My exams',dueDate:'',nextStep:''});
      }
    }
  }
  if (!results.length) return null;
  return {items:results.slice(0,6), needsSubjects:results.some(item=>item.kind==='exam')};
}

// A personal announcement is always an editable draft. Relative dates are
// anchored to the current profile calendar; ambiguous weekday language
// produces explicit options rather than silently picking a week.
export type RelativeExamCapture={item:ProjectInput;phrase:string;dateChoices:string[];needsTitle:boolean};
export function captureRelativeExam(input:string,today:string):RelativeExamCapture|null{
 if(!validProjectDate(today))return null;
 const text=input.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const pattern=new RegExp('^(?:my (.{1,90}?) (?:is|are)|i have (?:an? |my )?(.{1,90}?)(?: is| are)?) (today|tomorrow|(?:on )?(?:(?:next|this) )?'+CHAT_WEEKDAY_SOURCE+')$','i');
 const m=pattern.exec(text);
 if(!m)return null;
 const name=(m[1]??m[2]).trim();
 if(!/\b(?:exam|exams|final|finals)$/i.test(name)||! /^[\p{L}\p{N} .&'-]+$/u.test(name)||/\b(?:no|not|cancelled|canceled|student(?:s)?|classes|scheduled for|make|prepare a)\b/i.test(name)||/^to\b/i.test(name))return null;
 const title=name[0].toUpperCase()+name.slice(1),phrase=m[3];
 const needsTitle=/^(?:exam|exams|final|finals)$/i.test(name);
 const resolved=resolveCardDate(phrase,today);
 if(!resolved)return null;
 const {dueDate,dateChoices}=resolved;
 return {item:{kind:'exam',title,dueDate,nextStep:''},phrase,dateChoices,needsTitle};
}

/** Explicit project / learning-goal capture. A card is not a task or an
 * alarm; only the card's authored title, optional deadline and next step are
 * proposed. A malformed explicit request cannot fall through to Add Task. */
export type ProjectChatCapture={kind:'draft';item:ProjectInput;phrase:string|null;dateChoices:string[]}|{kind:'clarify'};
export function captureProjectDraft(input:string,today:string):ProjectChatCapture|null{
 if(!validProjectDate(today))return null;
 const original=input.trim(),text=original.replace(/\s+/g,' ');
 const explicit=/^(?:please )?(?:add|create) (?:a )?(?:project|goal)\s*[:–-]\s*(.*)$/i.exec(text);
 const natural=/^(?:my (.{1,100}? project) (?:is )?due|i have (?:a |an |my )?(.{1,100}? project) (?:is )?due) (.+)$/i.exec(text.replace(/[.!?]+$/,''));
 if(!explicit&&!natural)return /^(?:please )?(?:add|create) (?:a )?(?:project|goal)$/i.test(text)||/^(?:my project is due|i have a project due)\b/i.test(text)?{kind:'clarify'}:null;
 let title='',phrase:string|null=null,nextStep='';
 if(explicit){
  if(/[\r\n]/.test(original))return {kind:'clarify'};
  // Semicolons are only the deliberate next-step separator. Don't turn a
  // series of mixed requests into one card or guess an unspecified date.
  const parts=explicit[1].split(';').map(part=>part.trim());
  if(parts.length>2||!parts[0])return {kind:'clarify'};
  if(parts.length===2){
   const step=/^next(?: step)?\s*:\s*(.+)$/i.exec(parts[1]);
   if(!step||step[1].length>200)return {kind:'clarify'};
   nextStep=step[1].trim();
  }
  const due=/^(.+?)\s+due\s+(.+)$/i.exec(parts[0]);
  title=(due?.[1]??parts[0]).trim();phrase=due?.[2]??null;
  if(!phrase&&(hasChatCalendarDateHint(title)||/\bdue$/i.test(title)||new RegExp('\\b(?:today|tomorrow|yesterday|(?:next|this) (?:week|month|year|'+CHAT_WEEKDAY_SOURCE+')|'+CHAT_WEEKDAY_SOURCE+'|\\d{4}-\\d{2}-\\d{2})$','i').test(title)))return {kind:'clarify'};
 }else{
  title=(natural![1]??natural![2]).trim();phrase=natural![3];
  if(!/^[\p{L}\p{N} .&'’-]+$/u.test(title)||/^to\b/i.test(title)||/\b(?:no|not|cancelled|canceled|student(?:s)?|classes|finished)\b/i.test(title))return null;
  title=title[0].toUpperCase()+title.slice(1);
 }
 if(!title||title.length>100||/^due\b/i.test(title)||/[\r\n;]/.test(title)||/^(?:(?:a|an|my) )?(?:project|goal)$/i.test(title))return {kind:'clarify'};
 if(!phrase)return {kind:'draft',item:{kind:'project',title,dueDate:'',nextStep},phrase:null,dateChoices:[]};
 const resolved=resolveCardDate(phrase.replace(/[.!?]+$/,''),today);
 if(!resolved||resolved.dueDate&&resolved.dueDate<today)return {kind:'clarify'};
 const {dueDate,dateChoices}=resolved;
 return {kind:'draft',item:{kind:'project',title,dueDate,nextStep},phrase,dateChoices};
}

export type CardBatchRow={item:ProjectInput;phrase:string|null;dateChoices:string[];needsTitle:boolean};
export type CardBatchCapture={kind:'draft';rows:CardBatchRow[]}|{kind:'clarify'};

/** Multiple authored cards in one review. Only explicit separated clauses;
 * never silently accept just the first named exam or convert a task to a card. */
export function captureCardBatch(input:string,today:string,minimum:1|2=2):CardBatchCapture|null{
 const text=input.trim();
 const explicit=/^(?:please )?(?:add|create|draft) (?:cards|exams and projects)\s*:\s*/i.exec(text);
 const contents=explicit?text.slice(explicit[0].length):text;
 const clauses=contents.split(/;|\r?\n/).map(part=>part.trim());
 const naturalCandidate=clauses.length>=minimum&&clauses.every(part=>
  /^(?:my |i have ).*\b(?:exam|exams|final|finals|project)\b/i.test(part)||
  /^(?:please )?(?:add|create) (?:a )?(?:project|goal)\s*[:–-]/i.test(part));
 if(!explicit&&!naturalCandidate)return /^(?:please )?(?:add|create|draft) (?:cards|exams and projects)[.!?]?$/i.test(text)?{kind:'clarify'}:null;
 if(!validProjectDate(today)||text.length>1500||clauses.length<minimum||clauses.length>6||clauses.some(x=>!x))return {kind:'clarify'};
 const rows:CardBatchRow[]=[];
 for(const clause of clauses){
  const typed=explicit?/^(exam|project|goal)\s*:\s*(.+)$/i.exec(clause):null;
  if(explicit&&!typed)return {kind:'clarify'};
  if(typed){
   const kind=typed[1].toLowerCase()==='exam'?'exam':'project';
   const parts=typed[2].split('|').map(x=>x.trim());
   if(parts.length>2||!parts[0]||parts.length===2&&!/^next(?: step)?\s*:\s*\S/i.test(parts[1]))return {kind:'clarify'};
   const value=captureProjectDraft('Add project: '+parts.join('; '),today);
   if(value?.kind!=='draft'||kind==='exam'&&/^(?:my )?(?:own )?(?:exam|exams|final|finals)$/i.test(value.item.title))return {kind:'clarify'};
   rows.push({item:{...value.item,kind},phrase:value.phrase,dateChoices:value.dateChoices,needsTitle:false});
   continue;
  }
  const relative=captureRelativeExam(clause,today);
  if(relative){rows.push({item:relative.item,phrase:relative.phrase,dateChoices:relative.dateChoices,needsTitle:relative.needsTitle});continue;}
  const absolute=datedPersonalExam(clause);
  if(absolute){if(absolute.dueDate<today)return {kind:'clarify'};rows.push({item:absolute,phrase:absolute.dueDate,dateChoices:[],needsTitle:false});continue;}
  const project=captureProjectDraft(clause,today);
  if(project?.kind!=='draft')return {kind:'clarify'};
  rows.push({item:project.item,phrase:project.phrase,dateChoices:project.dateChoices,needsTitle:false});
 }
 return {kind:'draft',rows};
}
