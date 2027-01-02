import {describe,it,expect} from 'vitest';
import {todayRoadmapFocus,homeCardDatePreview,sameHomeCardDate,dailyCardCue,type ProjectCard,type LearningStep} from '../src';
const today='2026-12-23',zone='Asia/Karachi';
const step=(id:string,title:string,targetDate?:string,prerequisites:string[]=[],completedOn?:string):LearningStep=>({id,title,kind:'practice',minutes:25,prerequisites,...(targetDate?{targetDate}:{}),...(completedOn?{completedOn}:{})});
const card:ProjectCard={id:'teaching',title:'Grade 10 lesson prep',kind:'project',dueDate:'2027-01-02',nextStep:'Teach concepts',progress:[],learningPath:[
 step('first','Write notes',today),step('waiting','Prepare practice sheet',today,['first']),step('future','Review next chapter','2026-12-24',['waiting']),step('old','Past target','2026-12-22'),step('undated','Unscheduled practice')
]};
const exam:ProjectCard={id:'exam',title:'Software quality exam',kind:'exam',dueDate:'2026-12-25',nextStep:'Review',progress:[]};
describe('one optional exact roadmap cue for Today',()=>{
 it('surfaces the actual ready target ahead of future deadlines with stable distinct card/target counts',()=>{
  const before=JSON.stringify(card);
  expect(todayRoadmapFocus([card,exam],today)).toMatchObject({target:{stepId:'first',waiting:false,day:today,minutes:25,canOpen:true},otherTargets:1,cardIds:['teaching']});
  expect(homeCardDatePreview([card,exam],today,true)).toMatchObject({source:'roadmap',id:'teaching',title:card.title,target:{stepId:'first'},otherCount:1,otherTargets:1});
  expect(dailyCardCue([card,exam],today)).toMatchObject({type:'roadmap-target',id:'teaching',day:today,target:{stepId:'first',waiting:false},otherTargets:1});
  expect(JSON.stringify(card)).toBe(before);
 });
 it('keeps real today deadlines and deliberately chosen follow-ups above advisory targets; counts a card once',()=>{
  const due={...card,dueDate:today,checkInOn:today};
  expect(homeCardDatePreview([due,exam],today,true)).toMatchObject({source:'deadline',id:'teaching',otherCount:1,checkInToday:true,todayTargetCount:2});
  expect(dailyCardCue([due,exam],today)).toMatchObject({type:'card-check-in',id:'teaching'});
  expect(dailyCardCue([{...card,dueDate:today},exam],today)).toMatchObject({type:'card-date',id:'teaching',days:0});
  const chosen={...exam,checkInOn:today};
  expect(homeCardDatePreview([card,chosen],today,true)).toMatchObject({source:'check-in',id:'exam',todayTargetCount:2,otherCount:1});
  expect(dailyCardCue([card,chosen],today)).toMatchObject({type:'card-check-in',id:'exam'});
 });
 it('does not treat waiting as ready, chooses important only within the same readiness, and removes explicitly checked steps',()=>{
  const blocked={...card,learningPath:[step('prereq','Undated prep'),step('blocked','Blocked work',today,['prereq'])]};
  expect(todayRoadmapFocus([blocked],today)?.target).toMatchObject({stepId:'blocked',waiting:true});
  expect(dailyCardCue([blocked],today)).toMatchObject({type:'roadmap-target',target:{waiting:true}});
  expect(todayRoadmapFocus([{...blocked,important:true},{...card,id:'ready'}],today)?.target.cardId).toBe('ready');
  expect(todayRoadmapFocus([{...card,title:'A first'}, {...card,id:'important',title:'Z important',important:true}],today)?.target.cardId).toBe('important');
  expect(todayRoadmapFocus([card,{...card,id:'duplicate'},{...blocked,id:'unique-waiting'}],today)).toMatchObject({target:{stepId:'blocked',waiting:true},otherTargets:4});
  const edited={...card,learningPath:card.learningPath!.map(s=>s.id==='first'?{...s,completedOn:today}:s)};
  expect(todayRoadmapFocus([edited],today)).toMatchObject({target:{stepId:'waiting',waiting:false},otherTargets:0});
  const original=homeCardDatePreview([card],today,true);
  expect(sameHomeCardDate(original,homeCardDatePreview([card],today,true))).toBe(true);
  expect(sameHomeCardDate(original,homeCardDatePreview([edited],today,true))).toBe(false);
  expect(sameHomeCardDate(original,homeCardDatePreview([{...card,learningPath:card.learningPath!.map(s=>s.id==='first'?{...s,minutes:30}:s)}],today,true))).toBe(false);
 });
 it('never guesses ambiguous/invalid/archived sources, or shows future/passed dates as today',()=>{
  expect(todayRoadmapFocus([card,{...card,id:'copy'}],today)).toBeNull();
  expect(todayRoadmapFocus([card,card],today)).toBeNull();
  expect(todayRoadmapFocus([{...card,completed:true}],today)).toBeNull();
  expect(todayRoadmapFocus([{...card,archived:{day:today,zone}}],today)).toBeNull();
  expect(todayRoadmapFocus([{...card,learningPath:[step('wrong','Missing prerequisite',today,['none'])]}],today)).toBeNull();
  expect(todayRoadmapFocus([card],'2026-12-25')).toBeNull();
  expect(homeCardDatePreview([card],today,false)).toBeNull();
  expect(dailyCardCue([card], 'invalid')).toBeNull();
 });
});
