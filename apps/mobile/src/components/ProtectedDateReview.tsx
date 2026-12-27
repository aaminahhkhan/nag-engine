import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {applyProtectedDateReview,formatProjectDate,profileDayKey,protectedDateChoices,type ProtectedDateSeed,type ProtectedDateChoice} from '@foundation/core';
import type {useProtectedTime} from '../lib/useProtectedTime';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

export default function ProtectedDateReview({seed,plan,owner,today,zone,ready,fromChat,onBack,onSaved}:{seed:ProtectedDateSeed;plan:ReturnType<typeof useProtectedTime>;owner:string;today:string;zone:string;ready:boolean;fromChat?:boolean;onBack:()=>void;onSaved?:(choice:ProtectedDateChoice)=>void}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [date,setDate]=useState(seed.request.date),[reviewed,setReviewed]=useState(fromChat?seed.request.date:''),[selected,setSelected]=useState<string|null>(null),[reviewedAt,setReviewedAt]=useState(()=>Date.now());
 const [pending,setPending]=useState(false),[error,setError]=useState(''),[finished,setFinished]=useState<ProtectedDateChoice|null>(null);
 const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const lock=useRef(false),scope=useRef({owner,today,zone,ready,rows:plan.rows});scope.current={owner,today,zone,ready,rows:plan.rows};
 const current=()=>{const live=scope.current;return mounted.current&&live.ready&&live.owner===seed.owner&&live.today===seed.day&&live.zone===seed.zone&&live.rows===seed.rows&&profileDayKey(new Date(),seed.zone)===seed.day;};
 const stale=!current();
 const request={...seed.request,date:reviewed};
 const options=!stale&&reviewed?protectedDateChoices(seed.rows,request,today,zone,reviewedAt):[];
 const choice=options.length===1?options[0]:options.find(o=>o.source.id===selected);
 const restore=request.action==='restore',title=restore?'Restore one date':'Cancel one date';
 const clock=(value:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
 const confirm=async()=>{
  if(!choice||lock.current||!current())return;
  lock.current=true;setPending(true);setError('');
  try{
   if(!await plan.verifyCurrent(seed.rows)||!current()){setError('The saved schedule changed. Return and review it again.');return;}
   let applied=false;
   const ok=await plan.write(rows=>{const next=applyProtectedDateReview(rows,{...seed,request},choice,owner,today,zone,Date.now());if(!next)return rows;applied=true;return next;},()=>current()&&protectedDateChoices(seed.rows,request,today,zone,Date.now()).some(c=>JSON.stringify(c)===JSON.stringify(choice)));
   if(!ok||!applied){setError('Could not confirm this date. Reopen the saved window before trying again.');return;}
   if(mounted.current){setFinished(choice);onSaved?.(choice);}
  }finally{lock.current=false;if(mounted.current)setPending(false);}
 };
 const action=(name:string,press:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={name} disabled={disabled} accessibilityState={{disabled}} onPress={press} style={[primary?art.primary:art.tile,styles.action,disabled&&styles.disabled]}><Text style={art.label}>{name}</Text></Pressable>;
 return <View style={styles.root} testID="protected-date-review">
  <BlueHourHeader title={title} back={{label:fromChat?'Chat':'Protected time',onPress:onBack,disabled:pending}}/>
  <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.hero}><Text style={styles.eyebrow}>ONE OCCURRENCE · {zone} · THIS DEVICE</Text><Text accessibilityRole="header" style={styles.heading}>{finished?(restore?'Date restored':'Date cancelled'):(restore?'Restore this occurrence?':'Free this date?')}</Text>
     <Text style={styles.copy}>{finished?finished.source.title+' · '+formatProjectDate(finished.date):seed.request.title}</Text>
     <Text style={styles.copy}>{finished?(restore?'This time is protected again. Check for any overlap with plans you added while it was free.':'This date no longer reserves time. Other recurring dates stay as they were.'):restore?'Put the original time back on just this date. Other plans may overlap; nothing moves automatically.':'Already know this class or tuition session is cancelled? Free just this date without deleting your weekly schedule.'}</Text>
   </View>
   {!finished&&stale&&<View style={styles.paper}><Text accessibilityRole="alert" style={styles.warning}>Your saved schedule or profile date changed. Return and open a fresh review.</Text></View>}
   {!finished&&!stale&&<>
    {!fromChat&&<View style={styles.paper}><Text style={styles.label}>Date to {restore?'restore':'cancel'}</Text><TextInput accessibilityLabel="Exception date" value={date} onChangeText={v=>{setDate(v);setReviewed('');setSelected(null);}} editable={!pending} placeholder="YYYY-MM-DD" style={styles.input}/>{action('Review date',()=>{setReviewedAt(Date.now());setReviewed(date.trim());setSelected(null);},true,pending)}</View>}
    {!!reviewed&&<View style={styles.paper}><Text accessibilityRole="header" style={styles.heading}>{formatProjectDate(reviewed)}</Text>
     {!options.length?<Text style={styles.warning}>No matching future {restore?'cancelled':'active'} occurrence was found before its start. Check the date, recurring weekdays and saved time. Nothing changed.</Text>:
       <><Text style={styles.copy}>{options.length>1?'Choose the exact saved occurrence.':'Check the exact saved occurrence.'}</Text>{options.map(o=><Pressable key={o.source.id} accessibilityRole="radio" accessibilityLabel={o.source.title+' · '+clock(o.start)+' · '+o.source.minutes+' min'} aria-checked={choice?.source.id===o.source.id} accessibilityState={{checked:choice?.source.id===o.source.id,disabled:pending}} disabled={pending} onPress={()=>setSelected(o.source.id)} style={[styles.option,choice?.source.id===o.source.id&&styles.selected]}>
        <Text style={styles.optionTitle}>{choice?.source.id===o.source.id?'✓ ':''}{o.source.title}</Text><Text style={styles.copy}>{clock(o.start)} – {clock(o.end)} · {o.source.minutes} min</Text><Text style={styles.copy}>{restore?'Previously cancelled':'Repeating commitment'} · only {formatProjectDate(o.date)}</Text>
       </Pressable>)}</>}
    </View>}
    {!!error&&<Text accessibilityRole="alert" style={styles.warning}>{error}</Text>}
   </>}
  </ScrollView>
  <View style={styles.dock}>{finished?action(fromChat?'Return to X':'Return to windows',onBack,true):<>{action(restore?'Confirm restore date':'Confirm cancel date',()=>void confirm(),true,!choice||stale||pending||plan.saving)}{action('Keep schedule unchanged',onBack,false,pending)}</>}</View>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},scroll:{flex:1},content:{padding:12,gap:12,paddingBottom:16},
 hero:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:12,padding:14,gap:8},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:semantic.plan.ink},heading:{fontSize:21,lineHeight:26,fontWeight:'800',color:blue.ink},
 paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 label:{fontSize:14,fontWeight:'700',color:blue.ink},warning:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink,fontSize:14,lineHeight:20,padding:9,borderRadius:7},
 input:{minHeight:44,color:blue.ink,backgroundColor:'#fffaf0',borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,padding:10},
 option:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8,padding:10,minHeight:44,gap:5},
 selected:{backgroundColor:semantic.done.surface,borderColor:semantic.done.ink,borderWidth:2,padding:9},optionTitle:{fontSize:16,fontWeight:'800',color:blue.ink},
 dock:{paddingHorizontal:12,paddingVertical:10,gap:7,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},
 action:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:8},disabled:{opacity:.5}
});
