import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type NagReceiptReview,type NagReceiptScope} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {theme} from '../theme/theme';
import {blueHourButtons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ChatNagReceiptReview({scope,review,loading,error,stale,onRefresh,onClose}:{scope:NagReceiptScope;review:NagReceiptReview|null;loading:boolean;error:boolean;stale:boolean;onRefresh:()=>void;onClose:()=>void}){
 const styles=usePaletteStyles(base),[selected,setSelected]=useState<string|null>(review?.items.length===1?review.items[0].id:null);
 const row=review?.items.find(item=>item.id===selected);
 return <View testID="nag-receipt-review" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.title}>Recent X nudges</Text>
  <Text style={styles.copy}>{formatProjectDate(scope.day)} · {scope.zone}</Text>
  <Text style={styles.copy}>Saved in-app receipts only. They do not prove you saw a message or that a phone alert arrived.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>Your account or calendar changed. Close and ask again.</Text>:loading?<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking saved messages…</Text>:error||!review?<Text accessibilityLiveRegion="polite" style={styles.copy}>I couldn’t verify saved X messages right now. I won’t guess why I said something.</Text>:review.items.length===0?<Text accessibilityLiveRegion="polite" style={styles.copy}>No confirmed saved in-app nudge in today's recent read. An unsynced message or phone alert is not verified here.</Text>:row?<View style={styles.result} testID="nag-receipt-explanation">
    <Text accessibilityRole="header" style={styles.topic}>{row.label}</Text>
    <Text style={styles.copy}>{row.time} · {row.surface} · {row.beats} saved {row.beats===1?'beat':'beats'}</Text>
    <Text style={styles.reason}>{row.reason}</Text>
    {row.deferred&&<Text style={styles.copy}>This receipt also records that a protected moment delayed the reminder.</Text>}
    <Text style={styles.copy}>The reason describes the recorded rule, not a new judgment about you.</Text>
    {review.items.length>1&&<Pressable accessibilityRole="button" onPress={()=>setSelected(null)} style={styles.action}><Text style={styles.label}>Back to saved nudges</Text></Pressable>}
   </View>:<>
    <Text style={styles.copy}>Choose the saved message you mean. Newest recorded first; ties are not proof of order.</Text>
    {review.items.map(item=><Pressable testID={'nag-receipt-row-'+item.id} key={item.id} accessibilityRole="button" accessibilityLabel={'Review saved nudge '+item.id+': '+item.label+', '+item.time+', '+item.surface} onPress={()=>setSelected(item.id)} style={styles.option}><Text style={styles.topic}>{item.id}. {item.label}</Text><Text style={styles.copy}>{item.time} · {item.surface} · {item.beats} saved {item.beats===1?'beat':'beats'}</Text></Pressable>)}
   </>}
  {review?.limited&&!stale&&!loading&&<Text style={styles.copy}>A bounded recent list, not the complete history.</Text>}
  {!stale&&!loading&&<Pressable accessibilityRole="button" onPress={onRefresh} style={styles.action}><Text style={styles.label}>Refresh saved nudges</Text></Pressable>}
  <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}><Text style={styles.label}>Close nudge review</Text></Pressable>
 </View>;
}
const base=StyleSheet.create({
 panel:{padding:12,borderRadius:14,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted,gap:8},
 title:{fontSize:18,fontWeight:'800',color:theme.colors.textPrimary},topic:{fontSize:16,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:14,lineHeight:19,color:theme.colors.textSecondary},
 option:{minHeight:44,padding:10,gap:3,borderWidth:1,borderColor:theme.colors.border,borderRadius:9,backgroundColor:theme.colors.surface},result:{padding:10,borderRadius:9,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,gap:8},
 reason:{fontWeight:'700',fontSize:15,lineHeight:21,color:theme.colors.textPrimary},
 action:{...blueHourButtons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:10},label:{...blueHourButtons.label}
});
