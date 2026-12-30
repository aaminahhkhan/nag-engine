import {useEffect,useRef,useState} from 'react';
import {Linking,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {MAX_PROJECT_REFERENCES,reviewProjectReference,type ProjectReference} from '@foundation/core';
import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
type Draft={input:ProjectReference|null;editingId:string|null;scope:string;prior:ProjectReference[]};
type Review={next:ProjectReference[];draft:Draft};
const noRefs:ProjectReference[]=[];
export default function ProjectReferenceLinks({saved=noRefs,scope,disabled,onChange,initialCapture,readOnly=false,onCaptureCancel,verifyExternal}:{
 saved?:ProjectReference[];scope:string;disabled:boolean;
 onChange:(next:ProjectReference[],prior:ProjectReference[],scope:string)=>Promise<boolean>;
 initialCapture?:ProjectReference;readOnly?:boolean;onCaptureCancel?:()=>void;verifyExternal?:()=>Promise<boolean>;
}){
 const s=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [open,setOpen]=useState(!!initialCapture||readOnly),[draft,setDraft]=useState<Draft|null>(()=>initialCapture?{input:{...initialCapture},editingId:null,scope,prior:saved.map(r=>({...r}))}:null),[review,setReview]=useState<Review|null>(null);
 const [notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const locked=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useProjectDraftGuard(!!draft||!!review);
 const focused=!!initialCapture||readOnly;
 const blocked=disabled||busy,stale=!!draft&&draft.scope!==scope;
 const clear=()=>{setDraft(null);setReview(null);setError('');setNotice('');};
 const cancel=()=>{clear();if(initialCapture)onCaptureCancel?.();};
 const action=(label:string,fn:()=>void,primary=false,off=false,visible=label,fill=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={blocked||off} style={({pressed})=>[primary?s.primary:s.secondary,fill&&s.fill,(blocked||off)&&s.disabled,pressed&&art.pressed]} onPress={fn}><Text style={primary?art.label:s.secondaryText}>{visible}</Text></Pressable>;
 const start=(ref?:ProjectReference)=>{clear();setDraft({input:ref?{...ref}:{id:Crypto.randomUUID(),label:'',url:''},editingId:ref?.id??null,scope,prior:saved.map(r=>({...r}))});};
 const prepare=(d:Draft)=>{
  setError('');
  if(d.scope!==scope){setError('References changed. Discard this draft and open the current card.');return;}
  const result=reviewProjectReference(d.prior,d.input,d.editingId);
  if('error'in result){setError(result.error);return;}
  setReview({next:result.value,draft:d});
 };
 const patch=(fields:Partial<ProjectReference>)=>{setError('');setDraft(d=>d&&d.input?{...d,input:{...d.input,...fields}}:d);};
 const remove=(r:ProjectReference)=>{clear();const d={input:null,editingId:r.id,scope,prior:saved.map(item=>({...item}))};setDraft(d);prepare(d);};
 async function confirm(){
  if(!review||blocked||stale||locked.current)return;
  locked.current=true;setBusy(true);setError('');
  try{
   if(await onChange(review.next,review.draft.prior,review.draft.scope)){if(alive.current){clear();setNotice(review.draft.input?'Reference saved on this device.':'Reference removed.');}}
   else if(alive.current)setError('Could not confirm the saved card. Reload its current version; nothing was overwritten.');
  }catch{if(alive.current)setError('Could not save this reference. Keep the review and try again.');}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 }
 async function openExternal(r:ProjectReference){
  // Explicit user action only, no background connection or link previews.
  if(blocked||locked.current)return;
  locked.current=true;setBusy(true);setError('');
  try{if(verifyExternal&&!await verifyExternal()){if(alive.current)setError('Saved references changed. Reopen the current card.');return;}if(!alive.current)return;if(Platform.OS==='web'){window.open(r.url,'_blank','noopener,noreferrer');}else await Linking.openURL(r.url);}
  catch{if(alive.current)setError('Could not open the link. The saved address is still here.');}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 }
 return <View style={focused?s.focusedRoot:s.root} testID="project-reference-links">
  {!focused&&<View style={s.header}><View style={s.headerText}><Text accessibilityRole="header" style={s.heading}>Reference links</Text><Text style={s.muted}>{saved.length} saved · private on this device</Text></View>
   {!initialCapture&&!readOnly&&<Pressable accessibilityRole="button" accessibilityLabel={open?'Hide reference links':'Open reference links'} accessibilityState={{expanded:open,disabled:blocked||!!draft}} disabled={blocked||!!draft} onPress={()=>{setOpen(v=>!v);setNotice('');setError('');}} style={s.secondary}><Text style={s.secondaryText}>{open?'Hide':'Open'}</Text></Pressable>}
  </View>}
  {open&&<View style={s.body}>
   {!focused&&<Text style={s.muted}>Keep a resource, document or project link here. LifeQuest never checks it automatically or marks work done. Links are included only if you export device plans.</Text>}
   {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
   {review?<View style={s.review} testID="reference-link-review">
    <Text accessibilityRole="header" style={s.heading}>{review.draft.input?'Review reference':'Remove reference?'}</Text>
    <Text style={s.copy}>{review.draft.input?review.next.find(r=>r.id===review.draft.input?.id)?.label:review.draft.prior.find(r=>r.id===review.draft.editingId)?.label}</Text>
    <Text selectable style={s.url}>{review.draft.input?review.next.find(r=>r.id===review.draft.input?.id)?.url:review.draft.prior.find(r=>r.id===review.draft.editingId)?.url}</Text>
    <Text style={s.muted}>{review.draft.input?'Only this address and label will be saved.':'Only the saved reference will be forgotten; the linked resource is not deleted.'} No task, reward or completion changes.</Text>
    {stale&&<Text accessibilityRole="alert" style={s.error}>References changed. Discard this review and reopen the card.</Text>}
    {action(review.draft.input?'Confirm reference':'Confirm remove reference',()=>void confirm(),true,stale)}
    {action('Discard reference review',cancel)}
   </View>:draft?.input?<View style={s.review} testID="reference-link-editor">
    <Text accessibilityRole="header" style={s.heading}>{draft.editingId?'Edit reference':'New reference'}</Text>
    <Text style={s.label}>Name</Text><TextInput accessibilityLabel="Reference name" value={draft.input.label} onChangeText={label=>patch({label})} maxLength={80} editable={!blocked&&!stale} style={s.input} placeholder="e.g. Course notes"/>
    <Text style={s.label}>HTTPS address</Text><TextInput accessibilityLabel="Reference HTTPS address" value={draft.input.url} onChangeText={url=>patch({url})} maxLength={1024} editable={!blocked&&!stale} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={s.input} placeholder="https://…"/>
    <Text style={s.muted}>Avoid links containing passwords or access tokens.</Text>
    {stale&&<Text accessibilityRole="alert" style={s.error}>References changed. Discard this draft and reopen the card.</Text>}
    {action('Review reference',()=>prepare(draft),true,stale)}
    {action('Cancel reference draft',cancel)}
   </View>:<>
    {!saved.length&&<View style={focused?s.review:undefined}><Text style={s.copy}>No saved references yet.</Text></View>}
    {!readOnly&&action('Add reference link',()=>start(),true,saved.length>=MAX_PROJECT_REFERENCES)}
    {!readOnly&&saved.length>=MAX_PROJECT_REFERENCES&&<Text style={s.muted}>Up to {MAX_PROJECT_REFERENCES} links per card.</Text>}
    {saved.map(r=><View key={r.id} style={s.linkCard}>
     <Text accessibilityRole="header" style={s.heading}>{r.label}</Text><Text selectable style={s.url}>{r.url}</Text>
     <Text style={s.muted}>Saved by you · not verified</Text>
     {action('Open external link: '+r.label,()=>void openExternal(r),false,false,'Open link')}
     {!readOnly&&<View style={s.row}>{action('Edit reference: '+r.label,()=>start(r),false,false,'Edit',true)}{action('Remove reference: '+r.label,()=>remove(r),false,false,'Remove',true)}</View>}
    </View>)}
   </>}
  </View>}
 </View>;
}
const base=StyleSheet.create({
 root:{borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,borderRadius:10,padding:10,gap:7},focusedRoot:{gap:7},
 header:{flexDirection:'row',alignItems:'center',gap:7},headerText:{flex:1,minWidth:0,gap:2},body:{gap:8},
 heading:{color:semantic.plan.ink,fontSize:16,fontWeight:'800',lineHeight:21},muted:{color:semantic.plan.ink,fontSize:12,lineHeight:18},copy:{color:blue.ink,fontSize:14,lineHeight:20},
 primary:{...buttons.primary,minHeight:44,padding:9,alignItems:'center',justifyContent:'center'},
 secondary:{...buttons.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,paddingHorizontal:10,paddingVertical:6,alignItems:'center',justifyContent:'center'},
 secondaryText:{color:blue.ink,fontWeight:'700',fontSize:13,textAlign:'center'},disabled:{opacity:.52},
 review:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:7},
 linkCard:{backgroundColor:blue.paper,borderColor:semantic.plan.border,borderWidth:1,borderLeftWidth:3,borderLeftColor:semantic.plan.ink,borderRadius:8,padding:9,gap:6},
 url:{color:semantic.paperLink,fontSize:13,lineHeight:18},label:{color:blue.ink,fontSize:12,fontWeight:'800'},input:{backgroundColor:'#fffaf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,minHeight:44,padding:8,color:blue.ink},
 row:{flexDirection:'row',gap:6},fill:{flex:1,minWidth:0},notice:{color:semantic.done.ink,fontSize:13,fontWeight:'700'},error:{color:blue.ember,fontSize:13,lineHeight:19,fontWeight:'700'},
});
