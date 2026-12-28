import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from './accountStorage';
import {Platform} from 'react-native';
import { isFocusSession, validProjectArchive, applyProjectArchiveChange, mergeActiveProjectCards, validLearningPath, validProjectReferences, validFocusLogRecord, restoreFileEvidence, validProjectDate, validProgressNoteProvenance, validReminderTime, validExamChapter, validChapterStudyMethod, validChapterImport, validRevisionQuestion, validRevisionRound, validPausedRevision, updateStudySession, type ProjectCard, type ProjectArchive, type StudySessionRef, type StudySessionChange } from '@foundation/core';

function checkStudyDetails(card: ProjectCard,ownerId:string) {
  if(card.important!==undefined&&typeof card.important!=='boolean')return false;
  if(card.pausedRevision!==undefined&&(!validPausedRevision(card.pausedRevision)||card.pausedRevision.ownerId!==ownerId||card.pausedRevision.cardId!==card.id))return false;
  if(card.references!==undefined&&!validProjectReferences(card.references))return false;
  if(card.learningPath!==undefined&&(!validLearningPath(card.learningPath)||card.kind!=='project'&&card.learningPath.length>0))return false;
  const unique=(items:readonly {id:string}[])=>new Set(items.map(i=>i.id)).size===items.length;
  if(card.chapters!==undefined && (!Array.isArray(card.chapters)||!card.chapters.every(validExamChapter)||!unique(card.chapters)))return false;
  if(card.syllabusImports!==undefined&&(!Array.isArray(card.syllabusImports)||!card.syllabusImports.every(r=>validChapterImport(r)&&r.targetId===card.id)||!unique(card.syllabusImports)))return false;
  const chapters=new Set((card.chapters??[]).map(c=>c.id));
  if(card.revisionQuestions!==undefined && (!Array.isArray(card.revisionQuestions)||!card.revisionQuestions.every(validRevisionQuestion)||
    !unique(card.revisionQuestions)||card.revisionQuestions.some(q=>q.chapterId!==undefined&&!chapters.has(q.chapterId))))return false;
  if(card.studyPlan && (!Number.isInteger(card.studyPlan.targetMinutes)||card.studyPlan.targetMinutes<0||card.studyPlan.targetMinutes>2400||
    !unique(card.studyPlan.sessions)||card.studyPlan.sessions.some(s=>typeof s.id!=='string'||!s.id||typeof s.topic!=='string'||s.topic.length>100||
      typeof s.complete!=='boolean'||s.minutes<1||s.minutes>240||
      (s.completedOn!==undefined&&(typeof s.completedOn!=='string'||!validProjectDate(s.completedOn)))||
      (s.chapterId!==undefined&&!chapters.has(s.chapterId))||(s.studyMethod!==undefined&&!validChapterStudyMethod(s.studyMethod)))))return false;
  return card.progress.every(p=>p && typeof p.id==='string' && !!p.id && typeof p.date==='string' && validProjectDate(p.date) &&
    typeof p.note==='string' && validProgressNoteProvenance(p) && (p.revisionRound===undefined||validRevisionRound(p.revisionRound)&&p.id===p.revisionRound.id&&p.date===p.revisionRound.day) && (p.focusLog===undefined||validFocusLogRecord(p.focusLog))) && unique(card.progress);
}
export function useProjectCards(userId: string, timeZone: string) {
  const key = `@lifequest/project-cards/v1/${userId}`;
  const [cards, setCards] = useState<ProjectCard[]>([]);
  const [allCards,setAllCards]=useState<ProjectCard[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const latest = useRef<ProjectCard[]>([]),activeLatest=useRef<ProjectCard[]>([]);
  const publish=useCallback((next:ProjectCard[])=>{latest.current=next;const active=next.filter(card=>!card.archived);activeLatest.current=active;setCards(active);setAllCards(next);},[]);
  const locked = useRef(false);
  const savedBytes=useRef<string|null>(null);
  const openedKey=useRef<string|null>(null);
  const generation=useRef(0);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);

  useEffect(() => {
    let active = true;
    ++generation.current;openedKey.current=null;
    setReady(false);
    setError('');
    void AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const parsed: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.some(card => !card || typeof card.id !== 'string' ||
        typeof card.title !== 'string' || typeof card.dueDate !== 'string' || !Array.isArray(card.progress) ||
        (card.studyPlan !== undefined && (!card.studyPlan || !Number.isInteger(card.studyPlan.targetMinutes) ||
          !Array.isArray(card.studyPlan.sessions) || card.studyPlan.sessions.some((item: { day?: string; minutes?: number; onAgenda?: boolean; plannedTime?:string|null; reminderTime?: string | null }) =>
            !item || typeof item.day !== 'string' || !validProjectDate(item.day) || !Number.isInteger(item.minutes) ||
              (item.onAgenda !== undefined && typeof item.onAgenda !== 'boolean') ||
              (item.plannedTime != null && (typeof item.plannedTime!=='string'||!validReminderTime(item.plannedTime))) ||
              (item.plannedTime && item.reminderTime && item.plannedTime!==item.reminderTime) ||
              (item.reminderTime != null && (typeof item.reminderTime !== 'string' || !validReminderTime(item.reminderTime)))))))) {
        throw new Error('Invalid saved cards');
      }
      if (new Set((parsed as ProjectCard[]).map(c=>c.id)).size!==parsed.length||!(parsed as ProjectCard[]).every(c=>checkStudyDetails(c,userId)&&(c.archived===undefined||validProjectArchive(c.archived)&&!c.focusSession))) throw new Error('Invalid saved study details');
      const cards = (parsed as ProjectCard[]).map(card=>({
        ...card,
        fileEvidence: restoreFileEvidence(card.fileEvidence),
        focusSession: isFocusSession(card.focusSession) ? card.focusSession : undefined,
      }));
      savedBytes.current=raw;openedKey.current=key;publish(cards);
      setReady(true);
    }).catch(() => {
      if (active) setError('Could not open saved cards. Try again; nothing was overwritten.');
    });
    return () => { active = false; ++generation.current;openedKey.current=null; };
  }, [key, retry,publish]);

  const writeAll = useCallback(async (change: (before: ProjectCard[]) => ProjectCard[], guard:()=>boolean=()=>true) => {
    if (!ready || locked.current || openedKey.current!==key || !guard()) return false;
    const version=generation.current;
    const current=()=>generation.current===version&&openedKey.current===key&&guard();
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      const next = change(latest.current);
      if(next===latest.current)return true;
      const bytes=JSON.stringify(next);
      const commit=()=>AsyncStorage.compareAndSetItem(key,savedBytes.current,bytes,current);
      // Compatible LifeQuest browser tabs cooperate on the same document lock;
      // native uses the shared account-storage queue, not a separate writer.
      const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
        await navigator.locks.request('lifequest:'+key,commit):await commit();
      if(!saved){
        if(generation.current===version&&openedKey.current===key){
          setError('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.');
          setReady(false);openedKey.current=null;
        }
        return false;
      }
      if(generation.current===version&&openedKey.current===key){
        savedBytes.current=bytes;publish(next);
      }
      return true;
    } catch {
      if(generation.current===version)setError('Could not save. Your changes are still here to retry.');
      return false;
    } finally {
      locked.current = false;
      if(mounted.current)setSaving(false);
    }
  }, [key, ready,publish]);
  const write=useCallback((change:(before:ProjectCard[])=>ProjectCard[],guard:()=>boolean=()=>true)=>writeAll(all=>{const before=activeLatest.current,next=change(before);return next===before?all:mergeActiveProjectCards(all,next);},guard),[writeAll]);
  const changeArchive=useCallback(async(expected:ProjectCard,action:'archive'|'restore',scope:ProjectArchive,guard:()=>boolean)=>{let blocker='',changed=false;const ok=await writeAll(all=>{const result=applyProjectArchiveChange(all,expected,action,scope);if('error'in result){blocker=result.error;return all;}changed=true;return result.cards;},guard);return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the exact saved card. Reload before trying again.':undefined)};},[writeAll]);
  const verifyCurrent=useCallback(async(expected:ProjectCard[])=>{
    const version=generation.current;
    if(!ready||openedKey.current!==key||locked.current||activeLatest.current!==expected)return false;
    const current=()=>generation.current===version&&openedKey.current===key&&!locked.current&&activeLatest.current===expected;
    try{
      const bytes=await AsyncStorage.getItem(key);
      if(!current())return false;
      if(bytes===savedBytes.current)return true;
    }catch{if(!current())return false;}
    if(current()){openedKey.current=null;setReady(false);setError('Saved study or project plans changed or could not be checked. Reload the cards before planning.');}
    return false;
  },[key,ready]);
  const retryLoad = useCallback(() => setRetry(value => value + 1), []);
  const changeStudy = useCallback(async (ref: StudySessionRef, change: StudySessionChange, today: string) => {
    let changed=false;
    const ok=await write(before=>{
      const next=updateStudySession(before,ref,change,today,timeZone);
      changed=next!==before;
      return next;
    });
    if(ok&&!changed)setError('The study session is no longer editable as requested. Reopen its current plan.');
    return ok&&changed;
  }, [write, timeZone]);
  return { ownerId:userId,cards,allCards,ready,timeZone,saving,error,write,verifyCurrent,retryLoad,changeStudy,changeArchive };
}
