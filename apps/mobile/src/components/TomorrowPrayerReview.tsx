import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,PRAYER_LABELS,type TomorrowPrayerReceipt} from '@foundation/core';
import type {useTomorrowPrayerReview} from '../lib/useTomorrowPrayerReview';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';
type Review=ReturnType<typeof useTomorrowPrayerReview>;
export default function TomorrowPrayerReview({review,busy}:{review:Review;busy:boolean}){
 const s=usePaletteStyles(styles),disabled=busy||review.busy;
 const action=(label:string,press:()=>void,primary=false,blocked=false)=><Pressable accessibilityRole="button" disabled={disabled||blocked} accessibilityState={{disabled:disabled||blocked}} onPress={press} style={[primary?s.primary:s.secondary,(disabled||blocked)&&s.disabled]}><Text style={primary?s.primaryLabel:s.label}>{label}</Text></Pressable>;
 const rows=(r:TomorrowPrayerReceipt,plan:Review['candidatePlan'])=><View style={s.list} testID="tomorrow-prayer-rows">{r.rows.map((row,index)=>{
  const planned=!!plan?.items.some(x=>x.target.prayer===row.prayer);
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:review.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(row.window_start));
  return <View key={row.prayer} style={[s.row,index>0&&s.divider]}><Text style={s.name}>{PRAYER_LABELS[row.prayer]}</Text><Text style={s.clock}>{time}</Text><Text style={[s.chip,planned?s.allowed:s.held]}>{row.status!=='pending'?row.status:planned?'Allowed':'Held'}</Text></View>;
 })}</View>;
 return <View style={s.panel} testID="tomorrow-prayer-review">
  <Text accessibilityRole="header" style={s.title}>Prepare tomorrow</Text>
  <Text style={s.copy}>{review.day?formatProjectDate(review.day)+' · ':''}Review tomorrow’s starts separately. No repeated alarms or automatic prayer marking.</Text>
  {!review.ready&&<Text style={s.copy}>Checking saved review…</Text>}
  {review.loadFailed&&<>{action('Check saved tomorrow review',review.reload)}<Text style={s.copy}>Could not read this device’s review. No tomorrow alarms planned.</Text></>}
  {!!review.notice&&<Text accessibilityLiveRegion="polite" style={s.note}>{review.notice}</Text>}
  {review.candidate?<><Text style={s.tag}>{review.candidate.source==='saved'?'Verified saved windows':'Calculated timetable · review before saving'}</Text>
   {rows(review.candidate,review.candidatePlan)}
   <Text style={s.note}>{review.candidatePlan?.items.length??0} allowed starts · {review.candidatePlan?.quietCount??0} held by quiet hours. Confirming saves this date only on this device.</Text>
   {review.candidatePlan?.state!=='ready'&&<Text style={s.note}>Review quiet hours and the calendar before saving.</Text>}
   {action('Confirm tomorrow prayer alerts',review.confirm,true,review.candidatePlan?.state!=='ready')}{action('Cancel tomorrow review',review.cancel)}
  </>:<>
   {review.approved&&<><Text style={s.tag}>Tomorrow reviewed on this device</Text>{rows(review.approved,review.plan)}</>}
   {review.checking&&<Text style={s.copy}>Rechecking saved timetable…</Text>}
   {review.pausedStored&&<Text style={s.note}>The saved tomorrow review is held by your current alert or calendar settings.</Text>}
   {review.invalidStored&&!review.checking&&<Text style={s.note}>The previous review is expired, changed, or unverified. No new tomorrow alerts planned.</Text>}
   {!review.available?<Text style={s.copy}>Enable prayer alerts and verify your saved prayer calendar before reviewing tomorrow.</Text>:<>
    <Text style={s.copy}>Checking may use your saved rounded location and calculation settings with AlAdhan if no saved day exists. Times can differ from your mosque.</Text>
    {review.ready&&!review.loadFailed&&action(review.approved?'Review tomorrow again':'Review tomorrow prayer times',review.review,true)}
   </>}
   {review.hasStored&&action('Remove tomorrow prayer review',review.remove)}
  </>}
  <Text style={s.small}>Android only. Open LifeQuest again if your location or settings change. Delivery depends on phone permission, alarm access and quiet hours.</Text>
 </View>;
}
const styles=StyleSheet.create({
 panel:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:10,gap:8},
 title:{fontSize:16,fontWeight:'800',color:meaning.prayer.ink},copy:{fontSize:12,lineHeight:17,color:blue.ink},small:{fontSize:11,lineHeight:15,color:blue.ink},
 tag:{fontSize:12,fontWeight:'800',color:meaning.prayer.ink,backgroundColor:meaning.prayer.surface,padding:8,borderRadius:6},
 list:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,overflow:'hidden'},row:{minHeight:34,paddingHorizontal:8,paddingVertical:5,flexDirection:'row',alignItems:'center',gap:7},divider:{borderTopWidth:1,borderColor:blue.paperBorder},name:{flex:1,fontSize:13,fontWeight:'800',color:blue.ink},clock:{fontSize:14,fontWeight:'800',color:blue.ink},chip:{fontSize:11,fontWeight:'700',textAlign:'center',minWidth:49,paddingVertical:3,paddingHorizontal:4,borderRadius:5},allowed:{backgroundColor:meaning.care.surface,color:meaning.care.ink},held:{backgroundColor:meaning.pending.surface,color:meaning.pending.ink},
 note:{fontSize:12,lineHeight:17,color:meaning.care.ink,backgroundColor:meaning.care.surface,padding:8,borderRadius:6},label:{fontWeight:'800',fontSize:13,color:blue.ink},
 primary:{...buttons.primary,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},primaryLabel:{...buttons.label},
 secondary:{minHeight:44,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.55}
});
