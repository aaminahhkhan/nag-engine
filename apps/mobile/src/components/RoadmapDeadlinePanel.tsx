import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,reviewRoadmapDeadline,type ProjectCard,type ProjectInput,type RoadmapDeadlineChoice,type RoadmapDeadlineRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={original:ProjectCard;value:ProjectInput;rows:RoadmapDeadlineRow[];today:string;stale:boolean;saving:boolean;onConfirm:(choices:Record<string,RoadmapDeadlineChoice>)=>void;onBack:()=>void;onCancel:()=>void};
export default function RoadmapDeadlinePanel({original,value,rows,today,stale,saving,onConfirm,onBack,onCancel}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [choices,setChoices]=useState<Record<string,RoadmapDeadlineChoice>>({}),[limit,setLimit]=useState(5);
 const preview=useMemo(()=>reviewRoadmapDeadline(original,value,choices,today),[original,value,choices,today]);
 const chosen=rows.filter(r=>Object.hasOwn(choices,r.step.id)).length,disabled=stale||saving;
 const select=(id:string,kind:'keep'|'move')=>{if(disabled)return;setChoices(old=>({...old,[id]:kind==='keep'?{kind:'keep'}:old[id]?.kind==='move'?old[id]:{kind:'move',day:''}}));};
 const setDate=(id:string,day:string)=>{if(!disabled)setChoices(old=>({...old,[id]:{kind:'move',day}}));};
 const action=(label:string,press:()=>void,primary=false,extraDisabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled||extraDisabled} accessibilityState={{disabled:disabled||extraDisabled}} onPress={press} style={({pressed})=>[primary?[buttons.primary,s.primaryTarget]:s.secondary,pressed&&buttons.pressed,(disabled||extraDisabled)&&s.disabled]}><Text style={primary?[buttons.label,s.primaryLabel]:s.secondaryLabel}>{label}</Text></Pressable>;
 return <View testID="project-roadmap-deadline-review" style={s.root}>
  <View style={s.hero}>
   <Text style={s.kicker}>PROJECT · REVIEW</Text><Text accessibilityRole="header" style={s.heading}>Review affected roadmap targets</Text>
   <Text style={s.title}>{original.title}</Text><Text style={s.copy}>{original.dueDate?formatProjectDate(original.dueDate):'No deadline'} → {formatProjectDate(value.dueDate)}</Text>
   {value.title!==original.title&&<Text style={s.copy}>Name: {original.title} → {value.title}</Text>}
   {value.nextStep!==original.nextStep&&<Text style={s.copy}>Next step: {value.nextStep||'Cleared'}</Text>}
   {value.important!==undefined&&!!value.important!==!!original.important&&<Text style={s.copy}>Importance: {value.important?'Important':'Normal'}</Text>}
   {value.checkInOn!==undefined&&value.checkInOn!==(original.checkInOn??'')&&<Text style={s.copy}>X check-in: {value.checkInOn?formatProjectDate(value.checkInOn):'Cleared'}</Text>}
   <Text style={s.copy}>{rows.length} open personal target{rows.length===1?'':'s'} after the new deadline. Keep their dates explicitly or choose earlier dates. Nothing moves automatically.</Text>
  </View>
  {value.dueDate<today&&<Text style={s.small}>The new deadline is before today. Keep the saved target dates or choose a different deadline.</Text>}
  <Text style={s.small}>These are personal goals, not scheduled sessions. Checked steps, unrelated targets, Agenda tasks, alerts and rewards are unchanged.</Text>
  <View style={s.toolbar}>{action('Keep all original target dates',()=>setChoices(Object.fromEntries(rows.map(r=>[r.step.id,{kind:'keep'}]))))}<Text style={s.small}>{chosen} of {rows.length} choices reviewed</Text></View>
  {rows.slice(0,limit).map(({step,kindLabel,alreadyBeyond})=><View style={s.row} key={step.id} testID={'roadmap-deadline-row-'+step.id}>
   <Text style={s.kicker}>{kindLabel.toUpperCase()} · {alreadyBeyond?'Already after previous deadline':'Affected target'}</Text><Text style={s.title}>{step.title}</Text>
   <Text style={s.copy}>Saved target: {formatProjectDate(step.targetDate!)}{step.minutes!==null?' · '+step.minutes+' min estimate':''}</Text>
   {!!step.prerequisites.length&&<Text style={s.small}>Requires: {step.prerequisites.map(id=>original.learningPath?.find(s=>s.id===id)?.title??'Saved step').join(', ')}</Text>}
   <View style={s.choices} accessibilityRole="radiogroup" accessibilityLabel={'Target decision for '+step.title}>
    {(['keep','move'] as const).map(kind=>{
     const checked=choices[step.id]?.kind===kind,unavailable=disabled||kind==='move'&&value.dueDate<today;
     return <Pressable key={kind} accessibilityRole="radio" accessibilityLabel={(kind==='keep'?'Keep target: ':'Move target: ')+step.title} accessibilityState={{checked,disabled:unavailable}} aria-checked={checked} disabled={unavailable} onPress={()=>select(step.id,kind)} style={({pressed})=>[s.choice,checked&&s.checked,unavailable&&s.disabled,pressed&&buttons.pressed]}><Text style={[s.secondaryLabel,checked&&s.checkedText]}>{checked?'✓ ':''}{kind==='keep'?'Keep date':'Move date'}</Text></Pressable>;
    })}
   </View>
   {choices[step.id]?.kind==='move'&&<>
    <Text style={s.small}>New target date (today through {formatProjectDate(value.dueDate)})</Text>
    <TextInput accessibilityLabel={'New target date for '+step.title} value={(choices[step.id] as Extract<RoadmapDeadlineChoice,{kind:'move'}>).day} onChangeText={day=>setDate(step.id,day)} editable={!disabled} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={blue.secondary} style={s.input}/>
    {value.dueDate>=today&&action('Use new deadline for '+step.title,()=>setDate(step.id,value.dueDate))}
   </>}
   {choices[step.id]?.kind==='keep'&&<Text style={s.small}>Original personal date stays after the new deadline.</Text>}
  </View>)}
  {rows.length>limit&&action('Show 5 more affected targets',()=>setLimit(n=>n+5))}
  {stale?<Text accessibilityRole="alert" style={s.error}>The saved project or profile calendar changed. Reopen the review. Nothing was saved.</Text>:
   'error'in preview? <Text accessibilityLiveRegion="polite" style={chosen===rows.length?s.error:s.small}>{preview.error}</Text>:
   <View style={s.result}><Text style={s.title}>{preview.moved} moved · {preview.kept} kept</Text><Text style={s.copy}>The project deadline and these exact decisions save together.</Text></View>}
  {action('Confirm project date and targets',()=>onConfirm(choices),true,'error'in preview)}
  <View style={s.choices}>{action('Back to project date',onBack)}<Pressable accessibilityRole="button" accessibilityLabel="Cancel" disabled={saving} onPress={onCancel} style={s.secondary}><Text style={s.secondaryLabel}>Cancel</Text></Pressable></View>
 </View>;
}
const styles=StyleSheet.create({
 root:{gap:12},primaryTarget:{minHeight:48,padding:10,justifyContent:'center',alignItems:'center',alignSelf:'stretch'},primaryLabel:{textAlign:'center',fontSize:14},hero:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:12,padding:12,gap:6},kicker:{fontSize:11,fontWeight:'800',letterSpacing:.6,color:semantic.pending.ink},heading:{fontSize:19,lineHeight:24,fontWeight:'800',color:blue.ink},title:{fontSize:15,lineHeight:20,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},small:{fontSize:12,lineHeight:17,color:blue.secondary},toolbar:{gap:5},row:{padding:10,gap:7,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10},choices:{flexDirection:'row',flexWrap:'wrap',gap:6},choice:{...art.tile,minHeight:44,minWidth:80,flex:1,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,padding:8,justifyContent:'center'},checked:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},checkedText:{color:semantic.plan.ink},secondary:{...art.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,padding:8,justifyContent:'center',alignSelf:'flex-start'},secondaryLabel:{...art.label,color:blue.ink,fontSize:12,textAlign:'center'},input:{minHeight:44,padding:8,borderWidth:1,borderColor:semantic.plan.border,borderRadius:6,color:blue.ink,backgroundColor:semantic.plan.surface,fontSize:14},result:{padding:10,gap:5,borderRadius:8,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1},error:{fontSize:13,lineHeight:18,color:semantic.pending.ink,fontWeight:'700'},disabled:{opacity:.5}
});
