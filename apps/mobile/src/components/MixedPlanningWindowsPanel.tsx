import {useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,mixedPlanningWindowStatus,type MixedPlanningWindow,type MixedPlanningWindowScope} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as tone} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import QuestArtBadge from './QuestArtBadge';

export type ResumePlanningKind='mixed'|'tasks'|'study';
export type MixedPlanningWindowsPanelProps={scope:MixedPlanningWindowScope;windows:MixedPlanningWindow[];ready:boolean;busy:boolean;error:string;canResume:boolean;damaged:boolean;onDiscardDamaged:()=>Promise<boolean>;onResume:(w:MixedPlanningWindow,kind:ResumePlanningKind)=>Promise<boolean>;onRemove:(w:MixedPlanningWindow)=>Promise<boolean>;onReload:()=>void};
export default function MixedPlanningWindowsPanel(props:MixedPlanningWindowsPanelProps){
 const s=usePaletteStyles(base),b=usePaletteStyles(art);
 const [expanded,setExpanded]=useState(false),[chosen,setChosen]=useState<string|null>(null),[removing,setRemoving]=useState<string|null>(null),[notice,setNotice]=useState(''),[working,setWorking]=useState(false),[discarding,setDiscarding]=useState(false);
 const lock=useRef(false),disabled=props.busy||working;
 const run=async(action:()=>Promise<boolean>,success:string,failed:string)=>{
  if(lock.current)return;lock.current=true;setWorking(true);setNotice('');
  try{if(await action()){setNotice(success);setRemoving(null);}else setNotice(failed);}
  catch{setNotice(failed);}finally{lock.current=false;setWorking(false);}
 };
 const button=(label:string,press:()=>void,primary=false,blocked=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||blocked}} disabled={disabled||blocked} onPress={press} style={({pressed})=>[s.action,primary?b.primary:s.secondary,(disabled||blocked)&&s.disabled,pressed&&b.pressed]}><Text style={primary?b.label:s.secondaryText}>{label}</Text></Pressable>;
 if(!props.windows.length&&!props.error)return null;
 return <View style={s.panel} testID="mixed-planning-windows">
  <Pressable accessibilityRole="button" accessibilityLabel={expanded?'Collapse saved planning windows':'Show saved planning windows'} accessibilityState={{expanded,disabled}} aria-expanded={expanded} disabled={disabled} onPress={()=>{setExpanded(v=>!v);setRemoving(null);setDiscarding(false);setNotice('');}} style={s.header}>
   <QuestArtBadge id="agenda" tone={tone.plan} inset compact/><View style={s.titleBox}><Text style={s.heading}>Continue planning</Text><Text style={s.hint}>{props.error?'Saved windows need a check':props.windows.length+' saved '+(props.windows.length===1?'window':'windows')+' on this device'}</Text></View><Text accessible={false} style={s.chevron}>{expanded?'⌃':'›'}</Text>
  </Pressable>
  {expanded&&<View style={s.body}>
   <Text style={s.copy}>Only your original free hours and rest are saved. Review the current tasks and study again; nothing is automatically scheduled.</Text>
   {!!props.error&&<View style={s.warning}><Text style={s.warningText} accessibilityRole="alert">{props.error}</Text>{button('Reload saved windows',()=>{setDiscarding(false);props.onReload();})}{props.damaged&&(!discarding?button('Remove unreadable window copy',()=>setDiscarding(true)):<><Text style={s.warningText}>Remove only this unreadable local availability copy? Export Plans and notes first if you want to keep its original bytes. Actual Agenda and study times stay saved.</Text>{button('Confirm remove unreadable copy',()=>void run(props.onDiscardDamaged,'Unreadable copy removed.','Could not verify the exact unreadable copy; reload before retrying.'))}{button('Keep unreadable copy',()=>setDiscarding(false))}</>)}</View>}
   {props.ready&&props.windows.map(window=>{
    const status=mixedPlanningWindowStatus(window,props.scope),open=chosen===window.id,isRemoving=removing===window.id;
    return <View key={window.id} testID={'saved-planning-window-'+window.id} style={[s.row,status!=='available'&&s.stale]}>
     <Pressable accessibilityRole="button" accessibilityLabel={'Review saved window for '+formatProjectDate(window.day)+' '+window.start+' to '+window.end} accessibilityState={{expanded:open,disabled}} aria-expanded={open} disabled={disabled} onPress={()=>{setChosen(open?null:window.id);setRemoving(null);setNotice('');}} style={s.rowHeader}>
      <View style={s.titleBox}><Text style={s.date}>{formatProjectDate(window.day)} · {window.start}–{window.end}</Text><Text style={s.copy}>{window.rest} min rest · {window.first==='study'?'Study first':'Tasks first'}</Text></View><Text accessible={false} style={s.chevron}>{open?'⌃':'›'}</Text>
     </Pressable>
     {status!=='available'&&<Text style={s.staleText}>{status==='expired'?'This window has passed. You can remove it.':status==='started'?'The original start has passed. Choose new remaining hours before reviewing.':'Profile calendar changed. This saved window will not be reinterpreted.'}</Text>}
     {open&&<View style={s.actions}><Text style={s.copy}>{window.zone}. Previously saved task and study times stay unchanged.</Text>
      {status==='started'&&button('Edit remaining window',()=>void run(()=>props.onResume(window,'mixed'),'','Could not verify the saved window. Reload and try again.'),true,!props.canResume)}
      {status==='available'&&<>{button('Review tasks and study again',()=>void run(()=>props.onResume(window,'mixed'),'','Could not verify the saved window. Reload and try again.'),true,!props.canResume)}
      <View style={s.two}><View style={s.half}>{button('Review tasks',()=>void run(()=>props.onResume(window,'tasks'),'','Could not verify the saved window. Reload and try again.'),false,!props.canResume)}</View><View style={s.half}>{button('Review study',()=>void run(()=>props.onResume(window,'study'),'','Could not verify the saved window. Reload and try again.'),false,!props.canResume)}</View></View></>}
      {isRemoving?<><Text style={s.warningText}>Remove this saved window only? Existing Agenda and study times stay saved.</Text>{button('Confirm remove window',()=>void run(()=>props.onRemove(window),'Saved window removed. Existing plan unchanged.','Could not remove the exact saved window. Reload and try again.'))}{button('Keep saved window',()=>setRemoving(null))}</>:button('Remove saved window',()=>setRemoving(window.id))}
      {(status==='available'||status==='started')&&!props.canResume&&<Text style={s.copy}>Wait for your saved planning sources before reopening.</Text>}
     </View>}
    </View>;
   })}
   {!!notice&&<Text style={s.copy} accessibilityLiveRegion="polite">{notice}</Text>}
  </View>}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:tone.plan.surface,borderColor:tone.plan.border,borderWidth:1,borderRadius:11,overflow:'hidden'},header:{padding:10,minHeight:60,flexDirection:'row',alignItems:'center',gap:9},titleBox:{flex:1,minWidth:0,gap:3},heading:{fontSize:16,fontWeight:'800',color:tone.plan.ink},hint:{fontSize:12,lineHeight:17,color:tone.plan.ink},chevron:{fontSize:22,fontWeight:'800',color:tone.plan.ink},body:{padding:10,paddingTop:0,gap:8},
 copy:{fontSize:13,lineHeight:18,color:blue.ink},row:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:8,gap:5},rowHeader:{minHeight:44,flexDirection:'row',alignItems:'center',gap:4},date:{fontSize:14,lineHeight:20,fontWeight:'800',color:blue.ink},stale:{backgroundColor:tone.muted.surface,borderColor:tone.muted.border},staleText:{color:tone.muted.ink,fontSize:12,lineHeight:17},actions:{gap:7,paddingTop:4},two:{flexDirection:'row',gap:6},half:{flex:1,minWidth:0},action:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},secondary:{backgroundColor:blue.paper,borderColor:tone.plan.border,borderWidth:1,borderRadius:7},secondaryText:{fontWeight:'800',fontSize:13,lineHeight:18,color:tone.plan.ink,textAlign:'center'},disabled:{opacity:.55},warning:{backgroundColor:tone.pending.surface,borderColor:tone.pending.border,borderWidth:1,borderRadius:8,padding:8,gap:6},warningText:{color:tone.pending.ink,fontSize:13,lineHeight:18},
});
