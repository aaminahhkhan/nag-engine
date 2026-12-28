import {Pressable,StyleSheet,Text,View} from 'react-native';
import {offlineWorkEntryLabel,type OfflineWorkGroup} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function OfflineReconnectBanner({groups,guestCount,onReview,onImport}:{
 groups:readonly OfflineWorkGroup[];guestCount:number;onReview:()=>void;onImport:()=>void;
}){
 const s=usePaletteStyles(base),buttons=usePaletteStyles(art);
 if(!groups.length&&!guestCount)return null;
 const attention=groups.some(g=>g.unreadable||g.uncertain);
 return <View testID="offline-reconnect-banner" style={[s.inbox,attention&&s.attention]}>
  {groups.length>0&&<View style={s.row}>
   <View style={s.text}><Text accessibilityRole="header" style={s.title}>{attention?'Offline work needs review':'Saved offline work'}</Text>
    <Text style={s.copy}>{groups.map(g=>g.summary).join(' · ')}</Text>
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel={offlineWorkEntryLabel(groups)} accessibilityHint="Open the saved work without applying anything" onPress={onReview} style={({pressed})=>[buttons.primary,s.action,pressed&&buttons.pressed]}><Text style={s.actionText}>Review ›</Text></Pressable>
  </View>}
  {guestCount>0&&<View style={[s.row,groups.length>0&&s.guestSeparator]}>
   <View style={s.text}><Text accessibilityRole="header" style={s.title}>Guest plan</Text><Text style={s.copy}>{guestCount} local task{guestCount===1?'':'s'} to review</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Import offline plan" onPress={onImport} style={({pressed})=>[groups.length?buttons.tile:buttons.primary,s.action,pressed&&buttons.pressed]}><Text style={s.actionText}>Import ›</Text></Pressable>
  </View>}
 </View>;
}
const base=StyleSheet.create({
 inbox:{backgroundColor:semantic.care.surface,borderBottomColor:semantic.care.border,borderBottomWidth:1,paddingHorizontal:12,paddingVertical:6,gap:5},
 attention:{backgroundColor:semantic.pending.surface,borderBottomColor:semantic.pending.border},
 row:{flexDirection:'row',alignItems:'center',gap:8},
 text:{flex:1,minWidth:0,gap:2},
 title:{color:blue.ink,fontSize:14,lineHeight:18,fontWeight:'800'},
 copy:{color:blue.ink,fontSize:12,lineHeight:17},
 action:{minHeight:44,minWidth:80,justifyContent:'center',alignItems:'center',paddingHorizontal:9,paddingVertical:5},
 actionText:{color:blue.cream,fontSize:13,lineHeight:18,fontWeight:'800'},
 guestSeparator:{borderTopWidth:1,borderTopColor:semantic.care.border,paddingTop:5},
});
