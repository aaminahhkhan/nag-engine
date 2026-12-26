import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {laterPrayerChoice,laterSavedPrayerWindows,laterCalculatedPrayerWindows,prayerLocationSignature,priorPrayerDate,PRAYER_LABELS,profileDayKey,formatProjectDate,type LaterPrayerLocation,type LaterPrayerSaved,type LaterPrayerWindow} from '@foundation/core';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {theme} from '../theme/theme';

export type LaterPrayerSource={owner:string;location:LaterPrayerLocation;onLocation?:()=>void};
type Props={source?:LaterPrayerSource;owner:string;day:string;today:string;zone:string;ready:boolean;revision:number};
type Result={key:string;saved:LaterPrayerSaved;calculated?:LaterPrayerWindow[]};
const columns='id,user_id,prayer,occurrence_date,window_start,window_end,status';

export default function LaterPrayerWindows({source,owner,day,today,zone,ready,revision}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const location=source?.location??null;
 const signature=prayerLocationSignature(location);
 const choice=laterPrayerChoice(location,day);
 const available=ready&&source?.owner===owner&&!!choice;
 const key=JSON.stringify([owner,day,today,zone,ready,revision,signature]);
 const current=useRef({key,available});current.current={key,available};
 const generation=useRef(0),locked=useRef(false);
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const verified=available&&result?.key===key?result:null;
 useEffect(()=>{
  ++generation.current;locked.current=false;setResult(null);setBusy(false);setError('');
  return()=>{++generation.current;locked.current=false;};
 },[key]);
 const run=async(preview=false)=>{
  if(!available||!choice||!supabase||locked.current||preview&&verified?.saved.state!=='absent')return;
  const client=supabase,g=++generation.current;locked.current=true;setBusy(true);setError('');setResult(null);
  const live=()=>generation.current===g&&current.current.key===key&&current.current.available&&profileDayKey(new Date(),zone)===today;
  const confirmProfile=async()=>{
   const auth=await client.auth.getSession();
   if(!live()||auth.error||auth.data.session?.user.id!==owner)throw Error('Account changed');
   const profile=await client.from('profiles').select('user_id,timezone,prayer_location').eq('user_id',owner).maybeSingle();
   if(!live()||profile.error||profile.data?.user_id!==owner||profile.data.timezone!==zone||
     prayerLocationSignature(profile.data.prayer_location as LaterPrayerLocation)!==signature)throw Error('Prayer location or calendar changed');
  };
  const readSaved=async()=>{
   const [rows,prior]=await Promise.all([
    client.from('prayer_occurrences').select(columns).eq('user_id',owner).eq('occurrence_date',day),
    client.from('prayer_occurrences').select(columns).eq('user_id',owner).eq('occurrence_date',priorPrayerDate(day)).eq('prayer','isha')
   ]);
   if(!live()||rows.error||prior.error)throw Error('Saved prayer windows unavailable');
   const parsed=laterSavedPrayerWindows(rows.data,prior.data,owner,today,day,zone);
   if(!parsed)throw Error('Unverified prayer windows');
   return parsed;
  };
  try{
   await confirmProfile();
   const saved=await readSaved();
   await confirmProfile();
   if(!live())return;
   if(!preview||saved.state!=='absent'){setResult({key,saved});return;}
   // Only this explicit action calls the existing location-consented provider.
   // No ensure_prayer_occurrences, mark, reminder, reward or profile change.
   const reply=await client.functions.invoke('prayer-times',{body:{date:day,expected_owner:owner,expected_zone:zone,expected_today:today,future_preview:true,expected_location:location}});
   if(!live()||reply.error)throw Error('Calculated timetable unavailable');
   const calculated=laterCalculatedPrayerWindows(reply.data,choice,day,zone);
   if(!calculated)throw Error('Unverified calculated timetable');
   await confirmProfile();
   const final=await readSaved();
   await confirmProfile();
   if(live())setResult({key,saved:final,...(final.state==='absent'?{calculated}:{})});
  }catch{
   if(live()){setError('Prayer times could not be verified. Check your saved location and calendar, then try again.');setResult(null);}
  }finally{if(live()){setBusy(false);locked.current=false;}else if(generation.current===g){setBusy(false);locked.current=false;}}
 };
 const clock=(iso:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
 const row=(r:LaterPrayerWindow,prior=false)=><View key={r.date+':'+r.prayer} style={[s.row,r.kind==='saved'&&s.saved]}>
  <Text style={[s.name,r.kind==='saved'&&s.savedInk]}>{prior?'Earlier Isha':PRAYER_LABELS[r.prayer]}</Text>
  <Text style={[s.clock,r.kind==='saved'&&s.savedInk]}>{clock(r.startsAt)} – {clock(r.endsAt)}{profileDayKey(new Date(r.endsAt),zone)!==r.date?' next day':''}</Text>
  {prior&&<Text style={s.kicker}>Saved {formatProjectDate(r.date)} · continues into this date</Text>}
 </View>;
 const action=(label:string,press:()=>void)=><Pressable accessibilityRole="button" accessibilityState={{disabled:busy}} disabled={busy} onPress={press} style={[s.button,buttons.tile,busy&&s.disabled]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const rows=verified?.saved.state==='saved'?verified.saved.rows:verified?.calculated??[];
 return <View style={s.section} testID="later-prayer-windows">
  <View style={s.head}><Text accessibilityRole="header" style={s.title}>Prayer windows</Text><Text style={s.tag}>TIMETABLE</Text></View>
  {!available?<><Text style={s.copy}>{!ready||source?.owner!==owner?'Your prayer calendar is not available yet.':location?.enabled===false?'Prayer tracking is off.':location?.timezone_review_required?'Review the prayer location after your timezone change.':'A verified saved location is needed for this date.'}</Text>
   {ready&&source?.owner===owner&&location?.enabled!==false&&source.onLocation&&action('Review prayer location',source.onLocation)}</>:<>
   <Text style={s.copy}>Check saved windows for this day, or explicitly preview a calculated timetable. Nothing is marked or reserved here.</Text>
   {action(verified?'Recheck saved prayer windows':'Check saved prayer windows',()=>void run())}
   {busy&&<Text accessibilityLiveRegion="polite" style={s.copy}>Checking prayer times…</Text>}
   {!!error&&<Text accessibilityLiveRegion="polite" style={s.warning}>{error}</Text>}
   {verified&&<>
    {verified.saved.prior&&row(verified.saved.prior,true)}
    {verified.saved.priorUnverified&&<Text style={s.warning}>Earlier Isha could not be verified. No time assumed.</Text>}
    {!verified.saved.prior&&!verified.saved.priorUnverified&&<Text style={s.copy}>No verified saved earlier Isha crossing this date.</Text>}
    {verified.saved.state==='incomplete'?<Text style={s.warning}>This date has incomplete or inconsistent saved prayer windows. No times were replaced.</Text>:<>
     {verified.saved.state==='absent'&&!verified.calculated&&<Text style={s.copy}>No saved prayer windows for this date. A calculated preview is available.</Text>}
     {rows.length>0&&<Text style={s.label}>{verified.calculated?'Calculated preview · not saved':'Saved windows · read only'}</Text>}
     {rows.map(r=>row(r))}
     {verified.saved.state==='absent'&&<>
      <Text style={s.copy}>Preview uses your saved rounded location, method and Asr setting with AlAdhan. Calculated times may differ from your local mosque. No prayer record is created.</Text>
      {action(verified.calculated?'Refresh calculated prayer preview':'Preview calculated prayer windows',()=>void run(true))}
     </>}
    </>}
   </>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 section:{gap:8,borderTopWidth:1,borderColor:theme.colors.border,paddingTop:12,marginTop:4},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5,flexWrap:'wrap'},
 title:{fontSize:15,fontWeight:'800',color:theme.colors.textPrimary},tag:{fontSize:10,fontWeight:'800',letterSpacing:.45,color:semantic.prayer.ink,backgroundColor:semantic.prayer.surface,paddingHorizontal:6,paddingVertical:4,borderRadius:5},
 copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},button:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},
 row:{padding:10,borderRadius:8,borderWidth:1,backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,gap:4},
 saved:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},name:{fontSize:15,fontWeight:'800',color:semantic.prayer.ink},clock:{fontSize:16,fontWeight:'700',color:semantic.prayer.ink},savedInk:{color:semantic.care.ink},kicker:{fontSize:12,lineHeight:17,color:semantic.care.ink},
 label:{fontSize:12,fontWeight:'800',color:semantic.prayer.ink},warning:{padding:9,borderRadius:8,backgroundColor:semantic.pending.surface,color:semantic.pending.ink,fontSize:13,lineHeight:19}
});
