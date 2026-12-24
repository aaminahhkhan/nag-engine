import { validProjectDate, type ProjectInput } from './projects';
import {resolveChatTaskDay,CHAT_WEEKDAY_SOURCE} from './chatTimeWords';

const months = 'January February March April May June July August September October November December'.split(' ');
const gradeNames: Record<string,string> = {'9':'Grade 9','9th':'Grade 9','ix':'Grade 9','10':'Grade 10','10th':'Grade 10','x':'Grade 10',
  '11':'First year','11th':'First year','xi':'First year','1st year':'First year','first year':'First year',
  '12':'Second year','12th':'Second year','xii':'Second year','2nd year':'Second year','second year':'Second year'};
const testRequest = /\b(?:i\s+)?(?:need to|have to|must|want to|(?:i['’]ll|i will))\s+(?:make|prepare|draft|write|create)\s+(?:new\s+|some\s+|a\s+)?(?:tests?|papers?|quizzes|exams?)\s+for\s+/i;
const ownExams = /\b(?:my (?:own )?(?:upcoming )?(?:exams?|papers?|finals)|i have (?:my (?:own )?)?(?:exams?|finals))\b/i;

export type WorkloadCapture = { items: ProjectInput[]; needsSubjects: boolean };

// Keep a month-only announcement undated. Accept only unambiguous complete dates.
function datedPersonalExam(text: string): ProjectInput | null {
  const found = /^(?:my (.{1,90}?) (?:is|are)|i have (?:an? |my )?(.{1,90}?)(?: is| are)?) on (\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)? [A-Za-z]+ \d{4})[.!]?$/i.exec(text);
  if (!found) return null;
  const name = (found[1] ?? found[2]).trim();
  if (!/\b(?:exam|exams|finals)\b$/i.test(name) || /^to\b/i.test(name) || !/^[\p{L}\p{N} .&'-]+$/u.test(name)
    || /\b(?:no|not|cancelled|canceled|student(?:s)?|classes|scheduled for)\b/i.test(name)) return null;
  const dateText = found[3];
  const parts = /^(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]+) (\d{4})$/i.exec(dateText);
  const month = parts ? months.findIndex(m=>m.toLowerCase() === parts[2].toLowerCase()) + 1 : 0;
  const dueDate = parts && month
    ? `${parts[3]}-${String(month).padStart(2, '0')}-${parts[1].padStart(2, '0')}`
    : dateText;
  if (!validProjectDate(dueDate)) return null;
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
 const title=name[0].toUpperCase()+name.slice(1),phrase=m[3],lower=phrase.toLowerCase().replace(/^on /,'');
 const needsTitle=/^(?:exam|exams|final|finals)$/i.test(name);
 let dueDate='',dateChoices:string[]=[];
 if(lower==='today'||lower==='tomorrow')dueDate=resolveChatTaskDay(lower,today)??'';
 else{
  const qualifier=/^(next|this) /.exec(lower)?.[1],weekday=lower.replace(/^(next|this) /,'');
  const target=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(weekday);
  if(target<0)return null;
  const origin=new Date(today+'T00:00:00Z'),delta=(target-origin.getUTCDay()+7)%7;
  const plus=(days:number)=>{const date=new Date(origin);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
  if(!qualifier&&delta>0)dueDate=resolveChatTaskDay('on '+weekday,today)??'';
  else{
   const first=qualifier==='next'&&delta===0?7:delta;
   dateChoices=[plus(first),plus(first+7)].filter(validProjectDate);
  }
 }
 if(!dueDate&&!dateChoices.length)return null;
 return {item:{kind:'exam',title,dueDate,nextStep:''},phrase,dateChoices,needsTitle};
}
