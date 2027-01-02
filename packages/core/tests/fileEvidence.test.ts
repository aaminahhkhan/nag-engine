import { describe, expect, it } from 'vitest';
import { checkSavedFilename, restoreFileEvidence, FILE_SCAN_LIMIT, findFileClues, findUniqueFolderClues, interpretPlannerMessage, normalizeFileClue } from '../src';

describe('local project file evidence', () => {
  it('only interprets an explicit named file clue request', () => {
    expect(interpretPlannerMessage('File clue for Grade 10 test?')).toEqual({kind:'file_clue',project:'Grade 10 test'});
    expect(interpretPlannerMessage('Check my project files')).toEqual({kind:'file_folder_review'});
    expect(interpretPlannerMessage('Do not check my project files')).toEqual({kind:'clarify'});
    expect(interpretPlannerMessage('Scan all my folders')).toEqual({kind:'clarify'});
  });

  it('ranks multiple drafts without reading their contents or claiming completion', () => {
    const files = [
      {name:'Grade_10-test-draft.docx', modifiedAt:3},
      {name:'GRADE 10 TEST final.pdf', modifiedAt:42},
      {name:'Grade 100 test.pdf', modifiedAt:55},
      {name:'Grade 10 notes.pdf', modifiedAt:45},
    ];
    expect(findFileClues(files,'grade 10 test')).toEqual({
      matches:[files[1],files[0]], limited:false,
    });
  });

  it('refuses ambiguous folder candidates, even with identical timestamps, and never scans an oversized listing',()=>{
    const files=[{name:'Grade test.pdf',modifiedAt:20},{name:'GRADE TEST.pdf',modifiedAt:20},{name:'Grade test final.pdf',modifiedAt:30}];
    expect(findUniqueFolderClues(files,'grade test')).toEqual({kind:'ok',matches:[files[2]],limited:false,ambiguous:true});
    expect(findUniqueFolderClues({length:FILE_SCAN_LIMIT+1,get 0():never{throw Error('no partial scan');}},'test')).toEqual({kind:'incomplete'});
    expect(findUniqueFolderClues({length:2,0:files[0]},'test')).toEqual({kind:'incomplete'});
  });

  it('does not take paths or misleading filename controls', () => {
    expect(normalizeFileClue('private/subfolder/file.pdf',1)).toBeNull();
    expect(normalizeFileClue('private\\file.pdf',1)).toBeNull();
    expect(normalizeFileClue('test\u202epdf',1)).toBeNull();
    expect(normalizeFileClue(' Grade 10 paper.pdf ',NaN)).toEqual({name:'Grade 10 paper.pdf',modifiedAt:null});
  });

  it('returns no claims for empty, unrelated, or out-of-window metadata', () => {
    const entries = Array.from({length:FILE_SCAN_LIMIT},()=>({name:'notes.txt',modifiedAt:10}));
    entries.push({name:'grade 10 test.pdf',modifiedAt:20});
    expect(findFileClues(entries,'...')).toEqual({matches:[],limited:false});
    expect(findFileClues(entries,'grade 10')).toEqual({matches:[],limited:true});
    expect(findFileClues([{name:'grade 10.exe',modifiedAt:10}],'grade 10').matches).toEqual([]);
  });

  it('caps suggestions, deduplicates identical clues, and supports non-ASCII terms', () => {
    const files = Array.from({length:12},(_,i)=>({name:'امتحان '+i+'.pdf',modifiedAt:i+1}));
    const result = findFileClues([files[0],...files], 'امتحان');
    expect(result.limited).toBe(true);
    expect(result.matches.length).toBe(10);
    expect(result.matches[0]).toEqual(files[11]);
  });
});

describe('recheck a saved filename using metadata only', () => {
  const clue=(name:string,modifiedAt:number|null=null)=>({name,modifiedAt});
  it('requires the full filename, ignoring case but not suffixes',()=>{
    expect(checkSavedFilename([clue('Grade 10 Test.pdf',1700000000000),clue('Grade 10 Test draft.pdf')],'GRADE 10 TEST.PDF'))
      .toEqual({kind:'found',file:clue('Grade 10 Test.pdf',1700000000000)});
    expect(checkSavedFilename([clue('Grade 10 Test draft.pdf')],'Grade 10 Test.pdf')).toEqual({kind:'not_found'});
    expect(checkSavedFilename([clue('a/Grade 10 Test.pdf')],'Grade 10 Test.pdf')).toEqual({kind:'not_found'});
  });
  it('does not auto-select a duplicate or treat a partial scan as conclusive',()=>{
    const cap=Array.from({length:FILE_SCAN_LIMIT+1},()=>clue('unrelated.pdf'));
    cap[0]=clue('test.pdf',1);
    expect(checkSavedFilename(cap,'test.pdf')).toEqual({kind:'incomplete'});
    expect(checkSavedFilename([clue('test.pdf'),clue('Test.pdf')],'test.pdf')).toEqual({kind:'ambiguous'});
    expect(checkSavedFilename([],'test.pdf')).toEqual({kind:'not_found'});
  });
  it('strips paths, handles and unrecognized provenance from saved data without blocking the card',()=>{
    expect(restoreFileEvidence({name:'x.pdf',modifiedAt:null,checkedAt:100,source:'folder',handle:'not-kept'}))
      .toEqual({name:'x.pdf',modifiedAt:null,checkedAt:100,source:'folder'});
    expect(restoreFileEvidence({name:'x.pdf',modifiedAt:1e20,checkedAt:100,source:'external'}))
      .toEqual({name:'x.pdf',modifiedAt:null,checkedAt:100});
    expect(restoreFileEvidence({name:'D:\\private\\test.pdf',checkedAt:100})).toBeUndefined();
  });
});
