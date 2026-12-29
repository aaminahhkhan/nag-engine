import {createElement,useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {checkSelectedTextFile,reviewRevisionTextFile,reviewNativeRevisionTextFile,type RevisionFileDraft} from '@foundation/core';
import {folderEvidenceNative} from '../../modules/folder-evidence';
import {newTextPickerToken} from '../../modules/folder-evidence/pickerToken';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export const revisionFilePickerAvailable=()=>!!folderEvidenceNative?.chooseText||Platform.OS==='web'&&typeof document!=='undefined';
/** Only the selected text file is read. The reviewed file candidate is
 * ephemeral; its filename, unselected cards and raw bytes are never persisted. */
export default function RevisionFilePicker({scope,disabled,hasText,onChoose}:{scope:string;disabled:boolean;hasText:boolean;onChoose:(draft:RevisionFileDraft,scope:string)=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons);
 const input=useRef<HTMLInputElement|null>(null),token=useRef<symbol|null>(null),nativeToken=useRef<string|null>(null),live=useRef(false);
 const current=useRef({scope,disabled,onChoose});current.current={scope,disabled,onChoose};
 const chooser=useRef<{token:symbol;scope:string}|null>(null);
 const [draft,setDraft]=useState<{scope:string;value:RevisionFileDraft}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const invalidate=()=>{token.current=null;chooser.current=null;const old=nativeToken.current;nativeToken.current=null;if(old)try{folderEvidenceNative?.cancel(old);}catch{}};
 const clear=()=>{invalidate();setDraft(null);setBusy(false);setNotice('');};
 useEffect(()=>{live.current=true;return()=>{live.current=false;invalidate();};},[]);
 useEffect(()=>{clear();},[scope,disabled]);
 const chosen=draft?.scope===scope?draft.value:null;
 const count=(n:number,singular:string,plural:string)=>n+' '+(n===1?singular:plural);
 const choose=async()=>{
  if(disabled||busy||nativeToken.current)return;
  clear();const captured=scope;
  if(folderEvidenceNative?.chooseText){
   const id=newTextPickerToken();nativeToken.current=id;setBusy(true);
   const guard=()=>live.current&&nativeToken.current===id&&current.current.scope===captured&&!current.current.disabled;
   try{
    const value=await folderEvidenceNative.chooseText(id);
    if(!guard())return;const r=reviewNativeRevisionTextFile(value);
    if('error'in r)setNotice(r.error);else setDraft({scope:captured,value:r.draft});
   }catch{if(guard())setNotice('Could not read this selected file. Your draft is unchanged.');}
   finally{if(guard()){nativeToken.current=null;setBusy(false);}}
  }else if(input.current){chooser.current={token:Symbol('recall-file-picker'),scope:captured};input.current.click();}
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
   const r=reviewRevisionTextFile(file.name,file.type,file.size,bytes);
   if('error'in r)setNotice(r.error);else setDraft({scope:captured,value:r.draft});
  }catch{if(guard())setNotice('Could not read this selected file. Your draft is unchanged.');}
  finally{if(guard()){token.current=null;setBusy(false);}}
 };
 if(!revisionFilePickerAvailable())return null;
 const disabledNow=disabled||busy;
 return <View style={s.panel} testID="revision-file-picker">
  <Text style={s.title}>Already have a question list?</Text>
  <Text style={s.copy}>Choose one .txt or .md file you wrote. Use the format above (1–10 cards, up to 5,000 characters). Nothing is uploaded or sent to AI.</Text>
  {Platform.OS==='web'&&createElement('input',{ref:input,type:'file',accept:'.txt,.md,text/plain,text/markdown',disabled:disabledNow,'aria-hidden':true,tabIndex:-1,'data-testid':'revision-file-input',style:{display:'none'},onChange:onFile})}
  {!chosen&&<Pressable accessibilityRole="button" disabled={disabledNow} accessibilityState={{disabled:disabledNow}} onPress={()=>void choose()} style={[art.tile,s.action,disabledNow&&s.disabled]}><Text style={art.label}>{busy?'Reading chosen recall file…':'Choose recall text file'}</Text></Pressable>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.warning}>{notice}</Text>}
  {chosen&&<View style={s.review}>
    <Text style={s.title}>{chosen.name}</Text>
    <Text style={s.copy}>{count(chosen.rows.length,'valid card','valid cards')} · {count(chosen.rows.filter(r=>!r.choices).length,'flashcard','flashcards')} · {count(chosen.rows.filter(r=>r.choices).length,'quiz','quizzes')}.</Text>
    <Text style={s.copy}>{hasText?'Reviewing this file replaces the unsaved text currently in the editor.':'Review each card before choosing which to save.'} No saved cards change yet.</Text>
    <Pressable accessibilityRole="button" disabled={disabledNow} accessibilityState={{disabled:disabledNow}} onPress={()=>{if(!disabledNow&&current.current.scope===scope){current.current.onChoose(chosen,scope);clear();}}} style={[art.primary,s.action,disabledNow&&s.disabled]}><Text style={art.label}>Review imported recall cards</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={disabledNow} onPress={clear} style={[art.tile,s.action]}><Text style={art.label}>Discard selected file</Text></Pressable>
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:8,borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:10},title:{fontSize:14,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:12,lineHeight:18,color:blue.ink},review:{gap:8,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border,borderRadius:8,padding:9},
 action:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8,paddingVertical:7},disabled:{opacity:.55},warning:{fontSize:13,lineHeight:18,color:semantic.pending.ink,fontWeight:'700'}
});
