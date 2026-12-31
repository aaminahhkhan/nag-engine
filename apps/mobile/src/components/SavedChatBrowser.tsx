import {useEffect,useMemo,useRef,useState} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {searchSavedChat,validProjectDate,validLifeQuestTimezone,buildSavedChatTextCopy,SAVED_CHAT_COPY_LIMIT,type SavedChatTextCopy,type DeviceChatRow,type SavedChatSender} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as tone} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {canSaveArchive,saveReviewedLocalFile} from '../lib/archiveFile';
const PAGE=8,MAX_SELECTED=SAVED_CHAT_COPY_LIMIT;
type SelectionKind='remove'|'copy';
type SelectionReview={owner:string;epoch:number;zone:string;ids:string[];kind:SelectionKind;copy?:SavedChatTextCopy};
function rowTime(row:DeviceChatRow,zone:string){
 try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(row.at));}
 catch{return row.at;}
}
const who=(row:DeviceChatRow)=>row.from==='you'?'You':'X';
export default function SavedChatBrowser({owner,rows,zone,epoch,busy,onVerifyCopy,onReviewFocus,onRemove,onBack}:{
 owner:string;rows:readonly DeviceChatRow[];zone:string;epoch:number;busy:boolean;
 onReviewFocus?:()=>void;
 onVerifyCopy:(ids:readonly string[],epoch:number,rows:readonly DeviceChatRow[])=>Promise<boolean>;
 onRemove:(ids:readonly string[],epoch:number)=>Promise<boolean>;onBack:()=>void;
}){
 const s=usePaletteStyles(base),b=usePaletteStyles(art);
 const [query,setQuery]=useState(''),[sender,setSender]=useState<SavedChatSender>('all'),[day,setDay]=useState(''),[dateOpen,setDateOpen]=useState(false),[limit,setLimit]=useState(PAGE);
 const [selecting,setSelecting]=useState<SelectionKind|null>(null),[selected,setSelected]=useState<string[]>([]),[expanded,setExpanded]=useState<ReadonlySet<string>>(()=>new Set()),[confirm,setConfirm]=useState<SelectionReview|null>(null),[notice,setNotice]=useState(''),[working,setWorking]=useState(false);
 const oldEpoch=useRef(epoch),oldZone=useRef(zone),oldOwner=useRef(owner),mounted=useRef(true),lock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;}},[]);
 useEffect(()=>{
  if(oldEpoch.current===epoch&&oldZone.current===zone&&oldOwner.current===owner)return;
  oldEpoch.current=epoch;oldZone.current=zone;oldOwner.current=owner;setSelected([]);setConfirm(null);setExpanded(new Set());setLimit(PAGE);
  if(!lock.current&&(selected.length||confirm))setNotice('Saved messages changed. Choose the exact messages again.');
 },[epoch,zone,owner]);
 const validDay=!day.trim()||validProjectDate(day.trim())&&validLifeQuestTimezone(zone);
 const results=useMemo(()=>validDay?searchSavedChat(rows,{text:query,sender,...(day.trim()?{day:day.trim()}:{})},zone):[],[rows,query,sender,day,zone,validDay]);
 const activeConfirm=confirm&&confirm.epoch===epoch&&confirm.zone===zone&&confirm.owner===owner?confirm:null;
 const latest=useRef({owner,epoch,zone,confirm:activeConfirm,verify:onVerifyCopy});latest.current={owner,epoch,zone,confirm:activeConfirm,verify:onVerifyCopy};
 const disabled=busy||working;
 useEffect(()=>{
  if(activeConfirm?.kind!=='copy')return;
  const frame=requestAnimationFrame(()=>onReviewFocus?.());
  return()=>cancelAnimationFrame(frame);
 },[activeConfirm]);
 const clearSelection=()=>{setSelected([]);setConfirm(null);setExpanded(new Set());setLimit(PAGE);setNotice('');};
 const reset=()=>{setQuery('');setSender('all');setDay('');setDateOpen(false);clearSelection();};
 const select=(id:string)=>{
  if(disabled||!results.some(row=>row.id===id))return;
  if(selected.includes(id)){setSelected(v=>v.filter(x=>x!==id));setNotice('');}
  else if(selected.length>=MAX_SELECTED)setNotice('Choose up to 20 messages at a time.');
  else{setSelected(v=>[...v,id]);setNotice('');}
 };
 const review=()=>{
  if(disabled||!selected.length||selected.some(id=>!results.some(row=>row.id===id)))return;
  if(!selecting)return;
  const copy=selecting==='copy'?buildSavedChatTextCopy(rows,selected,zone):undefined;
  if(selecting==='copy'&&!copy){setNotice('The exact selected copy could not be prepared. Choose the messages again.');return;}
  Keyboard.dismiss();setNotice('');setConfirm({owner,epoch,zone,kind:selecting,ids:[...selected],...(copy?{copy}:{})});
 };
 const remove=async()=>{
  if(!activeConfirm||activeConfirm.kind!=='remove'||disabled||lock.current)return;
  lock.current=true;setWorking(true);setNotice('');
  try{
   const ok=await onRemove(activeConfirm.ids,activeConfirm.epoch);
   if(!mounted.current)return;
   setConfirm(null);setSelected([]);setSelecting(null);setExpanded(new Set());
   setNotice(ok?'Selected saved messages removed. Other messages and your draft stay.':'Could not verify the exact saved selection. Choose again.');
  }catch{if(mounted.current){setConfirm(null);setSelected([]);setNotice('Could not remove the exact saved selection. Nothing was deliberately removed.');}}
  finally{lock.current=false;if(mounted.current)setWorking(false);}
 };
 // Use the same reviewed bytes for the file and for the exact verification.
 // No file can be saved after a peer change, owner/zone change or close.
 const saveCopy=async()=>{
  if(!activeConfirm||activeConfirm.kind!=='copy'||!activeConfirm.copy||disabled||lock.current||!canSaveArchive)return;
  const exact=activeConfirm,copy=activeConfirm.copy;
  const guard=async()=>{
   const current=()=>mounted.current&&latest.current.confirm===exact&&latest.current.epoch===exact.epoch&&latest.current.zone===exact.zone&&latest.current.owner===exact.owner;
   if(!current()||!await latest.current.verify(exact.ids,exact.epoch,copy.rows)||!current())throw Error('The reviewed saved messages changed. Choose them again.');
  };
  lock.current=true;setWorking(true);setNotice('');
  try{
   const result=await saveReviewedLocalFile(copy.text,copy.filename,'text/plain',guard);
   if(!mounted.current)return;
   if(result==='cancelled'){setNotice('No file saved.');return;}
   setConfirm(null);setSelected([]);setSelecting(null);setExpanded(new Set());
   setNotice(result==='saved'?'Private chat copy saved in the chosen folder. Saved messages and your draft stay.':'Private chat download started. Saved messages and your draft stay.');
  }catch{if(mounted.current){setConfirm(null);setSelected([]);setNotice('Could not verify or save the selected copy. Nothing was deliberately saved. Choose the messages again.');}}
  finally{lock.current=false;if(mounted.current)setWorking(false);}
 };
 const startSelection=(kind:SelectionKind)=>{setSelecting(current=>current===kind?null:kind);setSelected([]);setConfirm(null);setNotice('');};
 const action=(label:string,doIt:()=>void,primary=false,blocked=false,danger=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||blocked}} disabled={disabled||blocked} onPress={doIt}
  style={({pressed})=>[s.action,primary?b.primary:danger?s.danger:s.secondary,(disabled||blocked)&&s.disabled,pressed&&b.pressed]}><Text style={primary?b.label:danger?s.dangerText:s.secondaryText}>{label}</Text></Pressable>;
 const messageRow=(row:DeviceChatRow,index:number,reviewing=false)=>{
  const open=expanded.has(row.id),long=row.text.length>180||row.text.split('\n').length>3,chosen=selected.includes(row.id);
  return <View key={row.id} style={[s.row,row.from==='x'&&s.reply,chosen&&selecting&&s.chosen]} testID={'saved-chat-row-'+row.id}>
   <View style={s.rowHead}><Text style={[s.sender,row.from==='x'&&s.replySender]}>{who(row)}</Text><Text style={s.when}>{rowTime(row,zone)}</Text></View>
   {selecting&&!reviewing&&<Pressable accessibilityRole="checkbox" accessibilityLabel={'Select saved message '+(index+1)+' from '+who(row)} accessibilityState={{checked:chosen,disabled}} aria-checked={chosen} disabled={disabled} onPress={()=>select(row.id)} style={[s.choice,chosen&&s.choiceOn]}>
     <Text style={chosen?s.choiceTextOn:s.choiceText}>{chosen?'✓ Selected':'□ Select message'}</Text>
   </Pressable>}
   <Text selectable numberOfLines={long&&!open&&!reviewing?4:undefined} style={s.message}>{row.text}</Text>
   {long&&!reviewing&&<Pressable accessibilityRole="button" accessibilityLabel={(open?'Collapse':'Read full')+' saved message '+(index+1)} accessibilityState={{expanded:open}} onPress={()=>setExpanded(previous=>{const next=new Set(previous);if(next.has(row.id))next.delete(row.id);else next.add(row.id);return next;})} style={s.textLink}><Text style={s.secondaryText}>{open?'Show less':'Read full message'}</Text></Pressable>}
  </View>;
 };
 return <View style={s.root} testID="saved-chat-browser">
  <View style={s.hero}><Text accessibilityRole="header" style={s.heading}>{activeConfirm?activeConfirm.kind==='copy'?'Review private chat copy':'Review selected messages':'Saved conversations'}</Text><Text style={s.copy}>{activeConfirm?activeConfirm.kind==='copy'?'Only these selected messages. No drafts, separate memory notes or upload.':'Remove only these exact saved copies. Your open conversation, separate memory notes and unsent draft stay.':'Search only your saved device messages. Search text never becomes a message or an AI prompt.'}</Text></View>
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
  {activeConfirm?<View style={activeConfirm.kind==='copy'?s.copyReview:s.confirm} testID={activeConfirm.kind==='copy'?'saved-chat-copy-review':'saved-chat-selected-review'}>
    <Text accessibilityRole="header" style={s.summary}>{activeConfirm.ids.length} selected {activeConfirm.kind==='copy'?'· private text copy':'· remove from saved history?'}</Text>
    {activeConfirm.copy&&<View style={s.count}><Text style={s.fileName}>{activeConfirm.copy.filename}</Text><Text style={s.copy}>Oldest first · {zone}. Keep the copy private.</Text></View>}
    {activeConfirm.copy?activeConfirm.copy.rows.map((row,index)=>messageRow(row,index,true)):activeConfirm.ids.map((id,index)=>{const row=rows.find(r=>r.id===id);return row?messageRow(row,index,true):null;})}
    {activeConfirm.kind==='copy'?<>
      {action(working?'Saving private copy…':'Save private text file',()=>void saveCopy(),true,!canSaveArchive)}
      {!canSaveArchive&&<Text style={s.copy}>File saving is available on Android and the web in this build.</Text>}
      {action('Change selected messages',()=>{setConfirm(null);setNotice('Nothing saved.');})}
    </>:<>
      {action('Confirm remove selected messages',()=>void remove(),false,activeConfirm.ids.some(id=>!rows.some(row=>row.id===id)),true)}
      {action('Keep selected messages',()=>{setConfirm(null);setNotice('Nothing removed.');})}
    </>}
  </View>:<>
    <View style={s.filter}>
     <Text style={s.label}>Search saved text</Text>
     <TextInput accessibilityLabel="Search saved messages" placeholder="Words or a phrase" placeholderTextColor={tone.muted.ink} value={query} maxLength={160} editable={!disabled} onChangeText={text=>{setQuery(text);clearSelection();}} style={s.input} returnKeyType="search" onSubmitEditing={()=>Keyboard.dismiss()}/>
     <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Message sender">{(['all','you','x'] as const).map(id=>{
      const label=id==='all'?'Everyone':id==='you'?'You':'X',current=sender===id;
      return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{checked:current,disabled}} aria-checked={current} disabled={disabled} onPress={()=>{setSender(id);clearSelection();}} style={[s.chip,current&&s.chipOn]}><Text style={[s.chipText,current&&s.chipTextOn]}>{current?'✓ ':''}{label}</Text></Pressable>;
     })}</View>
     <Pressable accessibilityRole="button" accessibilityLabel={dateOpen?'Hide date filter':'Filter by saved date'} accessibilityState={{expanded:dateOpen,disabled}} aria-expanded={dateOpen} disabled={disabled} onPress={()=>{setDateOpen(v=>!v);if(dateOpen){setDay('');clearSelection();}}} style={s.textLink}><Text style={s.secondaryText}>{dateOpen?'Remove date filter':'Filter by date'}</Text></Pressable>
     {dateOpen&&<><Text style={s.label}>Profile date · {zone}</Text><TextInput accessibilityLabel="Saved message date" placeholder="YYYY-MM-DD or leave blank" placeholderTextColor={tone.muted.ink} value={day} maxLength={10} editable={!disabled} onChangeText={value=>{setDay(value);clearSelection();}} style={s.input}/>{!validDay&&<Text accessibilityRole="alert" style={s.warn}>Enter a valid date in YYYY-MM-DD, or leave it blank.</Text>}</>}
     {!!(query||sender!=='all'||day)&&action('Reset search filters',reset)}
    </View>
    <View style={s.count}><Text accessibilityLiveRegion="polite" style={s.summary}>{results.length} of {rows.length} saved message{rows.length===1?'':'s'}</Text>{selecting?<Text style={s.copy}>{selected.length} selected · up to {MAX_SELECTED}</Text>:<Text style={s.copy}>Newest first</Text>}</View>
    {rows.length>0&&<View style={s.selectionActions}>
      {selecting?action('Cancel selection',()=>startSelection(selecting)):<>
        {action('Choose messages to save',()=>startSelection('copy'),false,!results.length||!canSaveArchive)}
        {action('Select messages to remove',()=>startSelection('remove'),false,!results.length)}
      </>}
    </View>}
    {selecting&&selected.length>0&&action((selecting==='copy'?'Review private copy (':'Review selected removal (')+selected.length+')',review,true)}
    {!results.length&&<Text style={s.empty}>{!validDay?'Correct the date to search.':rows.length?'No saved messages match these filters.':'No messages are saved on this device yet.'}</Text>}
    {results.slice(0,limit).map((row,index)=>messageRow(row,index))}
    {limit<results.length&&action('Show more saved messages',()=>setLimit(n=>n+PAGE))}
    {selecting&&selected.length>0&&action(selecting==='copy'?'Review private copy':'Review selected removal',review,true)}
  </>}
  {action('Back to history settings',onBack)}
 </View>;
}
const base=StyleSheet.create({
 root:{gap:9},hero:{padding:10,borderRadius:10,borderWidth:1,borderColor:tone.plan.border,backgroundColor:tone.plan.surface,gap:4},heading:{fontSize:19,fontWeight:'800',color:tone.plan.ink,lineHeight:24},copy:{fontSize:13,lineHeight:18,color:blue.ink},label:{fontSize:13,fontWeight:'800',color:blue.ink},filter:{gap:6},input:{minHeight:44,borderRadius:8,borderWidth:1,borderColor:tone.plan.border,padding:9,backgroundColor:blue.paper,color:blue.ink,fontSize:14},
 chips:{flexDirection:'row',gap:5},chip:{flex:1,minHeight:44,minWidth:0,borderWidth:1,borderColor:tone.plan.border,borderRadius:7,justifyContent:'center',alignItems:'center',padding:5,backgroundColor:blue.paper},chipOn:{backgroundColor:tone.plan.surface,borderColor:tone.plan.ink,borderWidth:2},chipText:{color:tone.plan.ink,fontSize:13,fontWeight:'700'},chipTextOn:{fontWeight:'800'},textLink:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:5},count:{backgroundColor:tone.muted.surface,borderColor:tone.muted.border,borderWidth:1,borderRadius:8,padding:8,gap:3},summary:{color:blue.ink,fontSize:14,fontWeight:'800'},empty:{fontSize:14,lineHeight:19,color:blue.ink,padding:9},
 row:{padding:10,borderRadius:9,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,gap:7},reply:{backgroundColor:tone.plan.surface,borderColor:tone.plan.border},chosen:{borderColor:tone.care.ink,borderWidth:2,backgroundColor:tone.care.surface},rowHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5,flexWrap:'wrap'},sender:{color:blue.ink,fontSize:13,fontWeight:'800'},replySender:{color:tone.plan.ink},when:{color:blue.secondary,fontSize:11,lineHeight:16},message:{color:blue.ink,fontSize:14,lineHeight:20},choice:{minHeight:44,borderRadius:7,borderWidth:1,borderColor:tone.care.border,justifyContent:'center',padding:8},choiceOn:{backgroundColor:tone.care.surface,borderColor:tone.care.ink},choiceText:{color:tone.care.ink,fontSize:13,fontWeight:'700'},choiceTextOn:{color:tone.care.ink,fontSize:13,fontWeight:'800'},
 action:{minHeight:44,padding:8,alignItems:'center',justifyContent:'center'},secondary:{borderWidth:1,borderColor:tone.plan.border,backgroundColor:blue.paper,borderRadius:7},secondaryText:{fontSize:13,fontWeight:'800',color:tone.plan.ink,textAlign:'center'},danger:{backgroundColor:tone.pending.surface,borderColor:tone.pending.ink,borderWidth:1,borderRadius:7},dangerText:{fontSize:13,fontWeight:'800',color:tone.pending.ink,textAlign:'center'},fileName:{fontSize:12,fontWeight:'700',color:blue.ink,lineHeight:17},selectionActions:{gap:6},copyReview:{gap:8,padding:9,borderRadius:9,borderWidth:1,borderColor:tone.care.border,backgroundColor:tone.care.surface},confirm:{gap:8,padding:9,borderRadius:9,borderWidth:1,borderColor:tone.pending.border,backgroundColor:tone.pending.surface},notice:{color:blue.ink,fontSize:13,lineHeight:18},warn:{color:tone.pending.ink,fontSize:12,lineHeight:17},disabled:{opacity:.55},
});
