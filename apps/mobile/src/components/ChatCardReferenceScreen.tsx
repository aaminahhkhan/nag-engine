import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,MAX_PROJECT_REFERENCES,type CardReferenceIntent,type CardReferenceCaptureReview,type ProjectReference,type ProjectCard} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import ProjectReferenceLinks from './ProjectReferenceLinks';

const PAGE=5;
type Request=Exclude<CardReferenceIntent,{kind:'clarify'}>;
const kindLabel=(card:ProjectCard)=>card.kind==='exam'?'Exam':'Project';
const stateLabel=(card:ProjectCard)=>card.archived?'Archived':card.completed?'Completed':'Active';
const linkCount=(card:ProjectCard)=>{const n=card.references?.length??0;return n+' saved '+(n===1?'link':'links');};

/** The same reference editor and canonical card store as ordinary Records.
 * A read opens only a private list, never an external URL without a tap. */
export default function ChatCardReferenceScreen({owner,day,zone,request,candidates,referenceId,stale,onVerify,onSave,onSaved,onClose}:{
 owner:string;day:string;zone:string;request:Request;candidates:readonly ProjectCard[];referenceId:string;
 stale:boolean;onVerify:()=>Promise<boolean>;
 onSave:(review:CardReferenceCaptureReview,guard:()=>boolean)=>Promise<{ok:boolean;error?:string}>;
 onSaved:()=>void;onClose:()=>void;
}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [selected,setSelected]=useState<string|null>(candidates.length===1?candidates[0].id:null),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState(false),[committing,setCommitting]=useState(false);
 const closed=useRef(false),invalidRef=useRef(false),mounted=useRef(false),lock=useRef(false);
 const live=useRef({stale,onVerify,onSave,onSaved,onClose});live.current={stale,onVerify,onSave,onSaved,onClose};
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const invalidate=()=>{invalidRef.current=true;setInvalid(true);};
 const close=()=>{if(closed.current)return;closed.current=true;live.current.onClose();};
 useEffect(()=>{
  mounted.current=true;closed.current=false;
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hidden=()=>{if(document.visibilityState==='hidden')close();};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();close();}};
  const changed=(event:StorageEvent)=>{if(event.storageArea===window.localStorage&&(event.key===null||event.key==='@lifequest/project-cards/v1/'+owner))invalidate();};
  if(Platform.OS==='web'){document.addEventListener('visibilitychange',hidden);document.addEventListener('keydown',key,true);window.addEventListener('storage',changed);}
  return()=>{mounted.current=false;back?.remove();sub.remove();if(Platform.OS==='web'){document.removeEventListener('visibilitychange',hidden);document.removeEventListener('keydown',key,true);window.removeEventListener('storage',changed);}};
 },[owner]);
 const guard=()=>mounted.current&&!closed.current&&!invalidRef.current&&!live.current.stale;
 async function verify(){
  if(!guard())return false;
  const ok=await live.current.onVerify().catch(()=>false);
  if(!guard())return false;
  if(!ok){invalidate();return false;}
  return true;
 }
 async function change(run:()=>void){
  if(lock.current||!guard())return;
  lock.current=true;setBusy(true);
  try{if(await verify()){run();scroll.current?.scrollTo({y:0,animated:false});}}
  finally{lock.current=false;if(mounted.current&&!closed.current)setBusy(false);}
 }
 const card=candidates.find(c=>c.id===selected);
 const capture=request.kind==='capture';
 const initial:ProjectReference|undefined=capture?{id:referenceId,label:request.label,url:request.url}:undefined;
 const scope=card?JSON.stringify([owner,day,zone,card.id,card.references??[]]):'';
 const full=!!card&&(card.references?.length??0)>=MAX_PROJECT_REFERENCES;
 const action=(label:string,run:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[primary?s.primary:s.secondary,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={primary?buttons.label:s.secondaryText}>{label}</Text></Pressable>;
 const done=()=>{if(!mounted.current||closed.current)return;closed.current=true;live.current.onSaved();};
 return <View style={s.root} testID="chat-card-reference-screen">
  <BlueHourHeader title={capture?'Save reference':'Reference links'} focusBack back={{label:'Close reference review',visibleLabel:'← Chat',onPress:close}}/>
  <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {(stale&&!committing)||invalid?<View style={s.paper}><Text accessibilityRole="alert" style={s.heading}>Saved references changed</Text><Text style={s.copy}>Close this review and reload Cards. Nothing was overwritten.</Text></View>:<>
    <View style={s.hero}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={s.grow}><Text style={s.kicker}>{capture?'X · SAVE TO ONE CARD':'X · PRIVATE SAVED LINKS'}</Text><Text accessibilityRole="header" style={s.title}>{card?.title??request.title}</Text>
     {card&&<><Text style={s.meta}>{kindLabel(card)} · {stateLabel(card)} · {card.dueDate?formatProjectDate(card.dueDate):'No deadline'}</Text><Text style={s.meta}>{linkCount(card)} · private on this device</Text></>}</View></View>
    {!candidates.length?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>{capture?'No editable card matches':'No matching saved card'}</Text><Text style={s.copy}>Check its exact name in Cards.{capture?' Archived cards cannot receive new references.':''} I haven’t chosen another card.</Text></View>:
    !card?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Which saved card?</Text><Text style={s.copy}>Choose one exact card. Their links stay separate.</Text>
      {candidates.slice(page*PAGE,(page+1)*PAGE).map((c,i)=><Pressable key={c.id} accessibilityRole="button" accessibilityLabel={'Choose reference card '+(page*PAGE+i+1)} disabled={busy} onPress={()=>void change(()=>setSelected(c.id))} style={({pressed})=>[s.choice,pressed&&buttons.pressed]}><View style={s.grow}><Text style={s.heading}>{c.title}</Text><Text style={s.copy}>{kindLabel(c)} · {stateLabel(c)} · {c.dueDate?formatProjectDate(c.dueDate):'No deadline'}</Text><Text style={s.copy}>{linkCount(c)}</Text></View><Text style={s.arrow}>›</Text></Pressable>)}
      {candidates.length>PAGE&&<View style={s.row}>{action('Previous cards',()=>void change(()=>setPage(p=>p-1)),busy||page===0)}<Text style={s.copy}>{page+1} / {Math.ceil(candidates.length/PAGE)}</Text>{action('Next cards',()=>void change(()=>setPage(p=>p+1)),busy||page+1>=Math.ceil(candidates.length/PAGE))}</View>}
     </View>:<>
      {capture&&full?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Reference list is full</Text><Text style={s.copy}>This card already has {MAX_PROJECT_REFERENCES} saved links. Remove one in its ordinary Records before adding another.</Text></View>:
      <ProjectReferenceLinks key={card.id} saved={card.references} scope={scope} disabled={busy} initialCapture={initial} readOnly={!capture} onCaptureCancel={close} verifyExternal={verify}
       onChange={async(next,prior,reviewScope)=>{
        if(!capture||!guard()||reviewScope!==scope||JSON.stringify(prior)!==JSON.stringify(card.references??[])||next.length!==prior.length+1||JSON.stringify(next.slice(0,-1))!==JSON.stringify(prior)||next[next.length-1].id!==referenceId)return false;
        if(!await verify())return false;
        setCommitting(true);
        try{
          const result=await live.current.onSave({owner,day,zone,original:card,reference:next[next.length-1]},guard);
          if(result.ok){done();return true;}
          return false;
        }finally{if(mounted.current&&!closed.current)setCommitting(false);}
       }}/>}
      {candidates.length>1&&action(capture?'Choose another card (discard draft)':'Choose a different card',()=>void change(()=>setSelected(null)),busy||committing)}
     </>}
    <Text style={s.footer}>Included only in your device-plan export. Links are never opened automatically, sent to AI or treated as completed work.</Text>
   </>}
  </ScrollView>
  <View style={s.dock}><Pressable accessibilityRole="button" accessibilityLabel="Back to Chat" onPress={close} style={({pressed})=>[capture?s.back:s.primary,pressed&&buttons.pressed]}><Text style={buttons.label}>Back to Chat</Text></Pressable></View>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1},content:{padding:12,gap:10,paddingBottom:18},
 hero:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:10,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 grow:{flex:1,minWidth:0,gap:4},kicker:{color:semantic.plan.ink,fontSize:10,fontWeight:'800',letterSpacing:.8},title:{color:semantic.plan.ink,fontSize:20,lineHeight:25,fontWeight:'800'},meta:{color:semantic.plan.ink,fontSize:12,lineHeight:17},
 paper:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:12,gap:9},heading:{fontSize:16,lineHeight:21,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},
 choice:{minHeight:60,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:9,gap:6,flexDirection:'row',alignItems:'center',backgroundColor:semantic.muted.surface},arrow:{fontSize:24,color:semantic.plan.ink,fontWeight:'800'},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},footer:{fontSize:12,lineHeight:18,color:blue.cream},
 dock:{padding:10,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},back:{...art.tile,minHeight:48,paddingHorizontal:8,alignItems:'center',justifyContent:'center'},primary:{...art.primary,minHeight:48,paddingHorizontal:8,alignItems:'center',justifyContent:'center'},secondary:{...art.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,paddingHorizontal:8,justifyContent:'center'},secondaryText:{color:blue.ink,fontSize:12,fontWeight:'800',textAlign:'center'},disabled:{opacity:.5}
});
