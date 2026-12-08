import { describe, expect, it } from 'vitest';
import { formatProjectDate, interpretPlannerMessage, nextDatedProject, sortProjectCards, validateProject, type ProjectCard } from '../src';

const exam = (title: string, dueDate: string, extras: Partial<ProjectCard> = {}): ProjectCard => ({
  id: title, title, kind: 'exam', dueDate, nextStep: '', progress: [], ...extras,
});

describe('project cards', () => {
  it('rejects impossible dates without moving the exam to another day', () => {
    expect(validateProject(exam('NCST', '2027-02-30'))).toHaveProperty('error');
    expect(validateProject(exam('NCST', '2027-01-29'))).toMatchObject({ value: { dueDate: '2027-01-29' } });
    expect(formatProjectDate('2027-01-29')).toBe('29 Jan 2027');
  });
  it('lets you leave the deadline unknown', () => {
    expect(validateProject(exam('  NCST  ', ''))).toMatchObject({ value: { dueDate: '', title: 'NCST' } });
  });
  it('finds the next saved exam, skipping projects, past dates, and completed cards', () => {
    const cards = [
      exam('Past','2026-11-02'),
      exam('Complete','2026-12-20',{completed:true}),
      exam('Print papers','2026-12-21',{kind:'project'}),
      exam('NCST','2027-01-29',{nextStep:'Practice recursion'}),
      exam('Undated',''),
    ];
    expect(nextDatedProject(cards,'2026-12-08',true)).toMatchObject({title:'NCST',nextStep:'Practice recursion'});
    expect(nextDatedProject(cards,'2026-12-08')).toMatchObject({title:'Print papers'});
    expect(sortProjectCards(cards).at(-1)).toMatchObject({title:'Complete'});
    expect(interpretPlannerMessage("When is my next exam?")).toEqual({kind:'next_deadline',examOnly:true});
  });
});
