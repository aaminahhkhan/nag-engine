import {useRef,useState,type ComponentRef} from 'react';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import type {HomeQuestGlyphId} from './HomeQuestGlyph';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import FocusedSectionTabs from './FocusedSectionTabs';
import {Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {searchHelpDestinations} from '@foundation/core';
import type {SettingsSection} from './ProfileSettingsModal';
import {blueHourHome as blue} from '../theme/blueHourHome';

export type HelpDestination = 'agenda'|'chat'|'gift'|'shop'|'room'|'starter'|'cards'|'focus-earn'|'progress'|'promises'|'medications'|'care'|'protected'|'achievements'|'memory'|'privacy'|'prayer-history'|'written-memories';
type Topic='plan'|'study'|'x'|'settings';
const settingsDestinations={settings:'profile','settings-calendar':'calendar','settings-reminders':'reminders','settings-categories':'categories','settings-checkins':'checkins','settings-ai':'localAI'} as const satisfies Record<string,SettingsSection>;
type HelpSettingsDestination=keyof typeof settingsDestinations;
type GuideAction={label:string;description:string;route:HelpDestination|HelpSettingsDestination;keywords?:readonly string[]};
function isSettingsDestination(route:GuideAction['route']):route is HelpSettingsDestination{return Object.prototype.hasOwnProperty.call(settingsDestinations,route);}
type Guide={title:string;intro:string;actions:readonly GuideAction[];note?:string};
const topics:readonly {id:Topic;label:string}[]=[
 {id:'plan',label:'Daily life'},{id:'study',label:'Study'},{id:'x',label:'X & room'},{id:'settings',label:'Settings'},
];
const guides:Record<Topic,Guide>={
 plan:{title:'Make room for today',intro:'Pick one place to start. Plans are yours to review and change.',actions:[
  {label:'Agenda',description:'Today, routines, upcoming tasks and the timeline.',route:'agenda',keywords:['calendar','schedule','check off','task list','repeat','routine','timeline','upcoming','overdue','move task','reschedule']},
  {label:'First plan',description:'Set up a task, routine, goal or protected time at your own pace.',route:'starter',keywords:['getting started','onboarding','new task','first goal','first routine']},
  {label:'Protected time',description:'Keep appointments, sleep and rest clear of study plans.',route:'protected',keywords:['appointment','university','class','tuition','travel','busy time','sleep','break','rest','fixed commitment']},
  {label:'Water & sleep log',description:'Record actual water, sleep or meals, or review your private 7-day history.',route:'care',keywords:['hydration','drink water','meal','food','sleep','care history']},
  {label:'Health reminders',description:'Set your own medication and supplement reminders. No inferred doses.',route:'medications',keywords:['medicine','meds','pills','tablet','supplement','dose','health alert']},
  {label:'Prayer history',description:'Review the prayer status you actually saved, by date. Missing records are not missed prayers.',route:'prayer-history',keywords:['salah','namaz','prayer records','past prayers','prayer history'] },
 ],note:'A free moment can be a break. X offers ideas; you decide what to do.'},
 study:{title:'Study in your own rhythm',intro:'Keep the next step visible, rather than cramming everything into today.',actions:[
  {label:'Study & project cards',description:'Exams, deadlines, chapters, local study timers, recall and file clues.',route:'cards',keywords:['exam date','deadline','chapter','syllabus','flashcards','quiz','revision','recall','learning','roadmap','project evidence','file review','folder','student test','lesson notes']},
  {label:'Focus sessions',description:'Optional Focus & earn: check in halfway, then explicitly claim XP and Coins. Separate from local study timers.',route:'focus-earn',keywords:['timer','focus reward','earn coins','focus xp']},
  {label:'Progress journal',description:'Review saved tasks, study time and Coins by date.',route:'progress',keywords:['history','journal','coin history','study minutes','xp history','weekly progress','check in history']},
  {label:'Chat with X',description:'Ask for a study plan or a chapter idea; review any proposed changes.',route:'chat',keywords:['message','conversation','ask x','quick actions','free time','study plan','morning check in','evening review','talk']},
 ],note:'File clues are chosen by you. They do not prove task completion or award Coins.'},
 x:{title:'Spend a moment with X',intro:'There’s more here than a to-do list. Explore at your own pace.',actions:[
  {label:'Chat with X',description:'Talk, plan, check in or choose a short game.',route:'chat',keywords:['message','conversation','ask x','quick actions','free time','study plan','morning check in','evening review','talk']},
  {label:'X’s room',description:'Visit the room, interact with objects and discover keepsakes.',route:'room',keywords:['desk','drawer','cupboard','tea','biscuits','lamp','plant','paper plane','airplane','paper stars','rain','puzzle','hide and seek','nap','singing','dance']},
  {label:'Promises',description:'Review commitments and how they were kept.',route:'promises',keywords:['vow','trust','commitment','kept promise']},
  {label:'Daily Gift',description:'One gift per day; skipping does not reset your place.',route:'gift',keywords:['streak gift','daily reward','photo fragment','gift note']},
  {label:'Shop',description:'Browse with earned virtual Coins; confirm before spending.',route:'shop',keywords:['coins','buy','outfits','clothes','wardrobe','theme','furniture','cosmetic']},
  {label:'Achievements',description:'Look through earned milestones and your own photo proof shelf.',route:'achievements',keywords:['milestone','proof','certificate','keepsakes','awards']},
  {label:'Written memories',description:'Keep a private written note, even without a photo. Nothing is awarded.',route:'written-memories',keywords:['private written notes','personal wins','written achievement','note shelf','memory without photo']},
 ],note:'Some room moments and items unlock over time. The item tells you its condition.'},
 settings:{title:'Keep LifeQuest yours',intro:'Choose what X remembers and when reminders are allowed.',actions:[
  {label:'Settings',description:'Your display name, how X addresses you, and account controls.',route:'settings',keywords:['profile','display name','account settings','address preference']},
  {label:'X reminders & quiet hours',description:'Open your saved reminder switch, tone, quiet times and phone delivery status.',route:'settings-reminders',keywords:['phone alerts','phone notifications','notification permission','reminder intensity','quiet hours','mute X','reminder settings']},
  {label:'Phone alert categories',description:'Choose which types of phone alerts this device may receive.',route:'settings-categories',keywords:['alert categories','notification categories','task alerts','study alerts','prayer alerts','medication alerts','device alerts']},
  {label:'Prayer & calendar settings',description:'Review the profile time zone, prayer tracking and location.',route:'settings-calendar',keywords:['timezone','time zone','location','prayer settings','prayer location','calendar zone']},
  {label:'Daily check-in settings',description:'Choose optional morning and evening in-app check-in times.',route:'settings-checkins',keywords:['check-in time','morning check-in','evening review','daily review','checkin schedule']},
  {label:'Optional local AI',description:'Review device-only Ollama settings and explicit connection checks.',route:'settings-ai',keywords:['local ai','ollama','ai model','local model','ai settings'] },
  {label:'X’s memory',description:'See and edit saved notes; cloud sync is optional.',route:'memory',keywords:['remember','forget','facts','personal notes','cloud sync','private memory']},
  {label:'Your data & privacy',description:'Review export choices or account deletion controls.',route:'privacy',keywords:['delete account','export data','download data','privacy','remove account','backup']},
 ],note:Platform.OS==='web'?'This browser build does not send phone reminders. Installed-app reminders also need the phone’s notification permission.':'Phone notifications need permission, reminders switched on and a scheduled time. You can turn reminders off anytime.'},
};

// The visual cue identifies what the real route does, not a new action.
const guideAppearance:Record<GuideAction['route'],{glyph:HomeQuestGlyphId;tone:typeof meaning.plan|typeof meaning.care|typeof meaning.pending|typeof meaning.muted}>={
 agenda:{glyph:'agenda',tone:meaning.plan},starter:{glyph:'plan',tone:meaning.plan},protected:{glyph:'rest',tone:meaning.care},
 care:{glyph:'rest',tone:meaning.care},medications:{glyph:'medications',tone:meaning.pending},cards:{glyph:'cards',tone:meaning.plan},'focus-earn':{glyph:'focus',tone:meaning.pending},
 progress:{glyph:'progress',tone:meaning.pending},chat:{glyph:'chat',tone:meaning.muted},room:{glyph:'x_room',tone:meaning.muted},promises:{glyph:'promises',tone:meaning.care},
 gift:{glyph:'daily_gift',tone:meaning.pending},shop:{glyph:'shop',tone:meaning.pending},achievements:{glyph:'achievements',tone:meaning.pending},
 settings:{glyph:'help',tone:meaning.muted},'settings-reminders':{glyph:'chat',tone:meaning.plan},
 'settings-categories':{glyph:'medications',tone:meaning.care},'settings-calendar':{glyph:'agenda',tone:meaning.pending},
 'settings-checkins':{glyph:'rest',tone:meaning.care},'settings-ai':{glyph:'help',tone:meaning.muted},
 memory:{glyph:'cards',tone:meaning.care},privacy:{glyph:'cards',tone:meaning.plan},
 'prayer-history':{glyph:'progress',tone:meaning.pending},'written-memories':{glyph:'achievements',tone:meaning.care},
};

const searchableGuides=topics.map(topic=>({id:topic.id,label:topic.label,tools:guides[topic.id].actions.map(action=>({...action,hint:action.description}))}));
const PAGE_SIZE=6;

export default function HelpScreen({onHome,onOpen,onSettings}:{
 onHome:()=>void;onOpen:(route:HelpDestination)=>void;onSettings:(section:SettingsSection)=>void;
}){
 const styles=usePaletteStyles(base);
 const [topic,setTopic]=useState<Topic>('plan');
 const guide=guides[topic];
 const [query,setQuery]=useState('');
 const [limit,setLimit]=useState(PAGE_SIZE);
 const resultScroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const searching=query.trim().length>0;
 const results=searching?searchHelpDestinations(searchableGuides,query):[];
 const changeQuery=(value:string)=>{setQuery(value);setLimit(PAGE_SIZE);resultScroll.current?.scrollTo({y:0,animated:false});};
 const open=(action:GuideAction)=>{Keyboard.dismiss();if(isSettingsDestination(action.route))onSettings(settingsDestinations[action.route]);else onOpen(action.route);};
 const renderAction=(action:GuideAction,category?:string)=>{
  const appearance=guideAppearance[action.route];
  return <Pressable key={action.route} accessibilityRole="button" accessibilityLabel={action.label}
   accessibilityHint={category?category+'. '+action.description:action.description} onPress={()=>open(action)}
   style={({pressed})=>[styles.button,{backgroundColor:appearance.tone.surface,borderColor:appearance.tone.border,borderBottomColor:appearance.tone.ink},pressed&&styles.pressed]}>
   <QuestArtBadge id={appearance.glyph} tone={appearance.tone} compact inset/>
   <View style={styles.buttonText}>{category&&<Text style={[styles.category,{color:appearance.tone.ink}]}>{category.toUpperCase()}</Text>}<Text style={[styles.buttonLabel,{color:appearance.tone.ink}]}>{action.label}</Text><Text style={[styles.buttonCopy,{color:appearance.tone.ink}]}>{action.description}</Text></View>
   <Text accessible={false} importantForAccessibility="no" style={[styles.chevron,{color:appearance.tone.ink}]}>›</Text>
  </Pressable>;
 };

 return <View style={styles.root} testID="lifequest-help">
  <BlueHourHeader title="Help" back={{label:'Home',onPress:onHome}}/>
  <View style={styles.banner}><QuestArtBadge id="help" tone={meaning.pending}/><View style={styles.bannerText}><Text style={styles.eyebrow}>LIFEQUEST GUIDE</Text><Text style={styles.subtitle}>Find your next step.</Text></View></View>
  <View style={styles.search}>
   <View style={styles.searchField}>
    <Text accessible={false} importantForAccessibility="no" style={styles.searchGlyph}>⌕</Text>
    <TextInput accessibilityLabel="Find a LifeQuest feature" placeholder="Find a feature…" placeholderTextColor={blue.secondary} value={query}
     onChangeText={changeQuery} maxLength={80} autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={Keyboard.dismiss} style={styles.searchInput}/>
    {query.length>0&&<Pressable accessibilityRole="button" accessibilityLabel="Clear guide search" onPress={()=>changeQuery('')} style={styles.clearSearch}><Text style={styles.clearLabel}>Clear</Text></Pressable>}
   </View>
  </View>
  {searching?<ScrollView ref={resultScroll} key="search" testID="help-search-results" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
   <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>Find your way</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{results.length===0?'No matching feature.':results.length===1?'1 matching feature':results.length+' matching features'}</Text>
    {results.length===0?<View style={styles.note}><Text style={styles.noteCopy}>Try “exam”, “medicine”, “phone alerts” or “paper plane”, or clear the search to browse all four topics.</Text></View>:<View style={styles.links}>{results.slice(0,limit).map(({tool,groupLabel})=>renderAction(tool,groupLabel))}
     {results.length>limit&&<Pressable accessibilityRole="button" accessibilityLabel="Show more guide results" onPress={()=>setLimit(n=>n+PAGE_SIZE)} style={styles.more}><Text style={styles.moreLabel}>Show {Math.min(PAGE_SIZE,results.length-limit)} more ↓</Text></Pressable>}
    </View>}
   </View>
  </ScrollView>:<>
  <FocusedSectionTabs sections={topics} selected={topic} onSelect={setTopic} label="Guide topics"/>
  <ScrollView key={topic} testID={'help-topic-'+topic} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
   <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>{guide.title}</Text>
    <Text style={styles.body}>{guide.intro}</Text>
    <View style={styles.links}>
     {guide.actions.map(action=>renderAction(action))}
    </View>
   </View>
   {!!guide.note&&<View style={styles.note}><Text style={styles.noteLabel}>GOOD TO KNOW</Text><Text style={styles.noteCopy}>{guide.note}</Text></View>}
  </ScrollView></>}
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},
 banner:{paddingHorizontal:14,paddingTop:10,gap:8,flexDirection:'row',alignItems:'center'},bannerText:{flex:1,minWidth:0,gap:2},
 eyebrow:{fontSize:11,letterSpacing:1.2,fontWeight:'800',color:blue.gold},
 subtitle:{fontSize:18,lineHeight:24,fontWeight:'800',color:blue.cream},
 search:{paddingHorizontal:12,paddingTop:10,paddingBottom:4},searchField:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,flexDirection:'row',alignItems:'center',minHeight:46,paddingLeft:10,gap:6},
 searchGlyph:{fontSize:22,fontWeight:'800',color:blue.ink},searchInput:{flex:1,minWidth:0,minHeight:46,color:blue.ink,fontSize:15,paddingVertical:8,paddingRight:8},
 clearSearch:{minHeight:44,minWidth:54,justifyContent:'center',alignItems:'center',paddingHorizontal:7},clearLabel:{color:blue.ink,fontSize:13,fontWeight:'800'},
 category:{fontSize:10,fontWeight:'800',letterSpacing:.6},more:{...buttonArt.tile,minHeight:44,justifyContent:'center',alignItems:'center'},moreLabel:{...buttonArt.label,fontSize:13},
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
 note:{backgroundColor:meaning.care.surface,borderWidth:1,borderColor:meaning.care.border,borderRadius:10,padding:12,gap:4},
 noteLabel:{fontSize:10,letterSpacing:1,fontWeight:'800',color:meaning.care.ink},
 noteCopy:{fontSize:13,lineHeight:19,color:meaning.care.ink},
});
