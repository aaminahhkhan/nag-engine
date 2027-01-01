import {useEffect,useRef,useState} from 'react';
import {Keyboard,Platform,Pressable,StyleSheet,Text,TextInput,View,type ViewProps} from 'react-native';
import {formatProjectDate,MAX_PROJECT_TASK_LINKS,profileDayKey,projectTaskCandidateStillMatches,projectTaskLinkFromRow,projectTaskLinkQuery,type ProjectCard,type ProjectTaskLink,type ProjectTaskRead,type SavedTaskResult,type SavedTaskRow} from '@foundation/core';
import {readProjectAgendaLinks,searchProjectAgendaTasks,type ProjectTaskLinkScope} from '../lib/projectTaskLinkReads';
import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';

const noLinks:ProjectTaskLink[]=[];
const statusLabel=(status:'pending'|'done'|'skipped')=>status==='done'?'Checked off':status==='skipped'?'Skipped':'Pending';
export type ProjectAgendaLinkReview={action:'add'|'remove';original:ProjectCard;link:ProjectTaskLink;candidate?:SavedTaskRow;key:string};
type Props={card:ProjectCard;scope:ProjectTaskLinkScope;ready:boolean;saving:boolean;onChange:(review:ProjectAgendaLinkReview,guard:()=>boolean)=>Promise<{ok:boolean;error?:string}>;onOpenRecord?:(row:ProjectTaskRead,guard:()=>boolean)=>Promise<boolean>;initialOpen?:boolean;initialSearch?:{name:string;day:string};onClose?:()=>void};
export default function ProjectAgendaLinks({card,scope,ready,saving,onChange,onOpenRecord,initialOpen=false,initialSearch,onClose}:Props){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttonArt);
 const links=card.taskLinks??noLinks;
 const key=JSON.stringify([scope,card,ready]);
 const live=useRef({key,ready});live.current={key,ready};
 const alive=useRef(true),command=useRef<AbortController|null>(null),locked=useRef(false);
 const focused=!!initialSearch,searchStarted=useRef(false);
 const [open,setOpen]=useState(initialOpen||focused),[refresh,setRefresh]=useState(0),[snapshot,setSnapshot]=useState<{key:string;rows:ProjectTaskRead[]}|null>(null),[readFailed,setReadFailed]=useState(false);
 const [finding,setFinding]=useState(focused),[name,setName]=useState(initialSearch?.name??''),[day,setDay]=useState(initialSearch?.day??''),[search,setSearch]=useState<{key:string;value:SavedTaskResult}|null>(null),[selected,setSelected]=useState<string|null>(null),[limit,setLimit]=useState(6),[visibleLinks,setVisibleLinks]=useState(6);
 const [review,setReview]=useState<ProjectAgendaLinkReview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;command.current?.abort();};},[]);
 useProjectDraftGuard(finding||!!review);
 const blocked=saving||busy,scopeCurrent=(expected:string)=>alive.current&&live.current.key===expected&&live.current.ready&&profileDayKey(new Date(),scope.zone)===scope.today;
 useEffect(()=>{
  setSnapshot(null);setReadFailed(false);
  if(!open||!ready||!links.length)return;
  const controller=new AbortController();let active=true;
  const current=()=>active&&scopeCurrent(key);
  const timer=setTimeout(()=>controller.abort(),8000);
  void readProjectAgendaLinks(scope,links,current,controller.signal).then(rows=>{if(current()&&!controller.signal.aborted)setSnapshot({key,rows});})
   .catch(()=>{if(active&&live.current.key===key)setReadFailed(true);}).finally(()=>clearTimeout(timer));
  return()=>{active=false;clearTimeout(timer);controller.abort();};
 },[key,open,refresh]);
 const currentRows=snapshot?.key===key?snapshot.rows:null;
 const clearReview=()=>{command.current?.abort();setReview(null);setFinding(false);setSearch(null);setSelected(null);setError('');setName('');setDay('');};
 const button=(label:string,run:()=>void,primary=false,off=false,visible=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:blocked||off}} disabled={blocked||off} onPress={run} style={({pressed})=>[primary?s.primary:s.secondary,(blocked||off)&&s.disabled,pressed&&art.pressed]}><Text style={primary?art.label:s.buttonText}>{visible}</Text></Pressable>;
 const query=projectTaskLinkQuery(name,day,scope.today);
 const searchKey=JSON.stringify([key,query]);
 const result=search?.key===searchKey?search.value:null;
 const candidates=result?.rows.filter(row=>row.kind==='one_off')??[];
 const chosen=candidates.find(row=>row.id===selected);
 const already=(row:SavedTaskRow)=>links.some(link=>link.taskId===row.task_id||link.occurrenceId===row.id);
 const visibleKey=(row:SavedTaskRow)=>JSON.stringify([row.title.trim().toLowerCase(),row.day,row.status,row.clock,row.archived]);
 const ambiguous=(row:SavedTaskRow)=>focused&&candidates.filter(c=>visibleKey(c)===visibleKey(row)).length>1;
 const eligible=candidates.slice(0,limit).flatMap((row,index)=>!already(row)&&!ambiguous(row)?[index]:[]);
 const selectedIndex=candidates.findIndex(row=>row.id===selected),focusIndex=eligible.includes(selectedIndex)?selectedIndex:eligible[0];
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const activate=(event:KeyEvent,index:number)=>{
  if(blocked||!eligible.includes(index)||!('key'in event)||typeof event.key!=='string')return;
  const at=eligible.indexOf(index),n=eligible.length,k=event.key;
  const next=k==='ArrowDown'||k==='ArrowRight'?eligible[(at+1)%n]:k==='ArrowUp'||k==='ArrowLeft'?eligible[(at+n-1)%n]:k==='Home'?eligible[0]:k==='End'?eligible[n-1]:['Enter',' ','Spacebar'].includes(k)?index:undefined;
  if(next===undefined)return;event.preventDefault();event.stopPropagation();setSelected(candidates[next].id);
  if(next!==index&&Platform.OS==='web'&&typeof document!=='undefined')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="project-agenda-option-'+next+'"]')?.focus());
 };
 const runSearch=async()=>{
  if(!query||blocked||!scopeCurrent(key)||locked.current)return;
  Keyboard.dismiss();command.current?.abort();const controller=new AbortController();command.current=controller;
  locked.current=true;setBusy(true);setSearch(null);setSelected(null);setLimit(6);setError('');setNotice('');
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
   const value=await searchProjectAgendaTasks(scope,query,()=>scopeCurrent(key)&&command.current===controller,controller.signal);
   if(scopeCurrent(key)&&command.current===controller&&!controller.signal.aborted)setSearch({key:searchKey,value});
  }catch{if(alive.current&&command.current===controller)setError('Could not verify the saved tasks. Check your connection or calendar and try again.');}
  finally{clearTimeout(timer);locked.current=false;if(alive.current)setBusy(false);}
 };
 useEffect(()=>{
  if(!focused||searchStarted.current||!ready||blocked||!query||!scopeCurrent(key))return;
  searchStarted.current=true;void runSearch();
 },[focused,ready,blocked,key,query?.title,query?.start,query?.end]);
 const reviewChosen=()=>{
  if(!chosen||already(chosen)||ambiguous(chosen)||!scopeCurrent(key)||card.completed||links.length>=MAX_PROJECT_TASK_LINKS)return;
  const link=projectTaskLinkFromRow(chosen,scope.owner);if(link){Keyboard.dismiss();setError('');setReview({action:'add',original:card,link,candidate:chosen,key});}
 };
 const confirm=async()=>{
  if(!review||blocked||locked.current||!scopeCurrent(review.key))return;
  const captured=review,controller=new AbortController();command.current?.abort();command.current=controller;
  const current=()=>scopeCurrent(captured.key)&&command.current===controller&&!controller.signal.aborted;
  const timer=setTimeout(()=>controller.abort(),8000);
  locked.current=true;setBusy(true);setError('');setNotice('');
  try{
   if(captured.action==='add'){
    const reads=await readProjectAgendaLinks(scope,[captured.link],current,controller.signal);
    if(!captured.candidate||!reads[0]||!projectTaskCandidateStillMatches(captured.candidate,reads[0],scope.owner)){
     if(alive.current)setError('That task changed since you selected it. Return to search and choose its current entry. Nothing was linked.');
     return;
    }
   }
   if(!current())return;
   const saved=await onChange(captured,current);
   if(!alive.current)return;
   if(saved.ok){clearReview();setNotice(captured.action==='add'?'Agenda task linked on this device.':'Reference removed. The Agenda task is unchanged.');setRefresh(n=>n+1);}
   else setError(saved.error??'Could not confirm the saved card. Reload it before retrying.');
  }catch{if(alive.current)setError('Could not verify or save this link. Nothing is assumed to be complete.');}
  finally{clearTimeout(timer);locked.current=false;if(alive.current)setBusy(false);}
 };
 const openRecord=async(row:ProjectTaskRead)=>{
  if(!onOpenRecord||!row.current||blocked||locked.current||!scopeCurrent(key)||!currentRows?.includes(row))return;
  const origin=key;
  locked.current=true;setBusy(true);setError('');setNotice('');
  try{
   const ok=await onOpenRecord(row,()=>scopeCurrent(origin)&&locked.current);
   if(!ok&&scopeCurrent(origin)){setSnapshot(null);setReadFailed(true);setError('That saved record or card changed. Refresh the linked status before opening it again.');}
  }catch{if(scopeCurrent(origin)){setSnapshot(null);setReadFailed(true);setError('Could not verify the exact record. Refresh linked task status and try again.');}}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 const renderSaved=(link:ProjectTaskLink)=>{
  const item=currentRows?.find(row=>row.link.occurrenceId===link.occurrenceId),current=item?.current;
  const same=current&&item?(currentRows??[]).filter(row=>row.current?.title===current.title&&row.current?.day===current.day):[];
  const ordinal=same.length>1&&item?same.findIndex(row=>row.link.occurrenceId===link.occurrenceId)+1:0;

  const tone=current?.status==='done'?semantic.done:current?.status==='pending'?semantic.plan:semantic.muted;
  return <View key={link.occurrenceId} style={[s.saved,{backgroundColor:tone.surface,borderColor:tone.border,borderLeftColor:tone.ink}]}>
   <Text style={[s.savedTitle,{color:tone.ink}]}>{current?.title??link.titleAtLink}</Text>
   <Text style={[s.copy,{color:tone.ink}]}>{current?formatProjectDate(current.day)+' · '+statusLabel(current.status)+(current.archived?' · Archived':''):currentRows?'Exact task no longer returned · status unknown':readFailed||!ready?'Could not verify status':'Checking saved status…'}</Text>
   {current&&(current.title!==link.titleAtLink||current.day!==link.dayAtLink)&&<Text style={[s.small,{color:tone.ink}]}>Originally linked: {link.titleAtLink} · {formatProjectDate(link.dayAtLink)}</Text>}
   {!!ordinal&&<Text style={[s.small,{color:tone.ink}]}>Linked entry {ordinal} of {same.length}</Text>}
   {!!onOpenRecord&&item&&current&&button('Open Agenda record: '+current.title+' · '+formatProjectDate(current.day)+(ordinal?' · entry '+ordinal:''),()=>void openRecord(item),true,!ready,'Open Agenda record')}
   {button('Remove Agenda link: '+link.titleAtLink+' · '+formatProjectDate(link.dayAtLink),()=>{setError('');setNotice('');setReview({action:'remove',original:card,link,key});},false,!ready,'Remove link')}
  </View>;
 };
 return <View style={[s.root,focused&&s.focusedRoot]} testID="project-agenda-links">
  {!focused&&<View style={s.header}><View style={s.headerCopy}><Text accessibilityRole="header" style={s.heading}>Related Agenda tasks</Text><Text style={s.small}>{links.length?links.length+' linked · private on this device':'Connect actual tasks to this card'}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel={open?'Hide related Agenda tasks':'Open related Agenda tasks'} accessibilityState={{expanded:open,disabled:blocked||finding||!!review}} disabled={blocked||finding||!!review} onPress={()=>{setOpen(v=>!v);setError('');setNotice('');setVisibleLinks(6);}} style={s.secondary}><Text style={s.buttonText}>{open?'Hide':'Open'}</Text></Pressable>
  </View>}
  {open&&<View style={s.body}>
   <Text style={s.small}>{focused?'Select an existing one-off. Linking it does not finish the task or card.':'Follow real one-off tasks. Status is checked when opened or refreshed. A checkmark here doesn’t finish the project or exam.'}</Text>
   {!!error&&<Text style={s.error} accessibilityRole="alert">{error}</Text>}
   {!!notice&&<Text style={s.notice} accessibilityLiveRegion="polite">{notice}</Text>}
   {review?<View style={[s.paper,focused&&s.flatPaper]} testID="project-agenda-link-review">
    <Text accessibilityRole="header" style={s.title}>{review.action==='add'?'Review Agenda link':'Remove Agenda link?'}</Text>
    <Text style={s.savedTitle}>{review.link.titleAtLink}</Text>
    <Text style={s.copy}>{formatProjectDate(review.link.dayAtLink)}{review.candidate?' · '+statusLabel(review.candidate.status):''}</Text>
    <Text style={s.small}>{review.action==='add'?'Only this exact task and occurrence are referenced. No task, progress, reminders or Coins change.':'Remove only the reference. Keep the Agenda task and its saved status.'}</Text>
    {review.key!==key&&<Text style={s.error} accessibilityRole="alert">The card or calendar changed. Discard this review and reopen the current card.</Text>}
    {button(review.action==='add'?'Confirm Agenda link':'Confirm remove Agenda link',()=>void confirm(),true,review.key!==key||!ready)}
    {button('Cancel link review',()=>{setError('');setReview(null);if(review.action==='remove')clearReview();})}
   </View>:finding?<View style={[s.paper,focused&&s.flatPaper]} testID="project-agenda-link-search">
    <Text accessibilityRole="header" style={s.title}>Find a saved task</Text>
    <Text style={s.small}>Exact one-off name. Add a date to distinguish repeated names. Searches the last 30 days and next 365 days.</Text>
    <Text style={s.label}>Task name</Text><TextInput accessibilityLabel="Agenda task name" value={name} editable={!blocked&&!focused} maxLength={120} onChangeText={v=>{setName(v);setSearch(null);setSelected(null);setError('');}} style={s.input} placeholder="e.g. Prepare unit notes"/>
    <Text style={s.label}>Date (optional)</Text><TextInput accessibilityLabel="Agenda task date" value={day} editable={!blocked&&!(focused&&!!initialSearch?.day)} maxLength={10} onChangeText={v=>{setDay(v);setSearch(null);setSelected(null);setError('');}} style={s.input} placeholder="YYYY-MM-DD" autoCorrect={false} autoCapitalize="none"/>
    {!!day&&!query&&<Text style={s.small}>Use an exact date within the search range.</Text>}
    {button(busy?'Checking saved tasks…':'Search saved Agenda',()=>void runSearch(),true,!query||!ready)}
    {result?.outcome==='too_many'?<Text style={s.copy}>Too many matching entries. Enter the exact date to narrow the search.</Text>:result&&<>
     <Text style={s.copy}>{candidates.length?candidates.length+' matching one-off '+(candidates.length===1?'task':'tasks'):'No matching one-off tasks. Routines are not linked here.'}</Text>
     <View accessibilityRole="radiogroup" accessibilityLabel="Choose a saved one-off task" style={s.options}>{candidates.slice(0,limit).map((row,i)=>{const unavailable=already(row)||ambiguous(row)||blocked;return <Pressable key={row.id} testID={'project-agenda-option-'+i} accessibilityRole="radio" aria-checked={selected===row.id} accessibilityState={{checked:selected===row.id,disabled:unavailable}} accessibilityLabel={'Choose '+row.title+' · '+formatProjectDate(row.day)+' · '+statusLabel(row.status)+' · entry '+(i+1)} {...(Platform.OS==='web'?{tabIndex:focusIndex===i?0:-1,onKeyDown:(event:KeyEvent)=>activate(event,i)}:{})} disabled={unavailable} onPress={()=>setSelected(row.id)} style={[s.option,selected===row.id&&s.optionSelected,(already(row)||ambiguous(row))&&s.disabled]}>
      <Text style={s.savedTitle}>{selected===row.id?'✓ ':''}{row.title}</Text><Text style={s.copy}>{formatProjectDate(row.day)} · {statusLabel(row.status)}{row.clock?' · '+row.clock:''}{row.archived?' · Archived':''} · Entry {i+1}</Text>{already(row)&&<Text style={s.small}>Already linked</Text>}{ambiguous(row)&&<Text style={s.small}>Identical visible matches. Review the exact task in Agenda.</Text>}
     </Pressable>;})}</View>
     {candidates.length>limit&&button('Show more matching tasks',()=>setLimit(v=>v+6))}
     {button('Review selected task',reviewChosen,true,!chosen||already(chosen)||ambiguous(chosen)||!ready)}
    </>}
    {button(focused?'Cancel link search':'Cancel task search',focused&&onClose?onClose:clearReview)}
   </View>:<>
    {!!links.length&&<>{button('Refresh linked task status',()=>setRefresh(n=>n+1),false,!ready)}
    {readFailed&&<Text style={s.error}>Current status could not be checked. Saved references are preserved.</Text>}
    {links.slice(0,visibleLinks).map(renderSaved)}
    {links.length>visibleLinks&&button('Show more related tasks',()=>setVisibleLinks(n=>n+6))}</>}
    {!links.length&&<Text style={s.copy}>No linked Agenda tasks yet.</Text>}
    {!card.completed&&button('Find an Agenda task',()=>{setFinding(true);setError('');setNotice('');},true,!ready||links.length>=MAX_PROJECT_TASK_LINKS)}
    {links.length>=MAX_PROJECT_TASK_LINKS&&<Text style={s.small}>Up to 12 references per card. Remove one to add another.</Text>}
   </>}
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 root:{padding:10,gap:8,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border,borderRadius:10},
 focusedRoot:{backgroundColor:blue.paper,borderColor:blue.paperBorder},flatPaper:{padding:0,borderWidth:0,backgroundColor:'transparent'},options:{gap:7},
 header:{flexDirection:'row',gap:8,alignItems:'center'},headerCopy:{flex:1,minWidth:0,gap:3},heading:{fontSize:16,fontWeight:'800',lineHeight:21,color:semantic.care.ink},body:{gap:8},
 title:{fontSize:17,lineHeight:22,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},small:{fontSize:12,lineHeight:18,color:semantic.care.ink},label:{fontSize:12,color:blue.ink,fontWeight:'800'},
 paper:{padding:10,gap:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:blue.paper},
 saved:{padding:9,gap:6,borderWidth:1,borderLeftWidth:4,borderRadius:8},savedTitle:{fontSize:15,lineHeight:20,fontWeight:'800',color:blue.ink},
 option:{padding:10,minHeight:54,gap:4,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,borderRadius:8},optionSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderWidth:2},
 input:{backgroundColor:'#fffaf0',color:blue.ink,minHeight:44,padding:9,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6},
 primary:{...buttonArt.primary,minHeight:44,paddingHorizontal:9,paddingVertical:7,alignItems:'center',justifyContent:'center'},
 secondary:{...buttonArt.tile,minHeight:44,minWidth:44,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,padding:7,justifyContent:'center',alignItems:'center'},
 buttonText:{color:blue.ink,fontWeight:'800',fontSize:13,textAlign:'center'},disabled:{opacity:.52},error:{fontSize:13,lineHeight:19,fontWeight:'700',color:blue.ember},notice:{fontSize:13,lineHeight:19,fontWeight:'700',color:semantic.done.ink},
});
