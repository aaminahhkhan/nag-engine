import {useEffect} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {equippedPlayerCharacter,equippedPlayerTitle,equippedPlayerCompanion,getTrustTier,levelProgress,validPlayerProgressState,playerTitles,type ProgressionRules} from '@foundation/core';
import type {UserStateData} from '../lib/useLifeQuestData';
import BlueHourHeader from './BlueHourHeader';
import PlayerCharacterArt from './PlayerCharacterArt';
import PlayerCompanionArt from './PlayerCompanionArt';
import QuestArtBadge from './QuestArtBadge';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={name:string;state:UserStateData|null;rules:ProgressionRules|null;ready:boolean;refreshing:boolean;onBack:()=>void;onRefresh:()=>void;onFocus:()=>void;onJournal:(view:'overview'|'coins')=>void};
export default function PlayerProfileScreen({name,state,rules,ready,refreshing,onBack,onRefresh,onFocus,onJournal}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const saved=ready&&validPlayerProgressState(state)?state:null, progress=saved?levelProgress(saved.xp_total,saved.level,rules?.base):null;
 const reached=saved?.title_level_reached,nextTitle=typeof reached==='number'&&Number.isSafeInteger(reached)&&reached>=1?playerTitles.find(t=>t.level>reached):undefined;
 const character=saved?equippedPlayerCharacter(saved.equipped_character,reached,saved.player_look_owned):null;
 const title=saved?equippedPlayerTitle(saved.equipped_title,reached):null,companion=saved?equippedPlayerCompanion(saved.equipped_companion,reached):null;
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onBack();return true;});return()=>sub.remove();},[onBack]);
 const action=(label:string,run:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={({pressed})=>[s.action,primary?buttons.primary:buttons.tile,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={s.root} testID="player-profile">
  <BlueHourHeader title="Your journey" back={{label:'Home',onPress:onBack}} action={{label:'Refresh player progress',visibleLabel:'Refresh',onPress:onRefresh,disabled:refreshing}}/>
  <ScrollView contentContainerStyle={s.content}>
   <View style={s.hero}><View style={s.identity}>
    <View style={s.portrait}>{character?<PlayerCharacterArt character={character} scale={3}/>:<QuestArtBadge id="progress" tone={semantic.pending}/>}</View>
    <View style={s.nameWrap}><Text style={s.kicker}>YOUR LIFEQUEST</Text><Text accessibilityRole="header" style={s.name}>{name}</Text>{title&&<Text style={s.title}>{title.name}</Text>}{companion&&<View style={s.companion}><PlayerCompanionArt id={companion.id} scale={1}/><Text style={s.caption}>{companion.name}</Text></View>}</View>
   </View>
   {saved?<><View style={s.levelLine}><Text accessibilityRole="header" style={s.level}>Level {saved.level}</Text><Text style={s.levelXP}>{saved.xp_total} total XP</Text></View>
    {progress?<View testID="player-level-progress">
      <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={'XP toward level '+(progress.level+1)} accessibilityValue={{min:0,max:progress.nextXP-progress.startXP,now:progress.earnedInLevel}}><View style={[s.fill,{width:progress.percent+'%'}]}/></View>
      <View style={s.levelLine}><Text style={s.caption}>{progress.earnedInLevel} / {progress.nextXP-progress.startXP} XP</Text><Text style={s.remaining}>{progress.remainingXP} XP to Level {progress.level+1}</Text></View>
    </View>:<Text testID="player-level-unavailable" style={s.caption}>The next level threshold couldn’t be verified. Your saved level and XP are shown above.</Text>}
    {typeof reached==='number'&&Number.isSafeInteger(reached)&&reached>=1&&<View style={s.milestone}><Text style={s.caption}>Highest earned level: {reached}</Text>{nextTitle&&<Text style={s.milestoneTitle}>Next title: {nextTitle.name} · Level {nextTitle.level}</Text>}</View>}</>:<Text style={s.caption}>Waiting for verified saved progression. No level or balance is assumed.</Text>}
   </View>
   {saved&&<View style={s.metrics}>
     <View style={s.coins}><QuestArtBadge id="coin" tone={semantic.pending} compact inset/><Text accessibilityRole="header" style={s.metricNum}>{saved.coins} Coins</Text><Text style={s.metricCopy}>Saved virtual wallet</Text></View>
     <View style={s.trust}><QuestArtBadge id="promises" tone={semantic.care} compact inset/><Text accessibilityRole="header" style={s.trustNum}>{saved.trust} Trust</Text><Text style={s.trustCopy}>{getTrustTier(saved.trust)} · X relationship</Text></View>
   </View>}
   {saved&&<View style={s.streak}><View style={s.streakCopy}><Text style={s.streakTitle}>Current streak: {saved.streak_current} days</Text><Text style={s.caption}>Best: {saved.streak_best} days. Empty days don't erase earned progress.</Text></View></View>}
   <View style={s.paper}>
    <Text accessibilityRole="header" style={s.paperHeading}>How rewards work</Text>
    {action('Focus & earn',onFocus,true,rules?.focusEnabled===false||!saved)}
    {rules?.earningModel==='focus'?<Text style={s.copy}>Checking a task records what you completed. It doesn’t mint XP or Coins. Earn through eligible focus sessions and claimable gifts or milestones.</Text>:rules?.earningModel==='legacy_capped'?<Text style={s.copy}>The current saved task reward rules apply. Focus earnings are separate, when available. Task checks are self-reported.</Text>:<Text style={s.copy}>Your current reward rules couldn’t be verified. Saved XP and Coins stay separate from your task records.</Text>}
    <Text style={s.copy}>Focus & earn uses server time plus an explicit check-in and claim. A timer isn't proof that you studied.</Text>
    {rules?.focusEnabled===false&&<Text style={s.copy}>Focus earning is turned off in the current rules.</Text>}
    <View style={s.links}>{action('Progress journal',()=>onJournal('overview'),false,!saved)}{action('Coin history',()=>onJournal('coins'),false,!saved)}</View>
   </View>
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,paddingBottom:28,gap:10},
 hero:{padding:14,borderRadius:13,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,gap:10},identity:{flexDirection:'row',alignItems:'center',gap:10},portrait:{minWidth:62,minHeight:68,backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderWidth:1,borderRadius:9,alignItems:'center',justifyContent:'center',padding:5},nameWrap:{flex:1,minWidth:0,gap:3},kicker:{color:semantic.paperLink,fontSize:10,fontWeight:'800',letterSpacing:.7},name:{fontSize:23,lineHeight:29,color:blue.ink,fontWeight:'800'},title:{color:semantic.pending.ink,fontSize:13,fontWeight:'800'},companion:{flexDirection:'row',alignItems:'center',gap:5},levelLine:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:5},level:{fontSize:22,fontWeight:'800',color:blue.ink},levelXP:{fontSize:14,color:blue.secondary,fontWeight:'700'},track:{height:13,borderRadius:7,backgroundColor:semantic.muted.surface,borderWidth:1,borderColor:semantic.muted.border,overflow:'hidden',marginBottom:6},fill:{backgroundColor:semantic.plan.ink,height:'100%',borderRadius:6},caption:{fontSize:12,lineHeight:18,color:blue.secondary},remaining:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},milestone:{padding:8,borderRadius:8,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,gap:3},milestoneTitle:{fontSize:13,fontWeight:'800',color:semantic.pending.ink},metrics:{flexDirection:'row',gap:8},coins:{flex:1,minWidth:0,padding:10,borderRadius:12,borderWidth:1,borderColor:semantic.prayer.border,backgroundColor:semantic.prayer.surface,gap:4},trust:{flex:1,minWidth:0,padding:10,borderRadius:12,borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,gap:4},metricNum:{fontSize:21,fontWeight:'800',color:semantic.prayer.ink},trustNum:{fontSize:21,fontWeight:'800',color:semantic.care.ink},metricCopy:{fontSize:12,lineHeight:17,color:semantic.prayer.ink},trustCopy:{fontSize:12,lineHeight:17,color:semantic.care.ink},streak:{padding:10,borderRadius:10,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},streakCopy:{gap:3},streakTitle:{fontSize:14,fontWeight:'800',color:semantic.plan.ink},paper:{padding:12,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,gap:8},paperHeading:{fontSize:18,fontWeight:'800',color:blue.ink},copy:{color:blue.secondary,fontSize:13,lineHeight:19},action:{minHeight:44,alignItems:'center',justifyContent:'center',padding:7,flexGrow:1},disabled:{opacity:.6},links:{flexDirection:'row',flexWrap:'wrap',gap:6}});
