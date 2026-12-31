import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {makeProjectAchievementLink,projectAchievementStillMatches,formatProjectDate,MAX_PROJECT_ACHIEVEMENT_LINKS,type AchievementProofCard,type ProjectAchievementLink,type ProjectCard} from '@foundation/core';
import type {ExactAccountSource} from '@foundation/core/src/planner/accountLocalStorage';
import {useAchievementProof} from '../lib/useAchievementProof';
import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type AchievementLinkReview={owner:string;day:string;zone:string;original:ProjectCard;link:ProjectAchievementLink;action:'add'|'remove'};
type Props={owner:string;day:string;zone:string;original:ProjectCard;disabled:boolean;onChange:(review:AchievementLinkReview,source?:ExactAccountSource,sourceCurrent?:()=>boolean)=>Promise<{ok:boolean;error?:string}>;verifyCard:()=>Promise<boolean>};
const hash=(card:AchievementProofCard)=>Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,JSON.stringify(card));
const empty:ProjectAchievementLink[]=[];
const pageSize=5;

export default function ProjectAchievementEvidence(props:Props&{open:boolean;onOpenChange:(value:boolean)=>void}){
 const s=usePaletteStyles(layout),art=usePaletteStyles(buttons);
 const {open,onOpenChange}=props;
 return <View style={open?s.focusedPanel:s.panel} testID="project-achievement-evidence">
  <View style={s.top}><View style={s.grow}><Text accessibilityRole="header" style={s.heading}>Achievement evidence</Text><Text style={s.copy}>{(props.original.achievementLinks??empty).length} linked · private device memories</Text></View>
   {!open&&<Pressable accessibilityRole="button" accessibilityLabel="Open achievement evidence" disabled={props.disabled} style={[s.action,props.disabled&&s.disabled]} onPress={()=>onOpenChange(true)}><Text style={art.label}>Open</Text></Pressable>}
  </View>
  {open&&<EvidenceBody {...props} onClose={()=>onOpenChange(false)}/>}
 </View>;
}
function EvidenceBody(props:Props&{onClose:()=>void}){
 const {owner,day,zone,original,disabled,onChange,onClose,verifyCard}=props,archive=useAchievementProof(owner);
 const s=usePaletteStyles(layout),art=usePaletteStyles(buttons);
 const [mode,setMode]=useState<'list'|'choose'>('list'),[search,setSearch]=useState(''),[page,setPage]=useState(0);
 const [review,setReview]=useState<{request:AchievementLinkReview;memory?:AchievementProofCard}|null>(null),[view,setView]=useState<{link:ProjectAchievementLink;memory:AchievementProofCard}|null>(null);
 const [photoReady,setPhotoReady]=useState(false),[reviewBlocked,setReviewBlocked]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const lock=useRef(false),live=useRef(true),currentProps=useRef({owner,day,zone,original});currentProps.current={owner,day,zone,original};
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const saved=original.achievementLinks??empty;
 const sameScope=(r:AchievementLinkReview)=>live.current&&currentProps.current.owner===r.owner&&currentProps.current.day===r.day&&currentProps.current.zone===r.zone;
 const stale=!!review&&(!sameScope(review.request)||JSON.stringify(currentProps.current.original)!==JSON.stringify(review.request.original));
 useProjectDraftGuard(!!review||busy);
 const blocked=disabled||busy||archive.busy;
 const candidates=useMemo(()=>archive.cards.filter(c=>!saved.some(link=>link.memoryId===c.id)&&c.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id)),[archive.cards,saved,search]);
 const b=(label:string,fn:()=>void,primary=false,off=false,display=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:blocked||off}} disabled={blocked||off} onPress={fn} style={({pressed})=>[primary?s.primary:s.action,(blocked||off)&&s.disabled,pressed&&art.pressed]}><Text style={[art.label,s.buttonText]}>{display}</Text></Pressable>;
 const clear=()=>{setError('');setNotice('');setReview(null);setView(null);setPhotoReady(false);setReviewBlocked(false);};
 const newReview=(link:ProjectAchievementLink,action:'add'|'remove'):AchievementLinkReview=>({owner,day,zone,original,link,action});
 const start=()=>{if(lock.current||blocked)return false;lock.current=true;setBusy(true);setError('');setNotice('');Keyboard.dismiss();return true;};
 const finish=()=>{lock.current=false;if(live.current)setBusy(false);};
 async function choose(memory:AchievementProofCard){
  if(!start())return;
  const expected={owner,day,zone,original};
  try{
   const result=await archive.transferCurrent(memory,async(active,verify)=>{const digest=await hash(memory);if(!active()||!await verify())return null;return makeProjectAchievementLink(memory,owner,day,digest);});
   if(!live.current||currentProps.current.owner!==expected.owner||currentProps.current.day!==expected.day||currentProps.current.zone!==expected.zone)return;
   if(!result.ok||!result.value||JSON.stringify(currentProps.current.original)!==JSON.stringify(expected.original)||!await verifyCard()){if(live.current)setError('The saved memory or card changed. Reload and choose it again.');return;}
   if(!live.current)return;
   setPhotoReady(false);setReviewBlocked(false);setReview({request:{...expected,link:result.value,action:'add'},memory});
  }catch{if(live.current)setError('Could not open the exact saved memory. Try again.');}
  finally{finish();}
 }
 async function openLinked(link:ProjectAchievementLink){
  if(!start())return;
  try{
   const selected=archive.cards.find(c=>c.id===link.memoryId);
   if(!selected){setError('The original photo memory is not available on this device. The saved reference can be removed.');return;}
   const result=await archive.transferCurrent(selected,async(active,verify)=>{const digest=await hash(selected);return active()&&await verify()&&projectAchievementStillMatches(link,selected,owner,digest)?selected:null;});
   if(!live.current)return;
   if(!result.ok||!result.value||!await verifyCard()){if(live.current)setError('The original photo memory or card changed. No different photo was opened. Reload to check.');return;}
   if(live.current){setView({memory:result.value,link});setPhotoReady(false);}
  }catch{if(live.current)setError('Could not check this exact memory. Try again.');}
  finally{finish();}
 }
 async function confirm(){
  if(!review||stale||reviewBlocked||review.request.action==='add'&&!photoReady||!start())return;
  const captured=review;
  try{
   const result=captured.memory?await archive.transferCurrent(captured.memory,async(active,verify,source)=>{
    const digest=await hash(captured.memory!);
    if(!sameScope(captured.request)||!active()||!await verify()||!projectAchievementStillMatches(captured.request.link,captured.memory!,owner,digest))return {ok:false,error:'The original photo memory changed. Cancel and reload it.'};
    return onChange(captured.request,source,()=>active()&&sameScope(captured.request));
   }):{ok:true as const,value:await onChange(captured.request)};
   if(!live.current)return;
   if(!result.ok||!result.value.ok){if(!result.ok||result.value.error?.includes('changed'))setReviewBlocked(true);setError(result.ok?result.value.error??'Could not save this reviewed reference. Reload before trying again.':'The original photo memory changed or was removed. Cancel and reload; nothing was linked.');return;}
   clear();setMode('list');setSearch('');setPage(0);setNotice(captured.request.action==='add'?'Achievement linked. No task, status, photo or rewards changed.':'Reference removed. Your original memory is unchanged.');
  }catch{if(live.current)setError('Could not save this reviewed reference. Try again.');}
  finally{finish();}
 }
 const photo=(memory:AchievementProofCard)=><View style={s.photoFrame}><Image testID="project-achievement-photo" accessible accessibilityLabel="Reviewed achievement photo" source={{uri:'data:'+memory.photo.mime+';base64,'+memory.photo.base64}} resizeMode="contain" style={s.photo} onLoad={()=>setPhotoReady(true)} onError={()=>{setPhotoReady(false);setError('This photo could not be opened. No new reference will be saved.');}}/><Text style={s.heading}>{memory.title}</Text><Text style={s.copy}>{memory.note}</Text><Text style={s.copy}>Saved memory · {new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric'}).format(new Date(memory.createdAt))}</Text></View>;
 return <View style={s.body}>
  {!!archive.error&&!error&&<Text style={s.warning}>{archive.error}</Text>}
  {!!error&&<Text accessibilityRole="alert" style={s.warning}>{error}{stale?' Reopen this card.':''}</Text>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.success}>{notice}</Text>}
  {review?<View style={s.review} testID="project-achievement-link-review">
   <Text accessibilityRole="header" style={s.title}>{review.request.action==='add'?'Review achievement reference':'Remove achievement reference?'}</Text>
   <Text style={s.heading}>{original.title}</Text>
   {review.memory?photo(review.memory):<Text style={s.copy}>{review.request.link.titleAtLink}</Text>}
   <Text style={s.copy}>{review.memory?'Only a reference and reviewed title are saved on this card. The photo and note stay in My memories. Removing the memory later makes the original unavailable; the reference title stays until removed. The reference is included only if you export device plans. No upload, AI, completion, XP or Coins.':'Remove only this reference from this card. The original memory and its private account copy, if any, stay unchanged.'}</Text>
   {stale&&<Text accessibilityRole="alert" style={s.warning}>The card or calendar changed. Cancel and reopen the current card.</Text>}
   {b(review.memory?'Confirm achievement link':'Confirm unlink achievement',()=>void confirm(),true,stale||reviewBlocked||!!review.memory&&!photoReady)}
   {b('Cancel achievement link review',()=>{clear();setMode(review.memory?'choose':'list');})}
  </View>:view?<View style={s.review} testID="project-achievement-linked-view">
    <Text accessibilityRole="header" style={s.title}>Original linked memory</Text>{photo(view.memory)}
    <Text style={s.copy}>This is the exact memory you linked, not an independent verification of progress.</Text>
    {b('Close linked memory',clear)}
  </View>:<>
   {mode==='list'?<>
    <Text style={s.copy}>Link an achievement you already kept in My memories. A linked photo is shown only when you choose to view it.</Text>
    {!saved.length&&<Text style={s.copy}>No achievement references on this card yet.</Text>}
    {saved.map(link=><View style={s.row} key={link.memoryId} testID="project-achievement-link">
     <Text style={s.heading}>{link.titleAtLink}</Text><Text style={s.copy}>Linked {formatProjectDate(link.linkedOn)}</Text>
     <View style={s.actions}><View style={s.actionCell}>{b('View linked memory: '+link.titleAtLink,()=>void openLinked(link),false,!archive.ready,'View original')}</View>
     <View style={s.actionCell}>{b('Unlink memory: '+link.titleAtLink,()=>{clear();setReview({request:newReview(link,'remove')});},false,false,'Unlink')}</View></View>
    </View>)}
    {b('Choose an achievement memory',()=>{clear();setMode('choose');setSearch('');setPage(0);},true,!archive.ready||saved.length>=MAX_PROJECT_ACHIEVEMENT_LINKS)}
    {saved.length>=MAX_PROJECT_ACHIEVEMENT_LINKS&&<Text style={s.copy}>Twelve references saved. Unlink one to add another.</Text>}
    {b('Reload achievement memories',()=>{clear();void archive.reload();})}{b('Hide achievement evidence',onClose)}
   </>:<>
    <Text accessibilityRole="header" style={s.title}>Choose a saved photo memory</Text>
    <Text style={s.copy}>Only private photo memories from this account on this device. Choose one to open a review.</Text>
    <TextInput accessibilityLabel="Find achievement memories" value={search} onChangeText={value=>{setSearch(value);setPage(0);}} style={s.input} maxLength={80} editable={!blocked} placeholder="Find a title" placeholderTextColor={blue.secondary}/>
    {!candidates.length&&<Text style={s.copy}>{archive.ready?'No matching unlinked photo memories.':'Opening saved memories…'}</Text>}
    {candidates.slice(page*pageSize,(page+1)*pageSize).map(memory=><Pressable accessibilityRole="button" accessibilityLabel={'Review memory for link: '+memory.title} key={memory.id} disabled={blocked} onPress={()=>void choose(memory)} style={[s.row,s.pick]}><View style={s.grow}><Text style={s.heading}>{memory.title}</Text><Text style={s.copy}>{new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric'}).format(new Date(memory.createdAt))}</Text></View><Text style={s.heading}>›</Text></Pressable>)}
    {candidates.length>pageSize&&<View style={s.pager}>{b('Previous achievement memories',()=>setPage(p=>p-1),false,page===0,'Previous')}<Text style={s.copy}>{page*pageSize+1}–{Math.min(candidates.length,(page+1)*pageSize)} of {candidates.length}</Text>{b('Next achievement memories',()=>setPage(p=>p+1),false,(page+1)*pageSize>=candidates.length,'Next')}</View>}
    {b('Back to achievement references',()=>{clear();setMode('list');})}
   </>}
  </>}
 </View>;
}
const layout=StyleSheet.create({
 panel:{gap:8,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,borderRadius:10,padding:10},focusedPanel:{gap:8},top:{flexDirection:'row',gap:8,alignItems:'center'},grow:{flex:1,gap:4},heading:{color:blue.ink,fontSize:14,fontWeight:'800',lineHeight:19},title:{color:blue.ink,fontSize:18,fontWeight:'800',lineHeight:23},copy:{color:blue.secondary,fontSize:13,lineHeight:18},
 body:{gap:8},actions:{flexDirection:'row',gap:6},actionCell:{flex:1,minWidth:0},row:{gap:5,padding:9,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:semantic.plan.surface},pick:{minHeight:44,flexDirection:'row',alignItems:'center'},review:{gap:8,padding:8,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border,borderRadius:8},
 photoFrame:{backgroundColor:blue.paper,borderRadius:8,padding:8,gap:6},photo:{width:'100%',height:150},input:{backgroundColor:blue.paper,color:blue.ink,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,minHeight:44,padding:8},
 action:{...buttons.tile,minHeight:44,paddingHorizontal:9,paddingVertical:7,justifyContent:'center',alignItems:'center'},primary:{...buttons.primary,minHeight:44,paddingHorizontal:9,paddingVertical:7,justifyContent:'center',alignItems:'center'},buttonText:{textAlign:'center'},pager:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:5},disabled:{opacity:.55},warning:{color:semantic.deadline.ink,fontSize:13,lineHeight:19,fontWeight:'700'},success:{color:semantic.care.ink,fontSize:13,lineHeight:19,fontWeight:'700'},
});
