import {chapterIdentityKey,chapterSubjectKey} from './chapterIdentity';
import { validProjectDate, type ProjectCard, type ProjectProgress, type RevisionQuestion } from './projects';
import { studyMinutes, validateStudySession, type StudySession } from './studyWeek';

export type ChapterDifficulty = 'easy' | 'medium' | 'hard';
export type ChapterStatus = 'not-started' | 'learning' | 'reviewed';
export const chapterConfidenceLabels={low:'Needs practice',medium:'Getting there',high:'Confident'} as const;
export const chapterStudyMethodLabels={read:'Read and annotate',recall:'Active recall',practice:'Practice problems',teach:'Explain it back',mixed:'Mixed practice'} as const;
export type ChapterConfidence=keyof typeof chapterConfidenceLabels;
export type ChapterStudyMethod=keyof typeof chapterStudyMethodLabels;
export const validChapterConfidence=(value:unknown):value is ChapterConfidence=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(chapterConfidenceLabels,value);
export const validChapterStudyMethod=(value:unknown):value is ChapterStudyMethod=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(chapterStudyMethodLabels,value);
export type ExamChapter = {
  id: string; subject: string; title: string; estimatedMinutes: number;
  difficulty: ChapterDifficulty; status: ChapterStatus; confidence?:ChapterConfidence;studyMethod?:ChapterStudyMethod;
};
export type RevisionSchedule = { stage: number; dueOn: string; lastReviewedOn: string };
export type RevisionAnswer = { question: RevisionQuestion; recalled: boolean; selectedChoice?:number };
export type RevisionRound = {
  id: string; day: string; timeZone: string; answers: RevisionAnswer[];
};
const intervals = [1, 3, 7, 14, 30];
const difficulties = ['easy', 'medium', 'hard'];
const statuses = ['not-started', 'learning', 'reviewed'];

export function validateExamChapter(input: {id:string;subject:string;title:string;minutes:string;difficulty:ChapterDifficulty;status:ChapterStatus;confidence?:ChapterConfidence;studyMethod?:ChapterStudyMethod}): {value:ExamChapter}|{error:string} {
  const subject=input.subject.trim(), title=input.title.trim();
  if (!input.id || !subject || subject.length>60 || !title || title.length>100)
    return {error:'Enter a subject and chapter name.'};
  const estimatedMinutes=studyMinutes(input.minutes, 1440);
  if(estimatedMinutes===null)return {error:'Estimate between 1 and 1440 minutes.'};
  if(!difficulties.includes(input.difficulty)||!statuses.includes(input.status))return {error:'Choose a difficulty and progress state.'};
  if(input.confidence!==undefined&&!validChapterConfidence(input.confidence))return {error:'Choose a valid self-reported confidence or leave it unset.'};
  if(input.studyMethod!==undefined&&!validChapterStudyMethod(input.studyMethod))return {error:'Choose a valid study method or leave it unset.'};
  return {value:{id:input.id,subject,title,estimatedMinutes,difficulty:input.difficulty,status:input.status,...(input.confidence?{confidence:input.confidence}:{}),...(input.studyMethod?{studyMethod:input.studyMethod}:{})}};
}

export function validExamChapter(value: unknown): value is ExamChapter {
  const c=value as ExamChapter;
  return !!c && typeof c.id==='string' && !!c.id && typeof c.subject==='string' && typeof c.title==='string' &&
    typeof c.estimatedMinutes==='number' && Number.isInteger(c.estimatedMinutes) &&
    'value' in validateExamChapter({...c,minutes:String(c.estimatedMinutes)});
}
export function validRevisionSchedule(value:unknown):value is RevisionSchedule {
  const s=value as RevisionSchedule;
  return !!s && Number.isInteger(s.stage) && s.stage>=0 && s.stage<=intervals.length &&
    typeof s.dueOn==='string' && validProjectDate(s.dueOn) && typeof s.lastReviewedOn==='string' &&
    validProjectDate(s.lastReviewedOn) && s.dueOn>s.lastReviewedOn;
}
export function validRevisionChoices(choices:unknown,correct:unknown,answer:unknown):boolean{
  if(choices===undefined&&correct===undefined)return true; // legacy/manual recall
  return Array.isArray(choices)&&choices.length>=2&&choices.length<=4&&
    choices.every(c=>typeof c==='string'&&c.trim()===c&&!!c&&c.length<=200)&&
    new Set(choices.map(c=>c.toLowerCase())).size===choices.length&&
    typeof correct==='number'&&Number.isInteger(correct)&&correct>=0&&correct<choices.length&&choices[correct]===answer;
}
export function validRevisionAnswer(value:unknown):value is RevisionAnswer{
  const a=value as RevisionAnswer;
  if(!a||typeof a.recalled!=='boolean'||!validRevisionQuestion(a.question))return false;
  if(!a.question.choices)return a.selectedChoice===undefined;
  return typeof a.selectedChoice==='number'&&Number.isInteger(a.selectedChoice)&&a.selectedChoice>=0&&
    a.selectedChoice<a.question.choices.length&&a.recalled===(a.selectedChoice===a.question.correctChoice);
}
export function validRevisionQuestion(value:unknown):value is RevisionQuestion {
  const q=value as RevisionQuestion;
  return !!q && typeof q.id==='string' && !!q.id && typeof q.prompt==='string' && !!q.prompt.trim() &&
    q.prompt.length<=200 && typeof q.answer==='string' && !!q.answer.trim() && q.answer.length<=600 &&
    (q.explanation===undefined||typeof q.explanation==='string'&&q.explanation.trim()===q.explanation&&q.explanation.length>0&&q.explanation.length<=800) &&
    (q.chapterId===undefined || typeof q.chapterId==='string' && !!q.chapterId) &&
    (q.schedule===undefined || validRevisionSchedule(q.schedule))&&validRevisionChoices(q.choices,q.correctChoice,q.answer);
}
export function validRevisionRound(value:unknown):value is RevisionRound {
  const r=value as RevisionRound;
  return !!r && typeof r.id==='string' && !!r.id && typeof r.day==='string' && validProjectDate(r.day) &&
    typeof r.timeZone==='string' && !!r.timeZone && Array.isArray(r.answers) && r.answers.length>0 && r.answers.length<=500 &&
    r.answers.every(validRevisionAnswer) &&
    new Set(r.answers.map(a=>a.question.id)).size===r.answers.length;
}
export function revisionDue(question:RevisionQuestion, day:string):boolean {
  return validProjectDate(day) && (!question.schedule || question.schedule.dueOn<=day);
}
export type RevisionLibraryFilter='all'|'due'|'scheduled';
/** Search only the question text (never the hidden answer), preserve saved
 * order and return the exact set used for both the list and a new round. */
export function revisionLibraryCards(questions:readonly RevisionQuestion[],day:string,options:{chapterId?:string|null;query?:string;filter?:RevisionLibraryFilter}={}):RevisionQuestion[]{
  const words=(options.query??'').normalize('NFKC').toLowerCase().trim().split(/\s+/u).filter(Boolean);
  return questions.filter(question=>{
    if(options.chapterId&&question.chapterId!==options.chapterId)return false;
    const due=revisionDue(question,day);
    if(options.filter==='due'&&!due||options.filter==='scheduled'&&(due||!validProjectDate(day)))return false;
    const prompt=question.prompt.normalize('NFKC').toLowerCase();
    return words.every(word=>prompt.includes(word));
  });
}
function daysAfter(day:string, days:number):string {
  const date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
export function nextRevisionSchedule(question:RevisionQuestion, recalled:boolean, day:string):RevisionSchedule|undefined {
  // Early rehearsal and repeated same-day practice never advance the schedule.
  // An early miss is useful evidence, but cannot erase or postpone a due date.
  if(!revisionDue(question, day)||question.schedule?.lastReviewedOn===day)return question.schedule;
  const previous=question.schedule?.stage ?? 0;
  const stage=recalled?Math.min(intervals.length,previous+1):0;
  return {stage,lastReviewedOn:day,dueOn:daysAfter(day,recalled?intervals[stage-1]:1)};
}
export function sameRevisionQuestion(a:RevisionQuestion,b:RevisionQuestion):boolean {
  return a.id===b.id && a.prompt===b.prompt && a.answer===b.answer && a.explanation===b.explanation && a.chapterId===b.chapterId &&
    a.schedule?.stage===b.schedule?.stage && a.schedule?.dueOn===b.schedule?.dueOn &&
    a.schedule?.lastReviewedOn===b.schedule?.lastReviewedOn && a.correctChoice===b.correctChoice && JSON.stringify(a.choices)===JSON.stringify(b.choices);
}
/** Same question identity as the explicit batch editor: do not collapse code
 * punctuation or compatibility characters, but ignore casing and whitespace. */
export const revisionPromptKey=(text:string)=>text.trim().replace(/\s+/g,' ').toLowerCase();
export type RevisionQuestionChange=
  | {kind:'add';draft:RevisionQuestion}
  | {kind:'edit';original:RevisionQuestion;draft:RevisionQuestion}
  | {kind:'remove';original:RevisionQuestion};

/** Exact snapshot mutation. A missing or changed source cannot be recreated
 * by an old edit, and old history is never altered. */
export function applyRevisionQuestionChange(card:ProjectCard,change:RevisionQuestionChange):{card:ProjectCard}|{error:string}{
  const before=card.revisionQuestions??[];
  if(!before.every(validRevisionQuestion)||new Set(before.map(q=>q.id)).size!==before.length)
    return {error:'The saved recall cards could not be verified.'};
  const original=change.kind==='add'?null:change.original;
  const current=original?before.find(q=>q.id===original.id):undefined;
  if(original&&(!current||!sameRevisionQuestion(current,original)))
    return {error:'This recall card changed since you opened it. Cancel and reopen the saved card.'};
  if(change.kind==='remove')return {card:{...card,revisionQuestions:before.filter(q=>q.id!==change.original.id)}};
  const draft=change.draft;
  if(!draft||typeof draft.prompt!=='string'||typeof draft.answer!=='string'||(draft.explanation!==undefined&&typeof draft.explanation!=='string')||
    (draft.choices!==undefined&&(!Array.isArray(draft.choices)||draft.choices.some(x=>typeof x!=='string'))))
    return {error:'Check the question and answer.'};
  if(change.kind==='add'&&before.some(q=>q.id===draft.id)||original&&original.id!==draft.id)
    return {error:'This recall card ID is already used or changed. Open a fresh editor.'};
  const prompt=draft.prompt.trim(),choices=draft.choices?.map(c=>c.trim());
  const answer=choices?choices[draft.correctChoice??-1]??'':draft.answer.trim();
  const explanation=draft.explanation?.trim()||undefined;
  const sameContent=!!current&&current.prompt===prompt&&current.answer===answer&&current.correctChoice===draft.correctChoice&&JSON.stringify(current.choices)===JSON.stringify(choices);
  const saved:RevisionQuestion={id:draft.id,prompt,answer,explanation,chapterId:draft.chapterId,choices,correctChoice:draft.correctChoice,schedule:sameContent?current?.schedule:undefined};
  if(!validRevisionQuestion(saved))return {error:'Enter a question and answer, or distinct answer options with the correct one selected.'};
  if(saved.chapterId!==undefined&&card.chapters?.filter(c=>c.id===saved.chapterId).length!==1)
    return {error:'The selected chapter is no longer available. Choose another chapter.'};
  // Existing legacy duplicate prompts remain readable and editable without
  // creating another duplicate; new or renamed cards use the batch rule.
  if((!current||revisionPromptKey(current.prompt)!==revisionPromptKey(prompt))&&before.some(q=>q.id!==saved.id&&revisionPromptKey(q.prompt)===revisionPromptKey(prompt)))
    return {error:'That question is already saved. Edit the existing card instead, or use a distinct question.'};
  if(current&&sameRevisionQuestion(current,saved))return {card};
  return {card:{...card,revisionQuestions:current?before.map(q=>q.id===saved.id?saved:q):[...before,saved]}};
}

/** A custom practice set is exactly the cards selected, in selection order.
 * Do not silently substitute changed cards or truncate the reviewed set. */
export function reviewedRevisionSet(available:readonly RevisionQuestion[],selected:readonly RevisionQuestion[]):RevisionQuestion[]|null{
  if(!selected.length||selected.length>500||new Set(selected.map(q=>q.id)).size!==selected.length)return null;
  const index=new Map<string,RevisionQuestion>();
  for(const q of available){if(index.has(q.id))return null;index.set(q.id,q);}
  const exact:RevisionQuestion[]=[];
  for(const q of selected){const current=index.get(q.id);if(!current||!sameRevisionQuestion(current,q)||!validRevisionQuestion(current))return null;exact.push(current);}
  return exact;
}

export function revisionResultLabel(answers:readonly RevisionAnswer[]):'correct'|'recalled'|'recalled/correct'{
 const count=answers.filter(a=>!!a.question.choices).length;
 return count===0?'recalled':count===answers.length?'correct':'recalled/correct';
}
export function applyRevisionRound(card:ProjectCard, round:RevisionRound, today:string, zone:string):{card:ProjectCard}|{error:string} {
  if(!round.id || !validProjectDate(round.day) || round.day!==today || round.timeZone!==zone)
    return {error:'The LifeQuest calendar changed. Start a new round to log it on the right day.'};
  if(!validRevisionRound(round))return {error:'Finish a valid set of distinct questions first.'};
  const existing=card.progress.find(p=>p.id===round.id);
  const recalled=round.answers.filter(a=>a.recalled).length;
  const note=`Revision practice: ${recalled} of ${round.answers.length} ${revisionResultLabel(round.answers)}.`;
  if(existing)return existing.revisionRound && JSON.stringify(existing.revisionRound)===JSON.stringify(round)?{card}:{error:'This round ID is already used for another result.'};
  const questions=card.revisionQuestions??[];
  const byId=new Map(questions.map(q=>[q.id,q]));
  if(round.answers.some(a=>typeof a.recalled!=='boolean'||!byId.has(a.question.id)||!sameRevisionQuestion(byId.get(a.question.id)!,a.question)))
    return {error:'A question changed during the round. Start again; no review dates were changed.'};
  const paused=card.pausedRevision;
  if(paused?.id===round.id&&!pausedRevisionMatchesResult(paused,round))return {error:'The resumed result does not match the saved practice. Reopen the pause.'};
  const {pausedRevision:_pause,...rest}=card;
  const exactCard=paused?.id===round.id?rest:card;
  const grades=new Map(round.answers.map(a=>[a.question.id,a.recalled]));
  return {card:{...exactCard,revisionQuestions:questions.map(q=>grades.has(q.id)?{...q,schedule:nextRevisionSchedule(q,grades.get(q.id)!,round.day)}:q),
    progress:[{id:round.id,date:round.day,note,revisionRound:round},...card.progress]}};
}

export function chapterStudySummary(card:ProjectCard,chapter:ExamChapter,today:string) {
  const sessions=(card.studyPlan?.sessions??[]).filter(s=>s.chapterId===chapter.id);
  const studied=sessions.filter(s=>s.complete).reduce((n,s)=>n+s.minutes,0);
  const planned=sessions.filter(s=>!s.complete&&s.day>=today).reduce((n,s)=>n+s.minutes,0);
  const missed=sessions.filter(s=>!s.complete&&s.day<today).reduce((n,s)=>n+s.minutes,0);
  const questions=(card.revisionQuestions??[]).filter(q=>q.chapterId===chapter.id);
  return {studied,planned,missed,remaining:Math.max(0,chapter.estimatedMinutes-studied-planned),
    due:questions.filter(q=>revisionDue(q,today)).length,questions:questions.length};
}
export type SyllabusSubjectSummary={key:string;label:string;chapters:ExamChapter[];reviewed:number;learning:number;notStarted:number;estimated:number;studied:number;planned:number;missed:number;unplanned:number;due:number};
/** Subject labels follow the same identity already used by the chapter
 * editor. Only exact chapter-linked minutes and saved recall dates count;
 * a manually Reviewed label is not a grade or recorded study. */
export function syllabusSubjectSummaries(card:ProjectCard,today:string):SyllabusSubjectSummary[]|null {
  const chapters=card.chapters??[];
  if(card.kind!=='exam'||!validProjectDate(today)||chapters.some(chapter=>!validExamChapter(chapter))||new Set(chapters.map(c=>c.id)).size!==chapters.length)return null;
  const groups=new Map<string,SyllabusSubjectSummary>();
  for(const chapter of chapters){
    const key=chapterSubjectKey(chapter.subject);
    const group=groups.get(key)??{key,label:chapter.subject,chapters:[],reviewed:0,learning:0,notStarted:0,estimated:0,studied:0,planned:0,missed:0,unplanned:0,due:0};
    const summary=chapterStudySummary(card,chapter,today);
    group.chapters.push(chapter);
    if(chapter.status==='reviewed')group.reviewed++;
    else if(chapter.status==='learning')group.learning++;
    else group.notStarted++;
    group.estimated+=chapter.estimatedMinutes;group.studied+=summary.studied;
    group.planned+=summary.planned;group.missed+=summary.missed;group.due+=summary.due;
    if(chapter.status!=='reviewed')group.unplanned+=summary.remaining;
    groups.set(key,group);
  }
  return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label)||a.key.localeCompare(b.key));
}
export type SyllabusSubjectScope={key:string;chapterIds:string[]};
export function syllabusSubjectScope(card:ProjectCard,today:string,key:string):SyllabusSubjectScope|null{
  const subject=syllabusSubjectSummaries(card,today)?.find(row=>row.key===key);
  return subject?{key:subject.key,chapterIds:subject.chapters.map(c=>c.id).sort()}:null;
}
function validSyllabusSubjectScope(card:ProjectCard,today:string,scope:SyllabusSubjectScope|undefined):boolean{
  if(scope===undefined)return true;
  if(!scope||typeof scope.key!=='string'||!Array.isArray(scope.chapterIds)||!scope.chapterIds.length||new Set(scope.chapterIds).size!==scope.chapterIds.length)return false;
  const current=syllabusSubjectScope(card,today,scope.key);
  return !!current&&JSON.stringify(current.chapterIds)===JSON.stringify([...scope.chapterIds].sort());
}
/** A handpicked syllabus is an exact snapshot of the selected saved chapters.
 * No inferred numbering, unrelated subjects, or selection of an already
 * reviewed/no-longer-needed chapter. A changed estimate or preference is a
 * new review even when it happens not to change the visible proposed rows. */
export type SyllabusChapterScope={chapters:ExamChapter[]};
export function syllabusChapterScope(card:ProjectCard,today:string,selection:readonly ExamChapter[]):SyllabusChapterScope|null{
  if(!Array.isArray(selection)||!selection.length||!syllabusSubjectSummaries(card,today)||card.completed||
    selection.some(chapter=>!validExamChapter(chapter))||new Set(selection.map(c=>c.id)).size!==selection.length)return null;
  const current=new Map((card.chapters??[]).map(chapter=>[chapter.id,chapter]));
  if(selection.some(chapter=>{
    const saved=current.get(chapter.id);
    return !saved||JSON.stringify(saved)!==JSON.stringify(chapter)||saved.status==='reviewed'||chapterStudySummary(card,saved,today).remaining<=0;
  }))return null;
  return {chapters:selection.map(chapter=>({...chapter})).sort((a,b)=>a.id.localeCompare(b.id))};
}
function validSyllabusChapterScope(card:ProjectCard,today:string,scope:SyllabusChapterScope|undefined):boolean{
  return scope===undefined||!!scope&&!!syllabusChapterScope(card,today,scope.chapters);
}
export function addChapterSession(card:ProjectCard, chapterId:string, id:string, day:string, minutes:string, today:string):{card:ProjectCard}|{error:string} {
  if(card.kind!=='exam'||card.completed)return {error:'Reopen the exam before planning study.'};
  const chapter=card.chapters?.find(c=>c.id===chapterId);
  if(!chapter)return {error:'This chapter no longer exists.'};
  const checked=validateStudySession(day,minutes,today,card.dueDate);
  if('error' in checked)return checked;
  const plan=card.studyPlan??{targetMinutes:0,sessions:[]};
  const existing=plan.sessions.find(s=>s.id===id);
  if(existing)return existing.chapterId===chapterId&&existing.day===day&&existing.minutes===checked.minutes&&existing.studyMethod===chapter.studyMethod?{card}:{error:'This session ID is already used.'};
  if(!id)return {error:'Missing session ID.'};
  const session:StudySession={id,chapterId,day,minutes:checked.minutes,topic:`${chapter.subject}: ${chapter.title}`.slice(0,100),
    complete:false,onAgenda:true,reminderTime:null,...(chapter.studyMethod?{studyMethod:chapter.studyMethod}:{})};
  return {card:{...card,studyPlan:{...plan,sessions:[...plan.sessions,session]}}};
}

export function canRemoveChapter(card:ProjectCard,id:string):boolean {
  return !card.studyPlan?.sessions.some(s=>s.chapterId===id)&&!card.revisionQuestions?.some(q=>q.chapterId===id);
}

/** A review is tied to the exact saved chapter, not just its mutable name. */
export function applyReviewedChapter(card:ProjectCard,expected:ExamChapter|null,replacement:ExamChapter|null,today:string):{card:ProjectCard}|{error:string}{
 if(card.kind!=='exam'||card.completed)return {error:'Reopen the exam before editing its syllabus.'};
 const rows=card.chapters??[],id=expected?.id??replacement?.id;
 if(!id)return {error:'Choose a chapter first.'};
 const current=rows.find(c=>c.id===id);
 if(expected?JSON.stringify(current)!==JSON.stringify(expected):!!current)return {error:'That chapter changed. Reopen the saved chapter before editing.'};
 if(!replacement){
  if(!expected||!canRemoveChapter(card,id))return {error:'Keep chapters that have study sessions or revision cards.'};
  return {card:{...card,chapters:rows.filter(c=>c.id!==id)}};
 }
 if(replacement.id!==id||!validExamChapter(replacement))return {error:'The chapter is not valid.'};
 if((!current||chapterIdentityKey(current)!==chapterIdentityKey(replacement))&&rows.some(c=>c.id!==id&&chapterIdentityKey(c)===chapterIdentityKey(replacement)))
  return {error:'That subject and chapter name already exist. Edit the saved chapter instead.'};
 const chapters=current?rows.map(c=>c.id===id?replacement:c):[...rows,replacement];
 const studyPlan=card.studyPlan?{...card.studyPlan,sessions:card.studyPlan.sessions.map(s=>
   s.chapterId===id&&!s.complete&&s.day>=today?{...s,topic:(replacement.subject+': '+replacement.title).slice(0,100)}:s)}:undefined;
 // Existing plans retain the reviewed method snapshot; later chapter edits
 // only change the preference for new study blocks.
 return {card:{...card,chapters,...(studyPlan?{studyPlan}:{})}};
}

export type SyllabusAvailability={weekdays:number[];minutes:number;horizon:7|14|28;excludedDays:string[];subject?:SyllabusSubjectScope;selectedChapters?:SyllabusChapterScope};
export type SyllabusDraftRow={chapterId:string;subject:string;title:string;day:string;minutes:number;confidence?:ChapterConfidence;studyMethod?:ChapterStudyMethod};
export type SyllabusDraft={rows:SyllabusDraftRow[];unplannedMinutes:number};
export type SyllabusReview={day:string;zone:string;deadline:string;availability:SyllabusAvailability;draft:SyllabusDraft;ids:string[]};
const priority:Record<ChapterDifficulty,number>={hard:0,medium:1,easy:2};
const confidencePriority=(chapter:ExamChapter)=>chapter.confidence==='low'?0:chapter.confidence==='high'?2:1;

/** User-declared free minutes after non-study commitments. Existing study is
 * deducted across all active cards; date-only suggestions never guess a slot. */
export function proposeSyllabusPlan(cards:readonly ProjectCard[],cardId:string,today:string,availability:SyllabusAvailability):SyllabusDraft {
  const card=cards.find(c=>c.id===cardId);
  const empty={rows:[],unplannedMinutes:0};
  if(!card||card.kind!=='exam'||card.completed||!validProjectDate(today)||!validSyllabusSubjectScope(card,today,availability.subject)||
    !validSyllabusChapterScope(card,today,availability.selectedChapters)||!!availability.subject&&!!availability.selectedChapters)return empty;
  const included=availability.selectedChapters?new Set(availability.selectedChapters.chapters.map(c=>c.id)):availability.subject?new Set(availability.subject.chapterIds):null;
  const queue=(card.chapters??[]).filter(c=>c.status!=='reviewed'&&(!included||included.has(c.id))).map(chapter=>({chapter,left:chapterStudySummary(card,chapter,today).remaining}))
    .filter(c=>c.left>0).sort((a,b)=>priority[a.chapter.difficulty]-priority[b.chapter.difficulty]||confidencePriority(a.chapter)-confidencePriority(b.chapter)||
      a.chapter.subject.localeCompare(b.chapter.subject)||a.chapter.title.localeCompare(b.chapter.title)||a.chapter.id.localeCompare(b.chapter.id));
  const remaining=()=>queue.reduce((sum,c)=>sum+c.left,0);
  if(![7,14,28].includes(availability.horizon)||!Number.isInteger(availability.minutes)||availability.minutes<1||availability.minutes>240||
     !availability.weekdays.length||availability.weekdays.some(d=>!Number.isInteger(d)||d<1||d>7)||
     !validProjectDate(card.dueDate)||card.dueDate<=today)return {rows:[],unplannedMinutes:remaining()};
  const existingByDay=new Map<string,{minutes:number;count:number}>();
  for(const c of cards.filter(c=>!c.completed&&c.kind==='exam'))for(const s of c.studyPlan?.sessions??[]){
    if(s.complete||s.day<today)continue;
    const entry=existingByDay.get(s.day)??{minutes:0,count:0};
    entry.minutes+=s.minutes;entry.count++;existingByDay.set(s.day,entry);
  }
  const rows:SyllabusDraftRow[]=[];let cursor=0;
  for(let i=0;i<availability.horizon&&remaining()>0;i++){
    const day=daysAfter(today,i);
    if(day>=card.dueDate)break; // leave the exam day free
    const weekday=(new Date(day+'T00:00:00Z').getUTCDay()+6)%7+1;
    if(!availability.weekdays.includes(weekday)||availability.excludedDays.includes(day))continue;
    const existing=existingByDay.get(day)??{minutes:0,count:0};
    let budget=availability.minutes-existing.minutes-5*existing.count;
    for(let count=existing.count;count<3&&budget>5&&remaining()>0;count++){
      let picked=-1;
      for(let offset=0;offset<queue.length;offset++){
        const pos=(cursor+offset)%queue.length;if(queue[pos].left>0){picked=pos;break;}
      }
      if(picked<0)break;
      const candidate=queue[picked],minutes=Math.min(45,budget-5,candidate.left);
      if(minutes<1 || (minutes<10 && candidate.left>minutes))break;
      rows.push({chapterId:candidate.chapter.id,subject:candidate.chapter.subject,title:candidate.chapter.title,day,minutes,...(candidate.chapter.confidence?{confidence:candidate.chapter.confidence}:{}),...(candidate.chapter.studyMethod?{studyMethod:candidate.chapter.studyMethod}:{})});
      candidate.left-=minutes;budget-=minutes+5;cursor=(picked+1)%queue.length;
    }
  }
  return {rows,unplannedMinutes:remaining()};
}

export function applySyllabusReview(cards:ProjectCard[],cardId:string,review:SyllabusReview,today:string,zone:string):{cards:ProjectCard[]}|{error:string} {
  const card=cards.find(c=>c.id===cardId);
  if(!card||card.completed||card.kind!=='exam')return {error:'This exam is no longer active.'};
  if(review.day!==today||review.zone!==zone||review.deadline!==card.dueDate)return {error:'The calendar or exam date changed. Review the plan again.'};
  if(!review.draft.rows.length||review.ids.length!==review.draft.rows.length||new Set(review.ids).size!==review.ids.length||review.ids.some(id=>!id))
    return {error:'The review is incomplete.'};
  // Retry only the exact fully applied local plan. Partial IDs or changed rows
  // never become a second set of sessions.
  const matching=review.ids.map(id=>card.studyPlan?.sessions.find(s=>s.id===id));
  if(matching.some(Boolean)){
    if(matching.every((s,i)=>s&&s.chapterId===review.draft.rows[i].chapterId&&s.day===review.draft.rows[i].day&&s.minutes===review.draft.rows[i].minutes&&s.studyMethod===review.draft.rows[i].studyMethod&&s.topic===(review.draft.rows[i].subject+': '+review.draft.rows[i].title).slice(0,100)))
      return {cards};
    return {error:'A saved session changed. Reopen the current plan before trying again.'};
  }
  if(!validSyllabusSubjectScope(card,today,review.availability.subject))return {error:'The selected subject changed. Review its current chapters first.'};
  if(!validSyllabusChapterScope(card,today,review.availability.selectedChapters)||!!review.availability.subject&&!!review.availability.selectedChapters)return {error:'The selected chapters changed. Choose the current chapters and review again.'};
  const fresh=proposeSyllabusPlan(cards,cardId,today,review.availability);
  if(JSON.stringify(fresh)!==JSON.stringify(review.draft))return {error:'Study needs or availability changed. Review the new plan first.'};
  let next=card;
  for(let i=0;i<review.draft.rows.length;i++){
    const r=review.draft.rows[i];
    const result=addChapterSession(next,r.chapterId,review.ids[i],r.day,String(r.minutes),today);
    if('error'in result)return result;
    next=result.card;
  }
  return {cards:cards.map(c=>c.id===cardId?next:c)};
}

/** Only user-saved, active cards; never invent a syllabus or a next review. */
export function dueRevisionCards(cards:readonly ProjectCard[],today:string) {
  return cards.filter(c=>!c.completed)
    .map(c=>({id:c.id,title:c.title,deadline:c.dueDate,due:(c.revisionQuestions??[]).filter(q=>revisionDue(q,today)).length}))
    .filter(c=>c.due>0)
    .sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999')||b.due-a.due||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}

/** Shuffle presentation only; grading uses the original option identity. */
export function revisionChoiceOrder(question:RevisionQuestion,random:()=>number=Math.random):number[]{
  const order=Array.from({length:question.choices?.length??0},(_,i)=>i);
  for(let i=order.length-1;i>0;i--){
    const value=random();
    const j=Number.isFinite(value)?Math.min(i,Math.max(0,Math.floor(value*(i+1)))):i;
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}

/** An explicitly paused private practice, not a grade or a result. The exact
 * prior answers, question sequence and MCQ order survive an app restart. */
export type PausedRevisionRound={
 version:1;ownerId:string;cardId:string;id:string;day:string;timeZone:string;
 questions:RevisionQuestion[];answers:RevisionAnswer[];revealed:boolean;selectedChoice:number|null;
 choiceOrders:Record<string,number[]>;
};

export function validPausedRevision(value:unknown):value is PausedRevisionRound{
 const d=value as PausedRevisionRound;
 if(!d||d.version!==1||typeof d.ownerId!=='string'||!d.ownerId||typeof d.cardId!=='string'||!d.cardId||
    typeof d.id!=='string'||!d.id||typeof d.day!=='string'||!validProjectDate(d.day)||typeof d.timeZone!=='string'||!d.timeZone||
    !Array.isArray(d.questions)||!d.questions.length||d.questions.length>500||!d.questions.every(validRevisionQuestion)||
    new Set(d.questions.map(q=>q.id)).size!==d.questions.length||!Array.isArray(d.answers)||d.answers.length>d.questions.length||
    !d.answers.every((a,i)=>validRevisionAnswer(a)&&sameRevisionQuestion(a.question,d.questions[i]))||
    typeof d.revealed!=='boolean'||!d.choiceOrders||typeof d.choiceOrders!=='object'||Array.isArray(d.choiceOrders))return false;
 const mcq=d.questions.filter(q=>!!q.choices);
 if(Object.keys(d.choiceOrders).length!==mcq.length||mcq.some(q=>{
   const order=Object.prototype.hasOwnProperty.call(d.choiceOrders,q.id)?d.choiceOrders[q.id]:null;
   return !Array.isArray(order)||order.length!==q.choices!.length||new Set(order).size!==order.length||order.some(n=>!Number.isInteger(n)||n<0||n>=order.length);
 }))return false;
 const current=d.questions[d.answers.length];
 if(!current)return !d.revealed&&d.selectedChoice===null;
 if(!current.choices)return d.selectedChoice===null;
 return d.selectedChoice===null?!d.revealed:Number.isInteger(d.selectedChoice)&&d.selectedChoice>=0&&d.selectedChoice<current.choices.length;
}
const identical=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const sameQuestions=(a:readonly RevisionQuestion[],b:readonly RevisionQuestion[])=>a.length===b.length&&a.every((q,i)=>sameRevisionQuestion(q,b[i]));
const exactPrefix=(draft:PausedRevisionRound,answers:readonly RevisionAnswer[])=>answers.length>=draft.answers.length&&draft.answers.every((a,i)=>sameRevisionQuestion(a.question,answers[i].question)&&a.recalled===answers[i].recalled&&a.selectedChoice===answers[i].selectedChoice);
// A revealed MCQ cannot be answered differently after resuming it. Before
// reveal the original screen still permits changing the selected radio.
const preservesRevealed=(draft:PausedRevisionRound,answers:readonly RevisionAnswer[],next?:PausedRevisionRound)=>{
 if(!draft.revealed)return true;
 if(answers.length===draft.answers.length)return !!next&&next.revealed&&next.selectedChoice===draft.selectedChoice;
 return !draft.questions[draft.answers.length]?.choices||answers[draft.answers.length].selectedChoice===draft.selectedChoice;
};

export function pausedRevisionProblem(draft:PausedRevisionRound,card:Pick<ProjectCard,'id'|'revisionQuestions'|'progress'|'archived'>,ownerId:string,today:string,zone:string):string|null{
 if(!validPausedRevision(draft)||draft.cardId!==card.id||draft.ownerId!==ownerId||card.archived)return 'This pause does not belong to the current saved card.';
 if(draft.day!==today||draft.timeZone!==zone)return 'The profile date or time zone changed. This pause cannot be resumed.';
 if(card.progress.some(p=>p.id===draft.id)||!reviewedRevisionSet(card.revisionQuestions??[],draft.questions))return 'The saved recall cards or result changed. This pause cannot be resumed.';
 return null;
}

/** Replacing or discarding always requires the exact previously shown draft.
 * Changed source data is never repaired by overwriting the original question. */
export function applyRevisionPause(card:ProjectCard,expected:PausedRevisionRound|undefined,next:PausedRevisionRound|undefined,ownerId:string,today:string,zone:string):{card:ProjectCard}|{error:string}{
 if(card.archived||!ownerId||!validProjectDate(today)||!zone||!identical(card.pausedRevision,expected))return {error:'The saved pause changed. Reload before trying again.'};
 if(expected&&(!validPausedRevision(expected)||expected.ownerId!==ownerId||expected.cardId!==card.id))return {error:'This pause belongs to another saved card.'};
 if(!next){
   if(!expected)return {card};
   const {pausedRevision:_removed,...rest}=card;return {card:rest};
 }
 const issue=pausedRevisionProblem(next,card,ownerId,today,zone);
 if(issue)return {error:issue};
 if(expected&&(next.id!==expected.id||next.day!==expected.day||next.timeZone!==expected.timeZone||
    !sameQuestions(next.questions,expected.questions)||!identical(next.choiceOrders,expected.choiceOrders)||!exactPrefix(expected,next.answers)||!preservesRevealed(expected,next.answers,next)))
   return {error:'Resume the same paused round, or discard it first.'};
 return identical(expected,next)?{card}:{card:{...card,pausedRevision:next}};
}

/** A resumed round logs the full ordered set exactly once. It must contain the
 * already saved answers; successful logging clears the pause atomically. */
export function pausedRevisionMatchesResult(draft:PausedRevisionRound,round:RevisionRound):boolean{
 return validPausedRevision(draft)&&draft.id===round.id&&draft.day===round.day&&draft.timeZone===round.timeZone&&
  sameQuestions(draft.questions,round.answers.map(a=>a.question))&&exactPrefix(draft,round.answers)&&preservesRevealed(draft,round.answers);
}

/** Reuse the exact saved attempt history, newest committed round first. A
 * missed result is evidence about the current question wording, not a grade,
 * predicted mastery or confidence. Early attempts count here but never move
 * the existing spaced-review schedule. A changed/deleted question must not
 * inherit older results, and a nonmatching newest record cannot expose an
 * even older answer. */
export function latestRevisionEvidence(questions:readonly RevisionQuestion[],progress:readonly ProjectProgress[],today:string):Map<string,boolean>|null{
  if(!validProjectDate(today)||!questions.every(validRevisionQuestion)||new Set(questions.map(q=>q.id)).size!==questions.length||!Array.isArray(progress))return null;
  const latest=new Map<string,{answer:RevisionAnswer;day:string}>();
  const rounds=new Set<string>();
  for(const p of progress){
    if(!p||typeof p!=='object')return null;
    if(p.revisionRound===undefined)continue;
    const r=p.revisionRound;
    if(!validRevisionRound(r)||p.id!==r.id||p.date!==r.day||rounds.has(r.id))return null;
    rounds.add(r.id);
    for(const answer of r.answers)if(!latest.has(answer.question.id))latest.set(answer.question.id,{answer,day:r.day});
  }
  const evidence=new Map<string,boolean>();
  for(const q of questions){
    const result=latest.get(q.id);
    // No schedule means newly-authored or changed content; a prior history
    // entry must not restore a grade for an unscheduled, changed card.
    if(!q.schedule||!result||result.day>today||result.day<q.schedule.lastReviewedOn||
      !sameRevisionQuestion({...q,schedule:undefined},{...result.answer.question,schedule:undefined}))continue;
    evidence.set(q.id,result.answer.recalled);
  }
  return evidence;
}
export function latestRevisionAttempts(questions:readonly RevisionQuestion[],progress:readonly ProjectProgress[],today:string):{matched:number;missed:RevisionQuestion[];withoutResult:number}|null{
  const evidence=latestRevisionEvidence(questions,progress,today);
  return evidence?{matched:evidence.size,missed:questions.filter(q=>evidence.get(q.id)===false),withoutResult:questions.length-evidence.size}:null;
}
