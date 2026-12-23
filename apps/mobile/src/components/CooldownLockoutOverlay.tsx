import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export function formatCooldown(ms:number):string{
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
const sulk=require('../../assets/room-props/x-attic-sulk.png');

function RouteButton({label,onPress}:{label:string;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
  style={({pressed})=>[styles.action,buttons.tile,pressed&&buttons.pressed]}>
  <Text style={buttons.label}>{label}</Text>
 </Pressable>;
}

/** X can disengage from play/chat without taking away real-life tools. */
export default function CooldownLockoutOverlay({remainingMs,shutdownsToday,onHome,onAgenda,onHealth}:{
 remainingMs:number;shutdownsToday:number;onHome:()=>void;onAgenda:()=>void;onHealth:()=>void;
}){
 if(remainingMs<=0)return null;
 return <View style={styles.overlay} testID="cooldownOverlay" accessibilityViewIsModal>
  <View style={styles.card}>
   <View style={styles.portrait}><Image source={sulk} resizeMode="contain" style={styles.art} accessible={false}/></View>
   <Text accessibilityRole="header" style={styles.title}>Give me a minute.</Text>
   <Text accessibilityRole="alert" style={styles.copy}>X is taking a break after repeated teasing. His room and chat will reopen when the timer ends.</Text>
   <Text testID="x-cooldown-timer" accessibilityLabel={'X break remaining '+formatCooldown(remainingMs)} style={styles.timer}>{formatCooldown(remainingMs)}</Text>
   <Text style={styles.meta}>Breaks today: {Math.max(1,shutdownsToday)}</Text>
   <View style={styles.divider}/>
   <Text style={styles.copy}>Your real-life plans and health records are always yours to use.</Text>
   <RouteButton label="Open Agenda" onPress={onAgenda}/>
   <RouteButton label="Open health log" onPress={onHealth}/>
   <RouteButton label="Back to Home" onPress={onHome}/>
  </View>
 </View>;
}

export function CooldownNotice({remainingMs}:{remainingMs:number}){
 if(remainingMs<=0)return null;
 return <View style={styles.notice} testID="x-cooldown-notice">
  <Text style={styles.noticeText}>X is taking a break · {formatCooldown(remainingMs)}</Text>
 </View>;
}
const styles=StyleSheet.create({
 overlay:{...StyleSheet.absoluteFill,backgroundColor:blue.night,justifyContent:'center',alignItems:'center',padding:16,zIndex:999},
 card:{width:'100%',maxWidth:330,backgroundColor:blue.paper,borderWidth:2,borderColor:blue.paperBorder,borderRadius:14,padding:16,alignItems:'center',gap:9},
 portrait:{width:78,height:78,backgroundColor:blue.tile,borderWidth:2,borderColor:blue.gold,borderRadius:12,alignItems:'center',justifyContent:'center'},
 art:{width:68,height:68},
 title:{fontSize:23,fontWeight:'800',color:blue.ink},
 copy:{fontSize:13,lineHeight:18,color:blue.secondary,textAlign:'center'},
 timer:{fontSize:38,lineHeight:44,fontVariant:['tabular-nums'],fontWeight:'800',color:blue.ember},
 meta:{fontSize:12,color:blue.secondary},
 divider:{alignSelf:'stretch',height:1,backgroundColor:blue.paperBorder},
 action:{width:'100%',minHeight:44,alignItems:'center',justifyContent:'center',padding:8},
 notice:{backgroundColor:blue.violet,borderBottomWidth:1,borderColor:blue.tileBorder,paddingHorizontal:12,paddingVertical:7},
 noticeText:{color:blue.cream,fontSize:12,fontWeight:'700',textAlign:'center'}
});
