import { describe, expect, it } from 'vitest';
import { captureWorkload, detectChatSupport } from '../src';

describe('X understands check-ins and finals separately', () => {
  it.each(['i hate myslef', 'I hate myself.', 'I feel overwhelmed', 'I’m a failure'])('offers support for %s', text => {
    expect(detectChatSupport(text)).toEqual('check_in');
  });
  it('recognizes explicit danger before self-criticism', () => {
    expect(detectChatSupport('I hate myself and I want to hurt myself')).toBe('urgent');
  });
  it('recognizes narrow explicit colloquial danger while allowing ordinary frustration',()=>{
    for(const text of ['i wanna die 😭','I wanna end my life','I dont want to live anymore.'])expect(detectChatSupport(text)).toBe('urgent');
    for(const text of ['I don’t want to die','I wanna die in this game','I can’t focus','I feel lonely'])expect(detectChatSupport(text)).toBeNull();
  });
  it('creates an undated draft for the screenshot example, not a mood response', () => {
    const text = 'i have finals in january';
    expect(detectChatSupport(text)).toBeNull();
    expect(captureWorkload(text)).toEqual({needsSubjects: true, items: [
      {kind:'exam',title:'January finals',dueDate:'',nextStep:''},
    ]});
  });
  it('does not confuse exam frustration or completed exams with these flows', () => {
    expect(detectChatSupport('I hate finals')).toBeNull();
    expect(captureWorkload('My finals were over in April')).toBeNull();
    expect(captureWorkload('I need to make exams for Grade 10')).toEqual({
      needsSubjects:false,items:[{kind:'project',title:'Grade 10: draft test',dueDate:'',nextStep:''}],
    });
  });
});
