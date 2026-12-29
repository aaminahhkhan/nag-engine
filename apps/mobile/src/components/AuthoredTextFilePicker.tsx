import {createElement,useEffect,useRef,useState,type ReactNode} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {checkSelectedTextFile} from '@foundation/core';
import {folderEvidenceNative} from '../../modules/folder-evidence';
import {newTextPickerToken} from '../../modules/folder-evidence/pickerToken';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export const authoredTextPickerAvailable=()=>!!folderEvidenceNative?.chooseText||Platform.OS==='web'&&typeof document!=='undefined';
/** Only the selected text file is read. The reviewed file candidate is
 * ephemeral; its filename, unselected entries and raw bytes are never persisted. */
type Result<T>={draft:T}|{error:string};
type AuthoredPickerProps<T extends {name:string}>={scope:string;disabled:boolean;onChoose:(draft:T,scope:string)=>void;
 title:string;copy:string;testId:string;inputTestId:string;chooseLabel:string;busyLabel:string;reviewLabel:string;discardLabel:string;
 beforeSelection?:ReactNode;hideIntroWhenChosen?:boolean;reviewCopy:string;summary:(draft:T)=>string;decodeFile:(name:string,type:string,size:number,bytes:Uint8Array)=>Result<T>;decodeNative:(value:unknown)=>Result<T>};
export default function AuthoredTextFilePicker<T extends {name:string}>({scope,disabled,onChoose,title,copy,testId,inputTestId,chooseLabel,busyLabel,reviewLabel,discardLabel,beforeSelection,hideIntroWhenChosen=false,reviewCopy,summary,decodeFile,decodeNative}:AuthoredPickerProps<T>){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons);
 const input=useRef<HTMLInputElement|null>(null),token=useRef<symbol|null>(null),nativeToken=useRef<string|null>(null),live=useRef(false);
 const current=useRef({scope,disabled,onChoose,decodeFile,decodeNative});current.current={scope,disabled,onChoose,decodeFile,decodeNative};
 const chooser=useRef<{token:symbol;scope:string}|null>(null);
 const [draft,setDraft]=useState<{scope:string;value:T}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const invalidate=()=>{token.current=null;chooser.current=null;const old=nativeToken.current;nativeToken.current=null;if(old)try{folderEvidenceNative?.cancel(old);}catch{}};
 const clear=()=>{invalidate();setDraft(null);setBusy(false);setNotice('');};
 useEffect(()=>{live.current=true;return()=>{live.current=false;invalidate();};},[]);
 useEffect(()=>{clear();},[scope,disabled]);
 const chosen=draft?.scope===scope?draft.value:null;
 const accepted=useRef<T|null>(null);
 useEffect(()=>{accepted.current=null;},[chosen]);

 const choose=async()=>{
  if(disabled||busy||nativeToken.current)return;
  clear();const captured=scope;
  if(folderEvidenceNative?.chooseText){
   const id=newTextPickerToken();nativeToken.current=id;setBusy(true);
   const guard=()=>live.current&&nativeToken.current===id&&current.current.scope===captured&&!current.current.disabled;
   try{
    const value=await folderEvidenceNative.chooseText(id);
    if(!guard())return;const r=current.current.decodeNative(value);
    if('error'in r)setNotice(r.error);else setDraft({scope:captured,value:r.draft});
   }catch{if(guard())setNotice('Could not read this selected file. Your draft is unchanged.');}
   finally{if(guard()){nativeToken.current=null;setBusy(false);}}
  }else if(input.current){chooser.current={token:Symbol('authored-file-picker'),scope:captured};input.current.click();}
 };
 const onFile=async(event:{currentTarget:HTMLInputElement})=>{
  const el=event.currentTarget,request=chooser.current;chooser.current=null;
  const file=el.files?.length===1?el.files[0]:null;el.value='';
  if(!request||!file||!live.current||current.current.scope!==request.scope||current.current.disabled)return;
  const {token:id,scope:captured}=request;token.current=id;
  const guard=()=>live.current&&token.current===id&&current.current.scope===captured&&!current.current.disabled;
  const error=checkSelectedTextFile(file.name,file.type,file.size);
  if(error){setNotice(error);return;}
  setBusy(true);setNotice('');
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());if(!guard())return;
   const r=current.current.decodeFile(file.name,file.type,file.size,bytes);
   if('error'in r)setNotice(r.error);else setDraft({scope:captured,value:r.draft});
  }catch{if(guard())setNotice('Could not read this selected file. Your draft is unchanged.');}
  finally{if(guard()){token.current=null;setBusy(false);}}
 };
 if(!authoredTextPickerAvailable())return null;
 const disabledNow=disabled||busy;
 return <View style={s.panel} testID={testId}>
  {!chosen&&beforeSelection}
  {(!chosen||!hideIntroWhenChosen)&&<><Text style={s.title}>{title}</Text><Text style={s.copy}>{copy}</Text></>}
  {Platform.OS==='web'&&createElement('input',{ref:input,type:'file',accept:'.txt,.md,text/plain,text/markdown',disabled:disabledNow,'aria-hidden':true,tabIndex:-1,'data-testid':inputTestId,style:{display:'none'},onChange:onFile})}
  {!chosen&&<Pressable accessibilityRole="button" disabled={disabledNow} accessibilityState={{disabled:disabledNow}} onPress={()=>void choose()} style={[art.tile,s.action,disabledNow&&s.disabled]}><Text style={art.label}>{busy?busyLabel:chooseLabel}</Text></Pressable>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.warning}>{notice}</Text>}
  {chosen&&<View style={s.review}>
    <Text style={s.title}>{chosen.name}</Text>
    <Text style={s.copy}>{summary(chosen)}</Text>
    <Text style={s.copy}>{reviewCopy}</Text>
    <Pressable accessibilityRole="button" disabled={disabledNow} accessibilityState={{disabled:disabledNow}} onPress={()=>{if(!disabledNow&&!current.current.disabled&&current.current.scope===scope&&accepted.current!==chosen){accepted.current=chosen;current.current.onChoose(chosen,scope);clear();}}} style={[art.primary,s.action,disabledNow&&s.disabled]}><Text style={art.label}>{reviewLabel}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={disabledNow} onPress={clear} style={[art.tile,s.action]}><Text style={art.label}>{discardLabel}</Text></Pressable>
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:8,borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:10},title:{fontSize:14,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:12,lineHeight:18,color:blue.ink},review:{gap:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,borderRadius:8,padding:9},
 action:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8,paddingVertical:7},disabled:{opacity:.55},warning:{fontSize:13,lineHeight:18,color:semantic.pending.ink,fontWeight:'700'}
});
