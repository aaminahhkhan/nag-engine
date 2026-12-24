import {useState} from 'react';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import {Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';

export type HelpDestination = 'agenda'|'chat'|'gift'|'shop'|'room'|'starter'|'cards'|'focus-earn'|'progress'|'promises'|'medications'|'protected'|'achievements'|'memory'|'privacy';
type Topic='plan'|'study'|'x'|'settings';
type GuideAction={label:string;description:string;route:HelpDestination|'settings'};
type Guide={title:string;intro:string;actions:readonly GuideAction[];note?:string};
const topics:readonly {id:Topic;label:string}[]=[
 {id:'plan',label:'Daily life'},{id:'study',label:'Study'},{id:'x',label:'X & room'},{id:'settings',label:'Settings'},
];
const guides:Record<Topic,Guide>={
 plan:{title:'Make room for today',intro:'Pick one place to start. Plans are yours to review and change.',actions:[
  {label:'Agenda',description:'Today, routines, upcoming tasks and the timeline.',route:'agenda'},
  {label:'First plan',description:'Set up a task, routine or goal at your own pace.',route:'starter'},
  {label:'Protected time',description:'Keep appointments, sleep and rest clear of study plans.',route:'protected'},
  {label:'Health reminders',description:'Manage your own medicine or care reminders; no inferred doses.',route:'medications'},
 ],note:'A free moment can be a break. X offers ideas; you decide what to do.'},
 study:{title:'Study in your own rhythm',intro:'Keep the next step visible, rather than cramming everything into today.',actions:[
  {label:'Study & project cards',description:'Exams, deadlines, chapters, roadmaps, recall and file clues.',route:'cards'},
  {label:'Focus sessions',description:'Start a timer and review the finished session before credit.',route:'focus-earn'},
  {label:'Progress journal',description:'Review saved tasks, study time and Coins by date.',route:'progress'},
  {label:'Chat with X',description:'Ask for a study plan or a chapter idea; review any proposed changes.',route:'chat'},
 ],note:'File clues are chosen by you. They do not prove task completion or award Coins.'},
 x:{title:'Spend a moment with X',intro:'There’s more here than a to-do list. Explore at your own pace.',actions:[
  {label:'Chat with X',description:'Talk, plan, check in or choose a short game.',route:'chat'},
  {label:'X’s room',description:'Visit the room, interact with objects and discover keepsakes.',route:'room'},
  {label:'Promises',description:'Review commitments and how they were kept.',route:'promises'},
  {label:'Daily Gift',description:'One gift per day; skipping does not reset your place.',route:'gift'},
  {label:'Shop',description:'Browse with earned virtual Coins; confirm before spending.',route:'shop'},
  {label:'Achievements',description:'Look through earned milestones and your own proof shelf.',route:'achievements'},
 ],note:'Some room moments and items unlock over time. The item tells you its condition.'},
 settings:{title:'Keep LifeQuest yours',intro:'Choose what X remembers and when reminders are allowed.',actions:[
  {label:'Settings',description:'Profile, quiet hours, reminder intensity and optional local AI.',route:'settings'},
  {label:'X’s memory',description:'See and edit saved notes; cloud sync is optional.',route:'memory'},
  {label:'Your data & privacy',description:'Review export choices or account deletion controls.',route:'privacy'},
 ],note:Platform.OS==='web'?'This browser build does not send phone reminders. Installed-app reminders also need the phone’s notification permission.':'Phone notifications need permission, reminders switched on and a scheduled time. You can turn reminders off anytime.'},
};

export default function HelpScreen({onHome,onOpen,onSettings}:{
 onHome:()=>void;onOpen:(route:HelpDestination)=>void;onSettings:()=>void;
}){
 const styles=usePaletteStyles(base);
 const [topic,setTopic]=useState<Topic>('plan');
 const guide=guides[topic];
 return <View style={styles.root} testID="lifequest-help">
  <BlueHourHeader title="Help" back={{label:'Home',onPress:onHome}}/>
  <View style={styles.banner}><Text style={styles.eyebrow}>LIFEQUEST GUIDE</Text><Text style={styles.subtitle}>Find your next step.</Text></View>
  <FocusedSectionTabs sections={topics} selected={topic} onSelect={setTopic} label="Guide topics"/>
  <ScrollView key={topic} testID={'help-topic-'+topic} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
   <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>{guide.title}</Text>
    <Text style={styles.body}>{guide.intro}</Text>
    <View style={styles.links}>
     {guide.actions.map(action=><Pressable key={action.route} accessibilityRole="button" accessibilityLabel={action.label}
      accessibilityHint={action.description} onPress={()=>action.route==='settings'?onSettings():onOpen(action.route)}
      style={({pressed})=>[styles.button,pressed&&styles.pressed]}>
      <View style={styles.buttonText}><Text style={styles.buttonLabel}>{action.label}</Text><Text style={styles.buttonCopy}>{action.description}</Text></View>
      <Text accessible={false} importantForAccessibility="no" style={styles.chevron}>›</Text>
     </Pressable>)}
    </View>
   </View>
   {!!guide.note&&<View style={styles.note}><Text style={styles.noteLabel}>GOOD TO KNOW</Text><Text style={styles.noteCopy}>{guide.note}</Text></View>}
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},
 banner:{paddingHorizontal:14,paddingTop:10,gap:2},
 eyebrow:{fontSize:11,letterSpacing:1.2,fontWeight:'800',color:blue.gold},
 subtitle:{fontSize:18,lineHeight:24,fontWeight:'800',color:blue.cream},
 content:{padding:12,paddingBottom:24,gap:10},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:9},
 heading:{fontSize:19,lineHeight:25,fontWeight:'800',color:blue.ink},
 body:{fontSize:13,lineHeight:19,color:blue.secondary},
 links:{gap:7},
 button:{...buttonArt.tile,flexDirection:'row',alignItems:'center',gap:8,minHeight:56,padding:10},
 buttonText:{flex:1,minWidth:0,gap:2},
 buttonLabel:{...buttonArt.label,fontSize:14,lineHeight:19},
 buttonCopy:{color:blue.cream,fontSize:12,lineHeight:17},
 chevron:{color:blue.gold,fontSize:24,lineHeight:27,fontWeight:'800'},
 pressed:{opacity:.84},
 note:{backgroundColor:blue.tile,borderWidth:1,borderColor:blue.tileBorder,borderRadius:10,padding:12,gap:4},
 noteLabel:{fontSize:10,letterSpacing:1,fontWeight:'800',color:blue.gold},
 noteCopy:{fontSize:13,lineHeight:19,color:blue.cream},
});
