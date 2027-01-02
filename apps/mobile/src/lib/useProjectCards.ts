import type {ExactAccountSource} from '@foundation/core/src/planner/accountLocalStorage';
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from './accountStorage';
import {Platform} from 'react-native';
import { inspectProjectCardDocument, validProjectArchive, applyProjectArchiveChange, mergeActiveProjectCards, updateStudySession, type ProjectCard, type ProjectArchive, type StudySessionRef, type StudySessionChange, type ProjectCardRecoveryReview } from '@foundation/core';

export function useProjectCards(userId: string, timeZone: string) {
  const key = `@lifequest/project-cards/v1/${userId}`,backupKey=`@lifequest/project-card-recovery/v1/${userId}`;
  const [cards, setCards] = useState<ProjectCard[]>([]);
  const [allCards,setAllCards]=useState<ProjectCard[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [recovery,setRecovery]=useState<ProjectCardRecoveryReview|null>(null),[retainedCopy,setRetainedCopy]=useState<{bytes:string}|null>(null),[recoveryNotice,setRecoveryNotice]=useState('');
  const latest = useRef<ProjectCard[]>([]),activeLatest=useRef<ProjectCard[]>([]);
  const publish=useCallback((next:ProjectCard[])=>{latest.current=next;const active=next.filter(card=>!card.archived);activeLatest.current=active;setCards(active);setAllCards(next);},[]);
  const locked = useRef(false);
  const recoveryRef=useRef<ProjectCardRecoveryReview|null>(null),copyRef=useRef<{bytes:string}|null>(null),copyGeneration=useRef(0);
  const updateRecovery=useCallback((review:ProjectCardRecoveryReview|null)=>{recoveryRef.current=review;setRecovery(review);},[]);
  const updateCopy=useCallback((bytes:string|null)=>{copyGeneration.current++;const value=bytes===null?null:{bytes};copyRef.current=value;setRetainedCopy(value);},[]);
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
    updateRecovery(null);updateCopy(null);setRecoveryNotice('');
    const copyVersion=copyGeneration.current;
    void AsyncStorage.getItem(backupKey).then(raw=>{if(active&&copyGeneration.current===copyVersion)updateCopy(raw);}).catch(()=>{/* Recovery itself still verifies the exact retained bytes before any change. */});
    void AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const opened=inspectProjectCardDocument(raw,userId);
      if(opened.kind==='recoverable'){
        publish([]);updateRecovery(opened.review);
        setError('Some saved cards could not be read. Review the readable cards before recovering anything.');
        return;
      }
      if(opened.kind==='unreadable'){
        publish([]);setError('Could not open saved cards. Try again; nothing was overwritten.');
        return;
      }
      savedBytes.current=raw;openedKey.current=key;publish(opened.cards);
      setReady(true);
    }).catch(() => {
      if (active){publish([]);setError('Could not open saved cards. Try again; nothing was overwritten.');}
    });
    return () => { active = false; ++generation.current;openedKey.current=null; };
  }, [key,backupKey,userId,retry,publish,updateRecovery,updateCopy]);

  const writeAll = useCallback(async (change: (before: ProjectCard[]) => ProjectCard[], guard:()=>boolean=()=>true,source?:ExactAccountSource) => {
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
      const commit=()=>AsyncStorage.compareAndSetItem(key,savedBytes.current,bytes,current,source);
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
  const write=useCallback((change:(before:ProjectCard[])=>ProjectCard[],guard:()=>boolean=()=>true,source?:ExactAccountSource)=>writeAll(all=>{const before=activeLatest.current,next=change(before);return next===before?all:mergeActiveProjectCards(all,next);},guard,source),[writeAll]);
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
  const recoverReadableCards=async(review:ProjectCardRecoveryReview,guard:()=>boolean=()=>true)=>{
    if(locked.current||recoveryRef.current!==review||!guard())return false;
    const version=generation.current;
    const current=()=>mounted.current&&generation.current===version&&recoveryRef.current===review&&guard();
    locked.current=true;setSaving(true);setRecoveryNotice('');
    try{
      // Recompute from the frozen original rather than trusting a UI-modified
      // copy, and preserve the source bytes inside the account write queue.
      const verified=inspectProjectCardDocument(review.raw,userId);
      if(verified.kind!=='recoverable'||JSON.stringify(verified.review.cards)!==JSON.stringify(review.cards)||JSON.stringify(verified.review.rejected)!==JSON.stringify(review.rejected))return false;
      const bytes=JSON.stringify(verified.review.cards);
      const commit=()=>AsyncStorage.preserveAndRecoverProjectCards(userId,review.raw,bytes,current);
      const result=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
      if(result==='recovered'&&(!mounted.current||generation.current!==version||recoveryRef.current!==review))return false;
      if(result!=='recovered'){
        if(!current())return false;
        // An interrupted repair may have saved its original successfully.
        const preserved=await AsyncStorage.getItem(backupKey);
        if(current()){updateCopy(preserved);setRecoveryNotice(result==='retained-copy-exists'?'A different original copy is already preserved. Export it first, then explicitly remove it before recovering this library.':result==='unconfirmed'?'The replacement could not be verified. Your preserved original stays available; reload the cards before trying again.':'The saved library or review changed. Nothing was overwritten; reload cards before trying again.');}
        return false;
      }
      savedBytes.current=bytes;openedKey.current=key;publish(verified.review.cards);
      updateCopy(review.raw);updateRecovery(null);setReady(true);setError('');
      setRecoveryNotice('Readable cards recovered. The exact original remains preserved on this device.');
      return true;
    }catch{
      if(current()){
        // On failure, the original source never changes until preservation
        // is confirmed. If the copy succeeded, expose it for export/retry.
        try{const preserved=await AsyncStorage.getItem(backupKey);if(current())updateCopy(preserved);}catch{/* do not guess */}
        if(current())setRecoveryNotice('Could not safely finish recovery. Nothing was intentionally overwritten; reload to check the saved library.');
      }
      return false;
    }finally{locked.current=false;if(mounted.current)setSaving(false);}
  };
  const removeRetainedCopy=async(expected:{bytes:string},guard:()=>boolean=()=>true)=>{
    if(locked.current||copyRef.current!==expected||!guard())return false;
    const version=generation.current,current=()=>mounted.current&&generation.current===version&&copyRef.current===expected&&guard();
    locked.current=true;setSaving(true);setRecoveryNotice('');
    try{
      const remove=()=>AsyncStorage.compareAndRemoveItem(backupKey,expected.bytes,current);
      const removed=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,remove):await remove();
      if(!current())return false;
      if(removed){updateCopy(null);setRecoveryNotice('Preserved original removed. Your current cards are unchanged.');return true;}
      setRecoveryNotice('The preserved copy changed. Reload before reviewing its removal.');return false;
    }catch{if(current())setRecoveryNotice('Could not confirm removal. Reload before trying again.');return false;}
    finally{locked.current=false;if(mounted.current)setSaving(false);}
  };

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
  return { ownerId:userId,cards,allCards,ready,timeZone,saving,error,write,verifyCurrent,retryLoad,changeStudy,changeArchive,recovery,retainedCopy,recoveryNotice,recoverReadableCards,removeRetainedCopy };
}
