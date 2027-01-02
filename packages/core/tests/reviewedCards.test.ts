import {describe,expect,it} from 'vitest';
import {applyReviewedCards, missingExamDateTarget, type ProjectCard} from '../src';
const card:ProjectCard={id:'one',title:'Calculus exam',kind:'exam',dueDate:'',nextStep:'Read notes',progress:[{id:'n',date:'2026-12-01',note:'started'}]};
const update={kind:'exam' as const,title:'  calculus    exam ',dueDate:'2031-01-15',nextStep:'New input'};
const addId=()=> 'added';

describe('reviewed exam dates',()=>{
  it('fills only the missing date and preserves the card and its progress',()=>{
    expect(missingExamDateTarget([card],update)).toBe('one');
    const applied=applyReviewedCards([card],[{...update,dateTargetId:'one'}],addId);
    expect(applied.cards).toEqual([{...card,dueDate:update.dueDate}]);
    expect(applied.result).toEqual({added:0,dated:1,skipped:0});
  });
  it('does not touch existing dates, ambiguous matches or dates that conflict with planned study',()=>{
    const planned={...card,studyPlan:{targetMinutes:0,sessions:[
      {id:'s',day:'2031-01-16',minutes:20,topic:'',complete:false},
    ]}};
    for(const before of [[{...card,dueDate:'2031-01-14'}],[card,{...card,id:'two'}],[planned],[]]) {
      const applied=applyReviewedCards(before,[{...update,dateTargetId:'one'}],addId);
      expect(applied.cards).toBe(before);
      expect(applied.result.skipped).toBe(1);
    }
  });
  it('never backfills without a matching review; replays do not create duplicates',()=>{
    expect(applyReviewedCards([card],[update],addId).cards).toEqual([card]);
    const {cards,result}=applyReviewedCards([], [update,update], addId);
    expect(cards).toHaveLength(1);
    expect(result).toEqual({added:1,dated:0,skipped:1});
  });
});

it('recognizes an optional exam suffix/prefix only on exam cards and does not duplicate ambiguous aliases',()=>{
 const short={...card,title:'Calculus'},prefixed={...card,id:'two',title:'Exam Calculus'};
 expect(missingExamDateTarget([short],update)).toBe('one');
 expect(applyReviewedCards([short],[{...update,dateTargetId:'one'}],addId).cards).toEqual([{...short,dueDate:update.dueDate}]);
 expect(missingExamDateTarget([short,prefixed],update)).toBeUndefined();
 expect(applyReviewedCards([short,prefixed],[update],addId).cards).toEqual([short,prefixed]);
 expect(applyReviewedCards([{...short,kind:'project'}],[update],addId).cards).toHaveLength(2);
});
