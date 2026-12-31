import {useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Keyboard,Modal,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {ACHIEVEMENT_NOTES_MAX,validateAchievementNoteDraft,type AchievementNote,type AchievementNoteReview,type AchievementNotes,type AchievementNoteDraft,type ChatAchievementMemoryIntent} from '@foundation/core';
import {useAchievementNotes} from '../lib/useAchievementNotes';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import type {AchievementLeaveGuard} from './AchievementsScreen';

type Draft={mode:'create'|'edit';id:string;original:AchievementNotes;initial:AchievementNoteDraft;values:AchievementNoteDraft};
const blank=()=>({title:'',note:''});
export default function AchievementNoteShelf({owner,onBack,registerLeave,onBusyChange,initialIntent,backLabel='Back to photo memories',onSaved}:{owner:string;onBack:()=>void;registerLeave:(guard:AchievementLeaveGuard|null)=>void;onBusyChange:(busy:boolean)=>void;initialIntent?:Exclude<ChatAchievementMemoryIntent,{kind:'clarify'}>;backLabel?:string;onSaved?:(mode:AchievementNoteReview['mode'])=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttons),archive=useAchievementNotes(owner);
 const [draft,setDraft]=useState<Draft|null>(null),[review,setReview]=useState<AchievementNoteReview|null>(null),[selected,setSelected]=useState<string|null>(null),[message,setMessage]=useState(''),[search,setSearch]=useState(initialIntent?.kind==='search'?initialIntent.term:''),[leave,setLeave]=useState<(()=>void)|null>(null);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),alive=useRef(true),initialConsumed=useRef(false);
 const leavePanel=usePanelKeyboard(leave?'written-memory-leave':null,()=>setLeave(null));
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useLayoutEffect(()=>{onBusyChange(archive.busy);return()=>onBusyChange(false);},[onBusyChange,archive.busy]);
 useEffect(()=>{
   if(initialConsumed.current||!archive.book||archive.busy)return;
   initialConsumed.current=true;
   if(initialIntent?.kind!=='draft')return;
   if(archive.book.notes.length>=ACHIEVEMENT_NOTES_MAX){setMessage('Your written shelf is full. Export or remove a memory before adding another.');return;}
   // The authored seed is not saved. A non-empty seed counts as unsaved
   // content even when the user has not yet edited either field.
   setDraft({mode:'create',id:Crypto.randomUUID(),original:archive.book,initial:blank(),values:initialIntent.draft});
 },[archive.book,archive.busy,initialIntent]);
 const mode=review?(review.mode==='remove'?'remove':'review'):draft?'draft':selected?'detail':'library';
 useLayoutEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[mode]);
 const dirty=!!review||!!draft&&(draft.values.title!==draft.initial.title||draft.values.note!==draft.initial.note);
 const clear=()=>{setDraft(null);setReview(null);setSelected(null);setMessage('');};
 const guard=(next:()=>void)=>{if(archive.busy||leave)return true;if(dirty){Keyboard.dismiss();setLeave(()=>next);return true;}return false;};
 useLayoutEffect(()=>{registerLeave(guard);return()=>registerLeave(null);});
 const request=(next:()=>void)=>{if(!guard(next))next();};
 const backLibrary=()=>request(clear);
 const button=(label:string,onPress:()=>void,primary=false,disabled=archive.busy,danger=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.button,primary&&art.primary,danger&&s.danger,disabled&&s.disabled]}><Text style={[art.label,s.buttonLabel,danger&&s.dangerText]}>{label}</Text></Pressable>;
 const current=archive.book?.notes.find(n=>n.id===selected);
 const openDraft=(note?:AchievementNote)=>{
   if(!archive.book||archive.busy)return;
   const values=note?{title:note.title,note:note.note}:blank();
   setDraft({mode:note?'edit':'create',id:note?.id??Crypto.randomUUID(),original:archive.book,initial:values,values});setReview(null);setMessage('');
 };
 const checkDraft=()=>{
   if(!draft||!archive.book)return;
   const error=validateAchievementNoteDraft(draft.values);if(error){setMessage(error);return;}
   if(JSON.stringify(draft.original)!==JSON.stringify(archive.book)){setMessage('Your saved memories changed. Discard this draft and open the current note.');return;}
   Keyboard.dismiss();setMessage('');setReview({owner,original:draft.original,draft:{title:draft.values.title.trim(),note:draft.values.note.trim()},id:draft.id,mode:draft.mode});
 };
 const confirm=async()=>{
   if(!review||archive.busy)return;
   const result=await archive.save(review);if(!alive.current)return;
   if(!result.ok){setMessage(result.error);return;}
   setSelected(review.mode==='remove'?null:review.id);setDraft(null);setReview(null);
   setMessage(review.mode==='remove'?'Written memory removed from this device.':review.mode==='edit'?'Written memory updated.':'Written memory saved. Nothing was awarded.');onSaved?.(review.mode);
 };
 const reload=()=>request(()=>{clear();void archive.reload();});
 const query=search.trim().toLocaleLowerCase();
 const visible=archive.book?.notes.filter(n=>!query||(n.title+' '+n.note).toLocaleLowerCase().includes(query))??[];
 const successMessage=['Written memory removed from this device.','Written memory updated.','Written memory saved. Nothing was awarded.'].includes(message);
 const displayed=review?.mode==='remove'?review.original.notes.find(n=>n.id===review.id):current;
 return <View style={s.root} testID="written-memory-shelf">
  <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={s.header}><Text accessibilityRole="header" style={s.heading}>Written memories</Text><Text style={s.light}>Keep a moment even if you don’t have a photo.</Text><Text style={s.lightSmall}>Private notes on this device. Not photo proof, promise evidence, or a reward.</Text></View>
   {!!archive.error&&<View style={s.warning}><Text accessibilityRole="alert" style={s.warningInk}>{archive.error}</Text>{button('Reload written memories',reload,false)}</View>}
   {!!message&&message!==archive.error&&<View style={successMessage?s.good:s.warning}><Text accessibilityLiveRegion="polite" style={successMessage?s.goodInk:s.warningInk}>{message}</Text></View>}
   {!archive.book&&!archive.error?<ActivityIndicator color={blue.gold}/>:null}
   {archive.book&&mode==='library'?<>
     <View style={s.identity}><Text style={s.identityTitle}>{archive.book.notes.length} written {archive.book.notes.length===1?'memory':'memories'}</Text><Text style={s.identityCopy}>These stay separate from your photo memories.</Text>{button('Write a memory',()=>openDraft(),true,archive.busy||archive.book.notes.length>=ACHIEVEMENT_NOTES_MAX)}</View>
     {archive.book.notes.length>=ACHIEVEMENT_NOTES_MAX&&<Text style={s.lightSmall}>The written shelf is full. Export Plans and notes or remove a memory.</Text>}
     {!!archive.book.notes.length&&<TextInput accessibilityLabel="Find written memories" value={search} onChangeText={setSearch} style={s.input} placeholder="Find a written memory" placeholderTextColor={blue.secondary}/>}
     {!archive.book.notes.length?<View style={s.paper}><Text style={s.title}>A page for your first moment</Text><Text style={s.copy}>A completed demo, an exam result, or a small win. You choose what matters.</Text></View>:!visible.length?<View style={s.paper}><Text style={s.copy}>No written memories match your search.</Text></View>:visible.map(n=><Pressable key={n.id} accessibilityRole="button" accessibilityLabel={'Open written memory: '+n.title} disabled={archive.busy} onPress={()=>{setSelected(n.id);setMessage('');}} style={s.tile} testID="written-memory-card"><View style={s.badge}><Text style={s.badgeInk}>✎</Text></View><View style={s.tileCopy}><Text style={s.title}>{n.title}</Text><Text style={s.copy} numberOfLines={2}>{n.note}</Text><Text style={s.small}>{new Date(n.createdAt).toLocaleDateString()}</Text></View></Pressable>)}
   </>:null}
   {draft&&!review?<View style={s.paper}>
     <Text accessibilityRole="header" style={s.title}>{draft.mode==='edit'?'Edit written memory':'New written memory'}</Text>
     <Text style={s.label}>What do you want to remember?</Text>
     <TextInput accessibilityLabel="Written memory title" value={draft.values.title} maxLength={80} editable={!archive.busy} onChangeText={title=>{setMessage('');setDraft(d=>d?{...d,values:{...d.values,title}}:d);}} style={s.input} placeholder="e.g. Finished my first prototype" placeholderTextColor={blue.secondary}/>
     <Text style={s.label}>Write it in your own words</Text>
     <TextInput accessibilityLabel="Written memory note" value={draft.values.note} maxLength={500} editable={!archive.busy} multiline onChangeText={note=>{setMessage('');setDraft(d=>d?{...d,values:{...d.values,note}}:d);}} style={[s.input,s.note]} placeholder="What happened, and why did it matter?" placeholderTextColor={blue.secondary}/>
     <Text style={s.small}>{draft.values.note.length}/500 · No photo required.</Text>
   </View>:null}
   {review&&review.mode!=='remove'?<View style={s.paper} testID="written-memory-review"><Text accessibilityRole="header" style={s.title}>Review your written memory</Text><Text style={s.stamp}>YOUR OWN WORDS · PRIVATE</Text><Text style={s.title}>{review.draft.title}</Text><Text style={s.copy}>{review.draft.note}</Text><Text style={s.small}>Saved only after you confirm. No cloud backup, AI sharing, task checkmark or reward.</Text></View>:null}
   {(mode==='detail'||mode==='remove')&&displayed?<View style={s.paper} testID="written-memory-detail"><Text style={s.stamp}>{mode==='remove'?'REMOVE FROM THIS DEVICE':'KEPT IN YOUR WORDS'}</Text><Text accessibilityRole="header" style={s.title}>{displayed.title}</Text><Text style={s.copy}>{displayed.note}</Text><Text style={s.small}>Kept {new Date(displayed.createdAt).toLocaleDateString()}{displayed.updatedAt!==displayed.createdAt?' · Edited '+new Date(displayed.updatedAt).toLocaleDateString():''}</Text>{mode==='remove'?<View style={s.warning}><Text style={s.warningInk}>Remove this note? Your photos and any private photo backups stay unchanged.</Text></View>:<Text style={s.small}>Written memory only · not verified evidence.</Text>}</View>:null}
   {mode==='detail'&&!current?<View style={s.warning}><Text style={s.warningInk}>That note is no longer available. Reload your written memories.</Text></View>:null}
  </ScrollView>
  <View style={s.dock}>
   {mode==='library'?button(backLabel,()=>request(onBack)):
    mode==='draft'?<>{button('Review written memory',checkDraft,true,archive.busy||!archive.book)}{button('Discard draft',backLibrary,false,archive.busy,true)}</>:
    mode==='review'?<>{button('Keep written memory',()=>void confirm(),true,archive.busy||!archive.book)}{button('Edit draft',()=>{setReview(null);setMessage('');})}{button('Discard draft',backLibrary,false,archive.busy,true)}</>:
    mode==='remove'?<>{button('Confirm remove written memory',()=>void confirm(),true,archive.busy||!archive.book,true)}{button('Keep written memory',()=>{setReview(null);setMessage('');})}</>:
    <>{current?button('Edit written memory',()=>openDraft(current),true):null}{current?button('Remove written memory',()=>{if(archive.book){setMessage('');setReview({mode:'remove',id:current.id,owner,original:archive.book,draft:{title:current.title,note:current.note}});}},false,archive.busy,true):null}{button('Back to written memories',backLibrary)}</>}
  </View>
  {!!leave&&<Modal visible transparent animationType="none" onRequestClose={()=>setLeave(null)}><View style={s.shade}><View ref={leavePanel} testID="written-memory-leave" style={s.paper} accessibilityViewIsModal role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}><Text accessibilityRole="header" style={s.title}>Leave this written memory?</Text><Text style={s.copy}>Nothing will be saved or removed unless you confirm.</Text>{button('Keep writing',()=>setLeave(null),true,false)}{button('Discard and continue',()=>{const next=leave;setLeave(null);clear();next?.();},false,false,true)}</View></View></Modal>}
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0},scroll:{flex:1,minHeight:0},content:{padding:12,gap:10,paddingBottom:20},header:{gap:5},heading:{fontSize:21,fontWeight:'800',color:blue.cream},light:{color:blue.cream,fontSize:14,lineHeight:20},lightSmall:{color:blue.cream,fontSize:12,lineHeight:17},identity:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,padding:12,borderRadius:10,gap:7},identityTitle:{color:semantic.plan.ink,fontSize:17,fontWeight:'800'},identityCopy:{color:semantic.plan.ink,fontSize:13,lineHeight:18},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,padding:12,borderRadius:10,gap:10},title:{color:blue.ink,fontSize:17,fontWeight:'800'},copy:{fontSize:14,lineHeight:20,color:blue.ink},small:{fontSize:12,lineHeight:17,color:blue.secondary},stamp:{fontSize:11,fontWeight:'800',letterSpacing:.8,color:blue.ember},label:{color:blue.ink,fontSize:14,fontWeight:'700'},input:{backgroundColor:'#fff8e7',borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,minHeight:44,padding:10,color:blue.ink},note:{minHeight:110,textAlignVertical:'top'},tile:{flexDirection:'row',alignItems:'center',gap:10,padding:11,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,minHeight:76},tileCopy:{flex:1,minWidth:0,gap:3},badge:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border,borderWidth:1,borderRadius:7,padding:8},badgeInk:{fontSize:21,color:semantic.done.ink},button:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:10,borderRadius:8},buttonLabel:{textAlign:'center',fontSize:13},disabled:{opacity:.5},danger:{borderColor:blue.ember,backgroundColor:'#422735'},dangerText:{color:blue.cream},warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,padding:10,borderRadius:8,gap:7},warningInk:{color:semantic.pending.ink,fontSize:13,lineHeight:19},good:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border,borderWidth:1,padding:10,borderRadius:8},goodInk:{color:semantic.done.ink,fontSize:13,lineHeight:19},dock:{padding:10,gap:6,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},shade:{flex:1,backgroundColor:'#19182bd9',justifyContent:'center',alignItems:'center',padding:16}});
