import {useEffect,useRef,useState} from 'react';
import * as Crypto from 'expo-crypto';
import AsyncStorage from './accountStorage';
import {prepareChapterImport,syllabusTargets,validChapterImport,type ChapterCapture,type ChapterImport,type ChapterImportOutcome,type ChapterReviewRow,type ProjectCard} from '@foundation/core';
type Review={examName:string|null;targetId:string|null;rows:ChapterReviewRow[]};
function thaw(batch:ChapterImport):Review {
 return {examName:batch.targetTitle,targetId:batch.targetId,rows:batch.rows.map(r=>({...r,minutes:String(r.estimatedMinutes),selected:true}))};
}
export function useChatSyllabusReview(ownerId:string,cards:ProjectCard[],ready:boolean,onApply:((batch:ChapterImport)=>Promise<ChapterImportOutcome|'unconfirmed'>)|undefined,onNotice:(text:string)=>void,onSaved:(id:string)=>void){
 const key='@lifequest/chat-syllabus-review/v1/'+ownerId;
 const [review,setReview]=useState<Review|null>(null),[frozen,setFrozen]=useState<ChapterImport|null>(null);
 const [loaded,setLoaded]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[dismiss,setDismiss]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{
  let active=true;setLoaded(false);setReview(null);setFrozen(null);setError('');
  void AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;
   if(raw!==null){
    const value:unknown=JSON.parse(raw);
    if(!validChapterImport(value))throw Error('Invalid review');
    setFrozen(value);setReview(thaw(value));
   }
   setLoaded(true);
  }).catch(()=>{if(active)setError('I couldn’t open the saved syllabus review. It was left untouched.');});
  return()=>{active=false;};
 },[key]);
 const targets=review?syllabusTargets(cards,review.examName):[];
 const start=(capture:ChapterCapture)=>{
  if(review||!loaded||!ready||!onApply)return false;
  const targets=syllabusTargets(cards,capture.examName);
  setReview({examName:capture.examName,targetId:targets.length===1?targets[0].id:null,
   rows:capture.rows.map(r=>({...r,id:Crypto.randomUUID(),selected:true,difficulty:'medium'}))});
  setError('');setDismiss(false);return true;
 };
 const select=(id:string)=>{if(!frozen&&!saving){setReview(r=>r?{...r,targetId:id}:r);setError('')}};
 const change=(id:string,patch:Partial<ChapterReviewRow>)=>{
  if(frozen||saving)return;
  setReview(r=>r?{...r,rows:r.rows.map(row=>row.id===id?{...row,...patch,id:row.id}:row)}:r);setError('');
 };
 async function save(){
  if(!review||!onApply||!loaded||!ready||saving||lock.current)return;
  let batch=frozen;
  if(!batch){
   const target=targets.find(c=>c.id===review.targetId);
   const prepared=prepareChapterImport(Crypto.randomUUID(),target,review.rows);
   if('error'in prepared){setError(prepared.error);return;}
   batch=prepared.value;
  }
  lock.current=true;setSaving(true);setError('');setDismiss(false);
  try{
   if(!frozen){
    try{await AsyncStorage.setItem(key,JSON.stringify(batch))}
    catch{setError('Could not save the recovery copy. Nothing was added.');return;}
    setFrozen(batch);setReview(thaw(batch));
   }
   let result:ChapterImportOutcome|'unconfirmed';
   try{result=await onApply(batch)}catch{result='unconfirmed'}
   if(result==='unconfirmed'){setError('Could not confirm the save. Keep this exact review and retry safely.');return;}
   // Because the write reports an atomic, definite result, clearing the
   // recovery copy after a rejection permits a corrected draft. If cleanup
   // fails, keep the exact copy rather than asserting it was discarded.
   try{await AsyncStorage.removeItem(key)}
   catch{setError(result==='saved'||result==='already-saved'?'The chapters were saved but the recovery copy remains. Retry to confirm and clear it.':'Nothing was added, but the retry copy remains. Retry to clear it safely.');return;}
   setFrozen(null);setDismiss(false);
   if(result==='saved'||result==='already-saved'){
    setReview(null);onSaved(batch.targetId);
    onNotice('Saved '+batch.rows.length+(batch.rows.length===1?' chapter to “':' chapters to “')+batch.targetTitle+'”. No study time or reminders were added.');
   }else{
    setReview(thaw(batch));
    setError(result==='duplicate'?'That exam already has a matching chapter. Unselect it or change the name. Nothing was added.':
      result==='changed'?'The exam changed or was closed. Discard this review and choose the current exam. Nothing was added.':
      'The exact review is invalid. Check the selected chapters. Nothing was added.');
   }
  }finally{lock.current=false;setSaving(false)}
 }
 async function discard(){
  if(!review||saving||lock.current)return;
  if(frozen&&!dismiss){setDismiss(true);setError('The result might already be saved. Check Cards, then press close again if you want to discard only the recovery copy.');return;}
  if(frozen){
   lock.current=true;setSaving(true);
   try{await AsyncStorage.removeItem(key)}catch{setError('The recovery copy could not be removed.');return}
   finally{setSaving(false);lock.current=false}
  }
  onNotice(frozen?'Closed the recovery copy. I didn’t delete any chapters.':'Discarded the syllabus review. Nothing was added.');
  setReview(null);setFrozen(null);setDismiss(false);setError('');
 }
 return {review,frozen,loaded,saving,error,targets,start,select,change,save,discard};
}
