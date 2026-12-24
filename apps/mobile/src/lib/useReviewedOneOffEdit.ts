import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeReviewedOneOffEdit,validReviewedOneOffEdit,parseOneOffEditReceipt,type ReviewedOneOffEdit,type OneOffEditOutcome} from '@foundation/core';
import storage from './accountStorage';
import {supabase} from './supabase';
const webLock=<T,>(key:string,work:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,work):work();
const messages:Partial<Record<OneOffEditOutcome,string>>={
 calendar_changed:'Your account calendar changed. Open a fresh review.',changed:'This task changed on another screen or device. Open a fresh review.',
 day_closed:'That day is closed. Nothing changed.',locked:'This task is temporarily locked. Try again later.',
 date_unavailable:'Choose from today through the next 365 days.',clock_unavailable:'Choose a future valid wall clock and a length ending on the selected day.',
 conflict:'This time overlaps an existing scheduled commitment. Nothing moved.',cancelled:'The unsaved edit was closed. No task was changed.'
};
type Props={owner:string;today:string;zone:string;verify:(request:ReviewedOneOffEdit)=>Promise<string|null>;onResult:(outcome:'saved'|'archived',request:ReviewedOneOffEdit)=>void};
export function useReviewedOneOffEdit(props:Props){
 const key='@lifequest/one-off-edit-review/v1/'+props.owner,current=useRef(props);current.current=props;
 const [pending,setPending]=useState<ReviewedOneOffEdit|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [damaged,setDamaged]=useState(false),[confirmDiscard,setConfirmDiscard]=useState(false),[reload,setReload]=useState(0);
 const mounted=useRef<string|null>(null),locked=useRef(false),rawBytes=useRef<string|null>(null);
 useEffect(()=>{
  let active=true;mounted.current=key;locked.current=false;setReady(false);setPending(null);setNotice('');setDamaged(false);setConfirmDiscard(false);setBusy(false);rawBytes.current=null;
  void storage.getItem(key).then(raw=>{
   if(!active)return;
   rawBytes.current=raw;const saved=decodeReviewedOneOffEdit(raw,props.owner);
   if(raw!==null&&!saved){setDamaged(true);setNotice('The local edit recovery could not be read. Nothing was sent.');return;}
   setPending(saved);setReady(true);
  }).catch(()=>{if(active)setNotice('Could not open the saved edit recovery. Nothing was sent.');});
  return()=>{active=false;mounted.current=null;};
 },[key,props.owner,reload]);
 const checkOwner=async(guard:()=>boolean)=>{
  const a=await supabase?.auth.getSession();if(!guard()||!a||a.error||a.data.session?.user.id!==props.owner)throw Error('Account changed');
 };
 async function run(request:ReviewedOneOffEdit,cancel=false){
  if(!supabase||!ready||locked.current||mounted.current!==key||!validReviewedOneOffEdit(request,props.owner))return;
  const guard=()=>mounted.current===key&&current.current.owner===props.owner;
  const bytes=JSON.stringify(request);
  if(pending&&JSON.stringify(pending)!==bytes)return;
  locked.current=true;setBusy(true);setNotice('');setConfirmDiscard(false);
  try{
   await webLock(key,async()=>{
    if(!guard())return;
    if(!pending){
     if(cancel)return;
     const problem=await current.current.verify(request);
     if(!guard())return;if(problem){setNotice(problem);return;}
     if(!await storage.compareAndSetItem(key,null,bytes,guard)){
      if(guard()){setReady(false);setNotice('Another edit recovery is waiting. Reload it before saving.');}return;
     }
     if(!guard())return;rawBytes.current=bytes;setPending(request);
    }
    const exact=rawBytes.current;
    if(!guard()||exact===null||await storage.getItem(key)!==exact){
     if(guard()){setReady(false);setNotice('The saved edit review changed. Reload before sending anything.');}return;
    }
    await checkOwner(guard);
    const args={expected_owner:request.owner,expected_zone:request.zone,expected_today:request.day,p_request_id:request.id,p_source:request.source,p_change:request.change};
    let outcome:OneOffEditOutcome|null=null;
    if(!cancel&&pending){
     const old=await supabase!.rpc('reviewed_one_off_edit_status',{expected_owner:request.owner,p_request_id:request.id});
     await checkOwner(guard);outcome=old.error?null:parseOneOffEditReceipt(old.data,request);
     if(outcome===null){setNotice('Could not verify the earlier edit. Retry or close the exact review when connected.');return;}
    }
    if(cancel||outcome===null||outcome==='none'){
     // A changed calendar can safely ask the exact server request to
     // resolve; receipt lookup precedes calendar rejection. On the same
     // calendar, re-check private commitments before any fresh mutation.
     if(!cancel&&request.day===current.current.today&&request.zone===current.current.zone){
      const problem=await current.current.verify(request);
      if(!guard())return;if(problem){setNotice(problem+' You can close this unsaved review or retry after resolving it.');return;}
     }
     if(!guard()||await storage.getItem(key)!==exact){if(guard()){setReady(false);setNotice('The saved edit changed. Reload it first.');}return;}
     await checkOwner(guard);
     const response=await supabase!.rpc(cancel?'cancel_reviewed_one_off_edit':'save_reviewed_one_off_edit',args);
     await checkOwner(guard);outcome=response.error?null:parseOneOffEditReceipt(response.data,request);
    }
    if(!guard())return;
    if(!outcome||outcome==='none'){setNotice('The edit was not confirmed. Retry this exact review; it cannot save twice.');return;}
    if(!await storage.compareAndRemoveItem(key,exact,guard)){if(guard())setNotice('A result arrived, but the saved recovery remains. Check it again.');return;}
    if(!guard())return;rawBytes.current=null;setPending(null);
    if(outcome==='saved'||outcome==='archived'){current.current.onResult(outcome,request);return;}
    setNotice(messages[outcome]??'Nothing changed. Open a fresh review.');
   });
  }catch{if(guard())setNotice('Could not confirm the edit. Check the exact saved review when connected.');}
  finally{locked.current=false;if(guard())setBusy(false);}
 }
 async function discardDamaged(){
  if(!damaged||locked.current||rawBytes.current===null||mounted.current!==key)return;
  if(!confirmDiscard){setConfirmDiscard(true);setNotice('This unreadable local copy may already have saved. Check Agenda first. Removing it does not undo saved changes.');return;}
  const expected=rawBytes.current,guard=()=>mounted.current===key;locked.current=true;setBusy(true);
  try{
   if(await webLock(key,()=>storage.compareAndRemoveItem(key,expected,guard))){
    if(guard()){rawBytes.current=null;setReady(true);setDamaged(false);setConfirmDiscard(false);setNotice('Unreadable local recovery closed; saved tasks were not changed.');}
   }else if(guard()){setNotice('Recovery changed. Reload before removing it.');setConfirmDiscard(false);}
  }catch{if(guard())setNotice('Could not remove this copy. It was kept.');}
  finally{locked.current=false;if(guard())setBusy(false);}
 }
 return {pending,ready,busy,notice,damaged,confirmDiscard,discardDamaged,run,clearNotice:()=>{if(!locked.current&&!pending)setNotice('');},reload:()=>{if(!locked.current)setReload(n=>n+1);}};
}
