import {createElement,useEffect,useRef,useState} from 'react';
import {Platform,View} from 'react-native';
import {FILE_SCAN_LIMIT,folderFileMetadata} from '@foundation/core';
import {folderEvidenceNative} from '../../modules/folder-evidence';
import {parseNativeFolderResult,type FolderPickResult} from '../lib/folderMetadata';
import {StudyAction} from './StudySessionForm';

let sequence=0;
export function folderPickerAvailable(){
 return !!folderEvidenceNative||Platform.OS==='web'&&typeof document!=='undefined'&&'webkitdirectory' in document.createElement('input');
}

/** A scope captured BEFORE the actual picker opens. If the card/account/day
 * changes while a native activity or browser chooser is open, its old result
 * cannot be applied to the new screen. No file handles or URIs enter state. */
export default function FolderMetadataPicker({scope,label,disabled,onResult,inputTestId,accessibilityLabel}:{scope:string;label:string;disabled:boolean;onResult:(result:FolderPickResult)=>void;inputTestId?:string;accessibilityLabel?:string}){
 const [busy,setBusy]=useState(false);
 const latest=useRef({scope,disabled,onResult});latest.current={scope,disabled,onResult};
 const pending=useRef<{scope:string;token:string}|null>(null),input=useRef<HTMLInputElement|null>(null);
 const mounted=useRef(false);
 function invalidate(){
  const old=pending.current;pending.current=null;
  if(old&&folderEvidenceNative)try{folderEvidenceNative.cancel(old.token);}catch{}
 }
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;invalidate();};},[]);
 useEffect(()=>{invalidate();setBusy(false);},[scope]);
 const deliver=(request:{scope:string;token:string},result:FolderPickResult)=>{
  if(!mounted.current||pending.current!==request||latest.current.scope!==request.scope)return;
  pending.current=null;setBusy(false);
  if(!latest.current.disabled)latest.current.onResult(result);
 };
 async function choose(){
  if(disabled||busy)return;
  if(folderEvidenceNative&&pending.current)return;
  const request={scope,token:'folder-'+Date.now()+'-'+(++sequence)};pending.current=request;
  if(folderEvidenceNative){
   setBusy(true);
   try{deliver(request,parseNativeFolderResult(await folderEvidenceNative.choose(request.token)));}
   catch{deliver(request,{status:'unavailable'});}
  }else if(input.current)input.current.click();
 }
 return <View>
  {Platform.OS==='web'&&createElement('input',{
   ref:input,type:'file',webkitdirectory:'',multiple:true,disabled,
   'aria-label':accessibilityLabel,'aria-hidden':true,tabIndex:-1,'data-testid':inputTestId,style:{display:'none'},
   onChange:(event:{currentTarget:HTMLInputElement})=>{
    const chooser=event.currentTarget,request=pending.current;
    try{
     if(!request||request.scope!==latest.current.scope||latest.current.disabled||!chooser.files)return;
     if(chooser.files.length>FILE_SCAN_LIMIT)deliver(request,{status:'too_large'});
     else deliver(request,{status:'ok',files:folderFileMetadata(chooser.files)});
    }catch{if(request)deliver(request,{status:'unavailable'});}
    finally{chooser.value='';}
   },
  })}
  <StudyAction label={busy?'Checking chosen folder…':label} disabled={disabled||busy||!folderPickerAvailable()} onPress={()=>void choose()}/>
 </View>;
}
