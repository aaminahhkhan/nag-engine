import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,makeRecallWorksheet,MAX_WORKSHEET_QUESTIONS,recallWorksheetCandidates,type RecallWorksheetSelection} from '@foundation/core';
import {canSaveArchive,saveReviewedLocalFile} from '../lib/archiveFile';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';

const QUESTION_PAGE=8,TEXT_PAGE=19;
export default function RecallWorksheetScreen({seed,verify,onBack}:{seed:RecallWorksheetSelection;verify:()=>Promise<boolean>;onBack:()=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const candidates=recallWorksheetCandidates(seed.original,seed.view,seed.day)??[];
 const [ids,setIds]=useState<string[]>(()=>candidates.length<=MAX_WORKSHEET_QUESTIONS?candidates.map(q=>q.id):[]);
 const [key,setKey]=useState(false),[stage,setStage]=useState<'selection'|'review'>('selection'),[page,setPage]=useState(0),[textPage,setTextPage]=useState(0);
 const [confirmed,setConfirmed]=useState(false),[stale,setStale]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const mounted=useRef(true),lock=useRef(false),closed=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null),live=useRef({verify,onBack});live.current={verify,onBack};
 const current=()=>mounted.current&&!closed.current;
 const close=()=>{if(lock.current||closed.current)return;closed.current=true;live.current.onBack();};
 useEffect(()=>{
  mounted.current=true;closed.current=false;let active=true;
  void live.current.verify().then(ok=>{if(active&&current()){setConfirmed(ok);if(!ok)setStale(true);}}).catch(()=>{if(active&&current())setStale(true);});
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const keyDown=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close();}};
  if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('keydown',keyDown,true);
  return()=>{active=false;mounted.current=false;back?.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('keydown',keyDown,true);};
 },[seed]);
 const set=new Set(ids),copy=makeRecallWorksheet(seed,ids,key),lines=copy?.text.split('\n')??[],pages=Math.max(1,Math.ceil(candidates.length/QUESTION_PAGE)),textPages=Math.max(1,Math.ceil(lines.length/TEXT_PAGE));
 const move=(next:number,text=false)=>{if(text)setTextPage(next);else setPage(next);scroll.current?.scrollTo({y:0,animated:false});};
 const toggle=(id:string)=>{if(busy||stale)return;setNotice('');setIds(previous=>previous.includes(id)?previous.filter(x=>x!==id):previous.length<MAX_WORKSHEET_QUESTIONS?[...previous,id]:previous);};
 const action=(label:string,run:()=>void,disabled=false,primary=false,display=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[primary?s.primary:s.button,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={primary?buttons.label:s.label}>{display}</Text></Pressable>;
 const review=async()=>{
  if(!copy||lock.current||stale)return;lock.current=true;setBusy(true);setNotice('');
  try{if(!await live.current.verify()||!current()){if(current())setStale(true);return;}setStage('review');setTextPage(0);scroll.current?.scrollTo({y:0,animated:false});}
  catch{if(current())setStale(true);}finally{lock.current=false;if(current())setBusy(false);}
 };
 const save=async()=>{
  if(!copy||!canSaveArchive||lock.current||stale||stage!=='review')return;
  lock.current=true;setBusy(true);setNotice('');
  const guard=async()=>{if(!current()||!await live.current.verify()||!current()){if(current())setStale(true);throw Error('Saved recall cards or profile calendar changed. Close and reopen the practice sheet.');}};
  try{const result=await saveReviewedLocalFile(copy.text,copy.filename,'text/plain',guard);if(current())setNotice(result==='cancelled'?'No file saved.':result==='saved'?'Practice sheet saved in the chosen folder.':'Practice sheet download started.');}
  catch(e){if(current())setNotice(e instanceof Error?e.message:'Could not save the practice sheet.');}
  finally{lock.current=false;if(current())setBusy(false);}
 };
 return <View style={s.root} testID="recall-worksheet">
  <BlueHourHeader title="Practice sheet" back={{label:'Back to recall cards',visibleLabel:'← Cards',onPress:close,disabled:busy}}/>
  <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
   <View style={s.hero}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={s.grow}><Text style={s.kicker}>PRIVATE STUDY COPY</Text><Text accessibilityRole="header" style={s.title}>{confirmed&&!stale?seed.original.title:'Saved recall cards'}</Text><Text style={s.copy}>Use your own questions away from the app. Nothing is uploaded or graded here.</Text></View></View>
   {!confirmed&&!stale&&<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Checking your exact saved questions…</Text></View>}
   {stale&&<View style={s.warning}><Text accessibilityRole="alert" style={s.warningTitle}>Saved recall cards changed</Text><Text style={s.copy}>Close this sheet and reopen the current card. No file or review result was changed.</Text></View>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={stale?s.warning:s.notice}>{notice}</Text>}
   {confirmed&&!stale&&stage==='selection'&&<>
    <View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Choose your questions</Text><Text style={s.copy}>From the saved library view you opened: {candidates.length} matching {candidates.length===1?'question':'questions'}.</Text>
    <View style={s.line}><Text accessibilityLiveRegion="polite" style={s.selectedCount}>{ids.length} of {candidates.length} selected</Text></View>
    <View style={s.buttons}>{action(candidates.length>MAX_WORKSHEET_QUESTIONS?'Select first '+MAX_WORKSHEET_QUESTIONS+' matching questions':'Select all matching questions',()=>{setIds(candidates.slice(0,MAX_WORKSHEET_QUESTIONS).map(q=>q.id));setNotice('');},busy,false,candidates.length>MAX_WORKSHEET_QUESTIONS?'Select first '+MAX_WORKSHEET_QUESTIONS:'Select all')}{action('Clear question selection',()=>setIds([]),busy||!ids.length,false,'Clear selection')}</View>
    {candidates.length>MAX_WORKSHEET_QUESTIONS&&<Text style={s.meta}>A sheet can contain up to {MAX_WORKSHEET_QUESTIONS} questions. You choose which ones.</Text>}
    {candidates.slice(page*QUESTION_PAGE,(page+1)*QUESTION_PAGE).map((q,i)=>{const index=page*QUESTION_PAGE+i,selected=set.has(q.id),disabled=busy||!selected&&ids.length>=MAX_WORKSHEET_QUESTIONS;return <Pressable key={q.id} accessibilityRole="checkbox" accessibilityLabel={'Select worksheet question '+(index+1)+': '+q.prompt} accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled} onPress={()=>toggle(q.id)} style={[s.choice,selected&&s.chosen,disabled&&s.disabled]}><Text style={s.check}>{selected?'✓':'□'}</Text><View style={s.grow}><Text style={s.question}>{q.prompt}</Text><Text style={s.meta}>{q.choices?'Multiple choice':'Written recall'}{q.chapterId?' · '+(seed.original.chapters?.find(c=>c.id===q.chapterId)?.title??'Saved chapter'):''}</Text></View></Pressable>;})}
    {pages>1&&<View style={s.buttons}>{action('Previous worksheet questions',()=>move(page-1),busy||page===0,false,'‹ Previous')}<Text style={s.meta}>{page+1} / {pages}</Text>{action('Next worksheet questions',()=>move(page+1),busy||page+1>=pages,false,'Next ›')}</View>}
    </View>
    <Pressable accessibilityRole="checkbox" accessibilityLabel="Include answer key" aria-checked={key} accessibilityState={{checked:key,disabled:busy}} disabled={busy} onPress={()=>{setKey(v=>!v);setNotice('');}} style={[s.choice,key&&s.chosen]}><Text style={s.check}>{key?'✓':'□'}</Text><View style={s.grow}><Text style={s.heading}>Include answer key</Text><Text style={s.copy}>Off by default. When selected, your original answers and authored explanations appear after all questions.</Text></View></Pressable>
    {ids.length>0&&!copy&&<Text accessibilityRole="alert" style={s.warning}>This selected sheet cannot be safely generated. Choose fewer questions.</Text>}
   </>}
   {confirmed&&!stale&&stage==='review'&&copy&&<View style={s.paper} testID="recall-worksheet-review">
    <Text style={s.kicker}>EXACT TEXT REVIEW · PAGE {textPage+1}/{textPages}</Text>
    <Text accessibilityRole="header" style={s.heading}>{copy.questionCount} selected {copy.questionCount===1?'question':'questions'} · {key?'with answer key':'questions only'}</Text>
    <Text style={s.meta}>{copy.filename} · {formatProjectDate(seed.day)}</Text>
    <View style={s.preview}><Text selectable testID="recall-worksheet-text" style={s.previewText}>{lines.slice(textPage*TEXT_PAGE,(textPage+1)*TEXT_PAGE).join('\n')}</Text></View>
    {textPages>1&&<View style={s.buttons}>{action('Previous sheet page',()=>move(textPage-1,true),busy||textPage===0,false,'‹ Previous')}<Text style={s.meta}>{textPage+1} / {textPages}</Text>{action('Next sheet page',()=>move(textPage+1,true),busy||textPage+1>=textPages,false,'Next ›')}</View>}
    {action('Change worksheet selection',()=>{setStage('selection');setNotice('');scroll.current?.scrollTo({y:0,animated:false});},busy)}
   </View>}
   <Text style={s.caption}>The selected card title, question text, and linked topic labels are included. No private progress notes, grades, history, reminders, account IDs or rewards. Review before sharing a copy yourself.</Text>
  </ScrollView>
  {confirmed&&!stale&&<View style={s.dock}>{stage==='selection'?action('Review practice sheet',()=>void review(),busy||!copy,true):action(busy?'Saving practice sheet…':'Save private text file',()=>void save(),busy||!copy||!canSaveArchive,true)}<Text style={s.dockNote}>{stage==='review'&&!canSaveArchive?'File saving is available on Android and web.':'Saved questions and practice results stay unchanged.'}</Text></View>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:17},hero:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9,padding:10},grow:{flex:1,minWidth:0,gap:4},kicker:{color:semantic.plan.ink,fontSize:10,fontWeight:'800',letterSpacing:.6},title:{color:semantic.plan.ink,fontSize:20,lineHeight:25,fontWeight:'800'},
 paper:{padding:10,gap:8,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:9},heading:{color:blue.ink,fontSize:16,lineHeight:21,fontWeight:'800'},copy:{color:blue.ink,fontSize:13,lineHeight:19},meta:{color:blue.secondary,fontSize:12,lineHeight:18},line:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},selectedCount:{color:semantic.care.ink,fontWeight:'800',fontSize:16},
 choice:{flexDirection:'row',gap:8,alignItems:'center',minHeight:52,padding:10,borderRadius:8,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1},chosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},check:{fontSize:22,fontWeight:'800',color:semantic.care.ink},question:{color:blue.ink,fontSize:14,fontWeight:'800',lineHeight:19},
 buttons:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6},button:{...art.tile,minHeight:44,flex:1,paddingHorizontal:5,paddingVertical:5,alignItems:'center',justifyContent:'center'},label:{...art.label,fontSize:12,lineHeight:16,textAlign:'center'},primary:{...art.primary,minHeight:46,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.5},
 warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8,padding:10,color:semantic.pending.ink,fontSize:13,lineHeight:18},warningTitle:{color:semantic.pending.ink,fontSize:17,fontWeight:'800'},notice:{backgroundColor:semantic.done.surface,color:semantic.done.ink,borderColor:semantic.done.border,borderWidth:1,padding:9,borderRadius:8,fontSize:13},
 preview:{borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#fffaf3',borderRadius:6,padding:9},previewText:{fontSize:13,lineHeight:19,color:blue.ink,fontFamily:Platform.OS==='web'?'monospace':undefined},caption:{fontSize:12,lineHeight:18,color:blue.cream},dock:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderTopWidth:1,padding:10,gap:4},dockNote:{fontSize:12,lineHeight:17,textAlign:'center',color:blue.secondary}
});
