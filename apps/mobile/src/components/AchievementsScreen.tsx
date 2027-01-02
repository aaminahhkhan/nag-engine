import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {achievementDefs,type RewardAction,type RewardsState} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import type {UserStateData} from '../lib/useLifeQuestData';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import AchievementProofShelf from './AchievementProofShelf';
import PlayerThemeShelf from './PlayerThemeShelf';
import PlayerIconSkinShelf from './PlayerIconSkinShelf';
import PlayerTitleShelf from './PlayerTitleShelf';
import PlayerCharacterShelf from './PlayerCharacterShelf';
import PlayerCompanionShelf from './PlayerCompanionShelf';
import {RewardGlint} from './BlueHourMotion';
import type {RewardsPage} from './RewardsScreen';

export type AchievementSection='milestones'|'memories'|'styles';
export type AchievementStyle='themes'|'icons'|'titles'|'character'|'companions';
export type AchievementEntry={section:AchievementSection;style?:AchievementStyle};
export type AchievementLeaveGuard=(next:()=>void)=>boolean;
const sections=[{id:'milestones',label:'Milestones'},{id:'memories',label:'My memories'},{id:'styles',label:'My styles'}] as const;
const styleSections=[{id:'themes',label:'Themes'},{id:'icons',label:'Home icons',accessibleLabel:'Home icons'},{id:'titles',label:'Titles'},{id:'character',label:'Character'},{id:'companions',label:'Companions'}] as const;
const nav=[{id:'shop',label:'Shop'},{id:'gift',label:'Daily gift'},{id:'room',label:'X’s room'},{id:'achievements',label:'Achievements'}] as const;

export default function AchievementsScreen({owner,state,playerState,busy,error,notice,celebrate,onRefresh,onClaim,onWalletChanged,onHome,backLabel,onPage,onFocusEarn,entry,registerLeave}:{
 owner:string;state:RewardsState|null;playerState:UserStateData|null;busy:boolean;error:string;notice:string|null;celebrate:boolean;
 onRefresh:()=>void;onClaim:(action:RewardAction,item:string)=>void;onWalletChanged:()=>void;onHome:()=>void;backLabel:string;onPage:(page:RewardsPage)=>void;onFocusEarn?:()=>void;
 entry?:AchievementEntry;registerLeave?:(guard:AchievementLeaveGuard|null)=>void;
}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(buttonArt);
 const [section,setSection]=useState<AchievementSection>(entry?.section??'milestones');
 const [style,setStyle]=useState<AchievementStyle>(entry?.style??'themes');
 const [styleBusy,setStyleBusy]=useState(false);
 const [memoryBusy,setMemoryBusy]=useState(false);
 const memoryLeave=useRef<AchievementLeaveGuard|null>(null);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const styleLock=useRef(false),memoryLock=useRef(false);
 const updateStyleBusy=useCallback((value:boolean)=>{styleLock.current=value;setStyleBusy(value);},[]);
 const updateMemoryBusy=useCallback((value:boolean)=>{memoryLock.current=value;setMemoryBusy(value);},[]);
 const registerMemoryLeave=useCallback((guard:AchievementLeaveGuard|null)=>{memoryLeave.current=guard;},[]);
 const busyRef=useRef(false);busyRef.current=busy&&!!state;
 const guard=useCallback((next:()=>void)=>{
  if(busyRef.current||styleLock.current||memoryLock.current)return true;
  return memoryLeave.current?.(next)??false;
 },[]);
 useLayoutEffect(()=>{registerLeave?.(guard);return()=>registerLeave?.(null);},[registerLeave,guard]);
 function changeSection(next:AchievementSection){if(next===section)return;if(!guard(()=>setSection(next)))setSection(next);}
 function changeStyle(next:AchievementStyle){if(next!==style&&!busyRef.current&&!styleLock.current)setStyle(next);}
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onHome();return true;});return()=>sub.remove();},[onHome]);
 useLayoutEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[section,style]);
 const actionable=!(styleBusy||memoryBusy||(busy&&!!state));
 const button=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{disabled}} onPress={onPress} style={({pressed})=>[s.button,primary&&art.primary,disabled&&s.disabled,pressed&&art.pressed]}><Text style={[art.label,s.buttonText]}>{label}</Text></Pressable>;
 const milestoneStatus=(item:(typeof achievementDefs)[number])=>{
   if(!state)return {claimed:false,ready:false,progress:0,detail:item.detail};
   const claimed=state.claimed.includes(item.id);
   const focus=state.earning_model==='focus';
   const eligible=focus&&item.id==='first_steps'?!!state.first_steps_ready:focus&&item.id==='showed_up'?!!state.showed_up_ready:state[item.metric]>=item.target;
   const count=focus&&item.id==='first_steps'?(state.focus_sessions??0):focus&&item.id==='showed_up'?(state.focus_days??0):state[item.metric];
   const progress=claimed||eligible?item.target:Math.min(item.target,count);
   const detail=focus&&item.id==='first_steps'?'Claim three focus sessions.':focus&&item.id==='showed_up'?'Claim focus rewards on five different UTC dates.':item.detail;
   return {claimed,ready:!claimed&&progress>=item.target,progress,detail};
 };
 const readyCount=state?achievementDefs.filter(item=>milestoneStatus(item).ready).length:0;
 const styleProps={owner,state:playerState,onChanged:onWalletChanged,onBusyChange:updateStyleBusy};
 return <View style={s.root} testID="rewards-screen">
   <BlueHourHeader title="Achievements" back={{label:backLabel,onPress:onHome,disabled:!actionable}} />
   <View style={s.walletRow}>
    <Text style={s.eyebrow}>YOUR JOURNEY</Text>
    <Text style={s.wallet}>{state?state.coins+' Coins · Lv. '+state.level:'Balance unavailable'}</Text>
   </View>
   <View style={s.gameNav}>{nav.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{selected:item.id==='achievements',disabled:!actionable}} disabled={!actionable} onPress={()=>{if(item.id!=='achievements')onPage(item.id);}} style={({pressed})=>[s.navButton,item.id==='achievements'&&art.selected,!actionable&&s.disabled,pressed&&art.pressed]}><Text style={[art.label,s.navText]}>{item.label}</Text></Pressable>)}</View>
   <FocusedSectionTabs sections={sections} selected={section} label="Achievement sections" onSelect={changeSection} disabled={!actionable}/>
   {section==='memories'?<AchievementProofShelf key={owner} owner={owner} registerLeave={registerMemoryLeave} onBusyChange={updateMemoryBusy}/>:<ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {section==='milestones'?<>
    <View style={s.intro}>
     <Text accessibilityRole="header" style={s.heading}>Earned milestones</Text>
     <Text style={s.introCopy}>At your own pace. Taking a day off won’t erase your progress.</Text>
     {state&&<View style={s.stats}>
       <View style={s.stat}><Text style={s.statNumber}>{state.claimed.length}/{achievementDefs.length}</Text><Text style={s.statLabel}>Claimed</Text></View>
       <View style={s.stat}><Text style={s.statNumber}>{readyCount}</Text><Text style={s.statLabel}>Ready to claim</Text></View>
     </View>}
     {onFocusEarn&&button('Focus & earn',onFocusEarn,!actionable)}
    </View>
    {!!error&&<View style={s.card}><Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>{button('Try again',onRefresh,busy)}</View>}
    {!state&&busy&&<Text style={s.introCopy}>Loading rewards…</Text>}
    {notice&&!error&&(celebrate?<RewardGlint label={notice}/>:<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>)}
    {state&&achievementDefs.map(item=>{
      const {claimed,ready,progress,detail}=milestoneStatus(item);
      return <View key={item.id} style={s.card} testID={'achievement-milestone-'+item.id}>
       <View style={s.milestoneHeader}><Text style={s.cardTitle}>{item.name}</Text><Text style={s.badge}>{claimed?'Claimed':ready?'Ready':item.coins+' Coins'}</Text></View>
       <Text style={s.copy}>{detail} {progress}/{item.target}</Text>
       <View style={s.track} accessibilityLabel={progress+' of '+item.target}><View style={[s.bar,{width:`${100*progress/item.target}%`}]}/></View>
       {button(claimed?'Claimed':`Claim ${item.name} · ${item.coins} Coins`,()=>onClaim('claim',item.id),busy||claimed||!ready,ready)}
      </View>;
    })}
   </>:<>
    <View style={s.intro}><Text accessibilityRole="header" style={s.heading}>Make it yours</Text><Text style={s.introCopy}>Collected looks, earned titles and companions. Choose what appears in your app.</Text></View>
    <FocusedSectionTabs sections={styleSections} selected={style} label="Style categories" onSelect={changeStyle} disabled={!actionable} wrap/>
    {style==='themes'?<PlayerThemeShelf {...styleProps} onShop={()=>onPage('shop')}/>
    :style==='icons'?<PlayerIconSkinShelf {...styleProps} onShop={()=>onPage('shop')}/>
    :style==='titles'?<PlayerTitleShelf {...styleProps}/>
    :style==='character'?<PlayerCharacterShelf {...styleProps}/>:<PlayerCompanionShelf {...styleProps}/>}
   </>}
   </ScrollView>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},
 walletRow:{paddingHorizontal:14,paddingTop:8,paddingBottom:4,flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:4},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:blue.gold},wallet:{fontSize:13,fontWeight:'800',color:blue.gold},
 gameNav:{flexDirection:'row',gap:4,paddingHorizontal:9,paddingVertical:4},navButton:{...buttonArt.tile,flex:1,minWidth:0,minHeight:44,justifyContent:'center',alignItems:'center',padding:3},navText:{fontSize:11,textAlign:'center',lineHeight:15},
 scroll:{flex:1,minHeight:0},content:{padding:12,gap:10,paddingBottom:28},intro:{gap:7,paddingVertical:4},
 heading:{fontSize:22,color:blue.cream,fontWeight:'800'},introCopy:{color:blue.cream,fontSize:14,lineHeight:20},
 stats:{flexDirection:'row',gap:8},stat:{flex:1,backgroundColor:blue.tile,borderRadius:8,borderWidth:1,borderColor:blue.tileBorder,padding:11,gap:3},
 statNumber:{color:blue.gold,fontWeight:'800',fontSize:22},statLabel:{color:blue.cream,fontSize:12},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:13,gap:8},milestoneHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
 cardTitle:{color:blue.ink,fontSize:17,fontWeight:'800',flex:1},badge:{color:blue.secondary,fontSize:12,fontWeight:'700'},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 track:{backgroundColor:blue.paperBorder,height:8,borderRadius:4,overflow:'hidden'},bar:{backgroundColor:blue.violet,height:8},
 button:{...buttonArt.tile,minHeight:44,paddingHorizontal:10,justifyContent:'center',alignItems:'center'},buttonText:{fontSize:14,textAlign:'center'},disabled:{opacity:.55},
 error:{color:blue.ember,fontSize:13,lineHeight:18},notice:{backgroundColor:blue.paper,padding:9,borderRadius:8,color:blue.ink,lineHeight:20},
});
