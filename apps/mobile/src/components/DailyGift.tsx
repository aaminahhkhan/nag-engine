import {useEffect,useState,type Ref,type ComponentRef} from 'react';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { describeDailyGift } from '@foundation/core';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { BlueHourReveal,RewardGlint } from './BlueHourMotion';
import GiftPost, { CoinMark } from './GiftPost';
import GiftPhotoFragments from './GiftPhotoFragments';
import GiftNoteArchive from './GiftNoteArchive';

type Gift = NonNullable<ReturnType<typeof describeDailyGift>>;

const skyline = require('../../assets/home/blue-hour-skyline.png');

export default function DailyGift({ gift, busy, unavailable, confirmed, notice, recipient, onOpen,onOpenGrace,onViewChange,onOpenHistory,historyReady,historyButtonRef }: {
  gift: Gift | null; busy: boolean; unavailable: boolean; confirmed: boolean; notice: string | null;
  recipient: string; onOpen: () => void; onOpenGrace?:()=>void;onViewChange?:()=>void;onOpenHistory?:()=>void;historyReady?:boolean;historyButtonRef?:Ref<ComponentRef<typeof Pressable>>;
}) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);
  const [keepsakes,setKeepsakes]=useState(false);
  const [quietPost,setQuietPost]=useState(false);
  useEffect(()=>{if(!gift?.claimed)setQuietPost(false);},[gift?.claimed,gift?.step]);

  const historyEntry=onOpenHistory?<Pressable ref={historyButtonRef} accessibilityRole="button" accessibilityLabel="View saved gift history"
    disabled={!historyReady} accessibilityState={{disabled:!historyReady}} onPress={onOpenHistory}
    style={({pressed})=>[styles.historyEntry,!historyReady&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.historyEntryText}>View saved gift history ›</Text></Pressable>:null;
  if (!gift) return <View style={styles.empty}>
    {busy && <ActivityIndicator color={blue.gold}/>}
    <Text accessibilityLiveRegion="polite" style={styles.support}>
      {busy ? 'Checking today’s gift…' : 'Today’s gift isn’t available to check right now.'}
    </Text>{historyEntry}
  </View>;

  const claimed = gift.claimed;
  const stepStatus = { collected:'Collected', ready:'Ready', upcoming:'Upcoming' };
  const hasCollection=gift.photoPieces!==undefined||gift.notePages!==undefined;
  const bonus=gift.photoBonus?'A photo piece is tucked inside today’s gift.':gift.noteBonus?'A new page from X is tucked inside today’s gift.':null;
  if(keepsakes&&hasCollection)return <BlueHourReveal enter trigger="keepsakes" style={styles.section} testID="gift-keepsakes-view">
    <View style={styles.collectionHeader}>
      <Text style={styles.collectionKicker}>X’S LITTLE COLLECTION</Text>
      <Text accessibilityRole="header" style={styles.collectionTitle}>Things you kept</Text>
      <Text style={styles.collectionCopy}>Every piece and page you’ve collected stays here, even if you miss a day.</Text>
      <Pressable accessibilityRole="button" onPress={()=>{setKeepsakes(false);onViewChange?.();}} style={({pressed})=>[styles.returnPost,pressed&&buttonArt.pressed]}>
        <Text style={styles.returnPostText}>← Back to today’s post</Text>
      </Pressable>
    </View>
    {gift.photoPieces!==undefined&&<GiftPhotoFragments pieces={gift.photoPieces} nextBonus={gift.photoBonus}/>}
    {gift.notePages!==undefined&&<GiftNoteArchive pages={gift.notePages} nextBonus={gift.noteBonus}/>}
  </BlueHourReveal>;

  return <View testID="daily-gift-view" style={styles.section}>
    <View style={styles.hero}>
      <Image source={skyline} resizeMode="cover" style={styles.sky} accessible={false} />
      <View style={styles.postHeader}>
        <Text accessibilityRole="header" style={styles.headline}>Today’s post</Text>
        <Text style={styles.badge}>{gift.step} / {gift.slots.length}</Text>
      </View>
      <GiftPost key={gift.step} claimed={claimed} confirmed={confirmed} name={recipient} coins={gift.coins} step={gift.step}/>
      {!!bonus&&<View style={styles.bonus}><Text style={styles.bonusText}>{bonus}</Text></View>}
      {!claimed ? <Pressable accessibilityRole="button" accessibilityLabel={`Open gift · ${gift.coins} Coins`}
        accessibilityState={{disabled:busy||unavailable,busy}} disabled={busy||unavailable} onPress={onOpen}
        style={({pressed})=>[styles.open, (busy||unavailable)&&styles.disabled, pressed&&buttonArt.pressed]}>
        {busy && <ActivityIndicator color={blue.cream} size="small"/>}
        {!busy && <CoinMark/>}
        <Text style={styles.openText}>{busy ? 'Checking gift…' : `Open gift  ·  ${gift.coins} Coins`}</Text>
      </Pressable> : <View style={styles.claimedBanner}><Text accessibilityLiveRegion="polite" style={styles.claimed}>Today’s gift is collected.</Text></View>}
    </View>

    {confirmed && !quietPost && notice ? <RewardGlint label={notice}/> : !!notice && <Text accessibilityLiveRegion="polite" style={styles.support}>{notice}</Text>}

    {gift.step===3&&<View style={styles.trail}>
      <Text style={styles.trailTitle}>A little grace from X</Text><Text style={styles.trailTip}>The third gift includes a free grace pass once per week when you don't already have one. Your earned Coins, actual streak and Trust are unchanged.</Text>
      {onOpenGrace&&<Pressable accessibilityRole="button" onPress={onOpenGrace} style={styles.graceButton}><Text style={buttonArt.label}>Open streak grace</Text></Pressable>}
    </View>}
    {hasCollection&&<Pressable accessibilityRole="button" accessibilityLabel="Open keepsakes" accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>{if(claimed)setQuietPost(true);setKeepsakes(true);onViewChange?.();}} style={({pressed})=>[styles.collectionTile,busy&&styles.disabled,pressed&&buttonArt.pressed]}>
      <View style={styles.collectionBadge} accessible={false}><Text style={styles.collectionBadgeText}>✧</Text></View>
      <View style={styles.collectionText}>
        <Text style={styles.collectionTileTitle}>Keepsakes</Text>
        <Text style={styles.collectionTileCopy}>{[gift.photoPieces!==undefined?gift.photoPieces+'/3 photo pieces':null,gift.notePages!==undefined?gift.notePages+'/5 pages':null].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text accessible={false} style={styles.collectionArrow}>›</Text>
    </Pressable>}
    <View style={styles.trail}>
      <View style={styles.trailHead}>
        <Text accessibilityRole="header" style={styles.trailTitle}>Gift trail</Text>
        <Text style={styles.trailCount}>{gift.slots.filter(slot=>slot.status==='collected').length} of {gift.slots.length} this cycle</Text>
      </View>
      <View style={styles.steps} testID="daily-gift-trail">
        {gift.slots.map(slot=><View key={slot.step} accessible
          accessibilityLabel={`Gift ${slot.step}: ${slot.coins} Coins, ${stepStatus[slot.status]}`} style={styles.step}>
          <View style={[styles.stamp,slot.status==='collected'&&styles.stampDone,slot.status==='ready'&&styles.stampReady]}>
            <Text style={[styles.stampText,slot.status==='ready'&&styles.stampCurrent]}>{slot.status==='collected'?'✓':slot.step}</Text>
          </View>
          <Text style={styles.stampCoins}>{slot.coins}c</Text>
        </View>)}
      </View>
      <Text style={styles.trailTip}>{claimed ? `Up next: gift ${gift.nextStep}. One gift per day.` : 'Miss a day? Your place is saved.'}</Text>
      {historyEntry}
    </View>
  </View>;
}

const styles=StyleSheet.create({
  section:{gap:11},
  hero:{position:'relative',overflow:'hidden',alignItems:'center',gap:11,paddingHorizontal:14,paddingTop:13,paddingBottom:16,
    backgroundColor:'#302744',borderWidth:1,borderColor:blue.tileBorder,borderRadius:12},
  sky:{position:'absolute',width:'100%',height:145,left:0,top:16,opacity:.38},
  badge:{color:blue.gold,backgroundColor:blue.shadow,borderColor:blue.tileBorder,borderWidth:1,borderRadius:4,
    fontSize:11,letterSpacing:1.75,fontWeight:'800',paddingHorizontal:9,paddingVertical:4},
  postHeader:{alignSelf:'stretch',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  headline:{color:blue.cream,fontSize:22,lineHeight:28,fontWeight:'800',flexShrink:1},
  open:{...buttonArt.primary,minHeight:48,gap:7,alignSelf:'stretch',flexDirection:'row',alignItems:'center',
    justifyContent:'center',paddingHorizontal:10,paddingVertical:7,marginTop:3},
  openText:{...buttonArt.label,fontSize:15,textAlign:'center',flexShrink:1},
  disabled:{opacity:.58},
  bonus:{alignSelf:'stretch',backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderWidth:1,borderRadius:6,padding:8},
  bonusText:{color:semantic.prayer.ink,fontSize:12,lineHeight:17,fontWeight:'700',textAlign:'center'},
  claimedBanner:{alignSelf:'stretch',backgroundColor:semantic.done.surface,borderColor:semantic.done.border,borderWidth:1,borderRadius:6,padding:8},
  claimed:{color:semantic.done.ink,fontSize:13,lineHeight:19,textAlign:'center',fontWeight:'800'},
  collectionTile:{flexDirection:'row',alignItems:'center',gap:10,minHeight:64,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderBottomWidth:3,borderBottomColor:semantic.plan.ink,borderRadius:10,paddingHorizontal:12,paddingVertical:8},
  collectionBadge:{width:36,height:36,borderRadius:7,backgroundColor:blue.paper,borderColor:semantic.plan.border,borderWidth:1,alignItems:'center',justifyContent:'center'},
  collectionBadgeText:{color:semantic.plan.ink,fontSize:24,lineHeight:27,fontWeight:'800'},collectionText:{flex:1,minWidth:0},collectionTileTitle:{color:semantic.plan.ink,fontSize:16,fontWeight:'800'},collectionTileCopy:{color:semantic.plan.ink,fontSize:12,lineHeight:17},collectionArrow:{color:semantic.plan.ink,fontSize:27,fontWeight:'700'},
  collectionHeader:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:12,padding:13,gap:6},
  collectionKicker:{color:semantic.plan.ink,fontSize:10,letterSpacing:1.3,fontWeight:'800'},collectionTitle:{color:semantic.plan.ink,fontSize:23,lineHeight:29,fontWeight:'800'},collectionCopy:{color:semantic.plan.ink,fontSize:13,lineHeight:19},
  returnPost:{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',marginTop:4},returnPostText:{...buttonArt.label,fontSize:13},
  historyEntry:{...buttonArt.tile,minHeight:44,alignSelf:'stretch',justifyContent:'center',alignItems:'center',padding:7},
  historyEntryText:{...buttonArt.label,fontSize:13,textAlign:'center'},
  support:{color:blue.cream,lineHeight:21},
  empty:{minHeight:123,gap:10,alignItems:'center',justifyContent:'center',padding:16},
  trail:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:8},
  trailHead:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:4},
  trailTitle:{color:blue.ink,fontSize:17,fontWeight:'800'},
  trailCount:{color:blue.secondary,fontSize:12,fontWeight:'700'},
  steps:{flexDirection:'row',justifyContent:'space-between',gap:3},
  step:{flex:1,minWidth:0,gap:4,alignItems:'center'},
  stamp:{width:'100%',maxWidth:37,minHeight:28,borderWidth:1,borderBottomWidth:2,borderColor:blue.paperBorder,borderRadius:4,
    alignItems:'center',justifyContent:'center',backgroundColor:'#efe2c9'},
  stampDone:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},
  stampReady:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border,borderBottomColor:semantic.prayer.ink},
  stampText:{color:blue.ink,fontSize:13,fontWeight:'800'},
  stampCurrent:{color:semantic.prayer.ink},
  stampCoins:{color:blue.secondary,fontSize:11,fontWeight:'700'},
  graceButton:{...buttonArt.tile,minHeight:44,justifyContent:'center',alignItems:'center'},
  trailTip:{color:blue.secondary,lineHeight:18,fontSize:12},
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
