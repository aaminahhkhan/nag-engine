import { RewardGlint } from './BlueHourMotion';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { achievementDefs, describeDailyGift, shopItems, paperStarJarItem, type RewardAction, type RoomExitMemory, type RewardsState } from '@foundation/core';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';
import XRoomScene from './XRoomScene';

export type RewardsPage = 'gift' | 'shop' | 'room' | 'achievements';
const blueTabs: RewardsPage[] = ['shop', 'gift', 'room', 'achievements'];
const titles: Record<RewardsPage, string> = { gift: 'Daily gift', shop: 'Shop', room: 'X’s room', achievements: 'Achievements' };
const shopArt = {
  star_jar: require('../../assets/room-props/paper-star-jar.png'),
  lamp: require('../../assets/room-props/lamp-pixel.png'),
  plant: require('../../assets/room-props/plant-pixel.png'),
  books: require('../../assets/room-props/books-pixel.png'),
} as const;

const notices: Record<string, string> = {
  gift_claimed: 'Today’s gift is yours.',
  purchased: 'Added to your room collection.',
  achievement_claimed: 'Claimed. X says: “…not bad.”',
  equipped: 'Room updated.',
  already_claimed: 'Already claimed.',
  already_owned: 'You already own this.',
  not_enough_coins: 'Not enough Coins yet.',
  shop_locked: 'The shop opens at level 5.',
  room_locked: 'X’s room opens after two days.',
  not_owned: 'This item is not in your collection.',
  achievement_locked: 'This achievement is not ready to claim.',
};

export default function RewardsScreen({ page, onHome, onPage, onChat, onWalletChanged, onPoke, onDismiss, roomSulkEndsAt, onRoomExit, onRoomQuiet, roomNoteKey, roomNoteRecipient, roomExitMemory, roomTrust, roomIntensity }: {
  page: RewardsPage;
  onHome: () => void;
  onPage: (page: RewardsPage) => void;
  onChat: () => void;
  onPoke: () => void;
  onDismiss: () => void;
  onWalletChanged: () => void;
  roomSulkEndsAt: number;
  onRoomExit: () => void;
  onRoomQuiet: () => void;
  roomNoteKey: string;
  roomNoteRecipient: string;
  roomExitMemory: RoomExitMemory | null;
  roomTrust: number | null;
  roomIntensity?: number;
}) {
  const [state, setState] = useState<RewardsState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<(typeof shopItems)[number] | typeof paperStarJarItem | null>(null);
  const [jarFirst,setJarFirst]=useState(false);
  const [celebration, setCelebration] = useState<RewardsState['outcome'] | null>(null);
  const nextJar=useRef(false);
  const locked = useRef(false);
  const changed = useRef(onWalletChanged);
  changed.current = onWalletChanged;
  const apply = useCallback(async (action: RewardAction, item?: string) => {
    if (locked.current || !supabase) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const { data, error: rpcError } = await supabase.rpc('x_rewards_action', { p_action: action, p_item: item ?? null });
      if (rpcError || !data) throw new Error('Rewards unavailable');
      const next: RewardsState = data;
      setState(next);
      setCelebration((action === 'gift' && next.outcome === 'gift_claimed') ||
        (action === 'claim' && next.outcome === 'achievement_claimed') ||
        (action === 'buy' && next.outcome === 'purchased') ? next.outcome : null);
      if (action === 'buy' && ['purchased', 'already_owned'].includes(next.outcome)) setPending(null);
      if (['purchased','gift_claimed','achievement_claimed'].includes(next.outcome)) changed.current();
    } catch {
      setError('Rewards couldn’t load or save. No change is shown until it’s confirmed. Try again.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => { void apply('view'); }, [apply]);
  useEffect(() => {
    const jar = page==='shop' && nextJar.current;
    nextJar.current=false;
    setJarFirst(jar);
    setPending(null);
  }, [page]);
  useEffect(() => {
    if (page !== 'gift') return;
    // Refresh after switching back to a tab or foregrounding the installed app.
    // The server remains the authority for the account's gift day.
    const refresh = () => void apply('view');
    const native = AppState.addEventListener('change', next => {
      if (next === 'active') refresh();
    });
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const visible = () => { if (document.visibilityState === 'visible') refresh(); };
      document.addEventListener('visibilitychange', visible);
      return () => { native.remove(); document.removeEventListener('visibilitychange', visible); };
    }
    return () => native.remove();
  }, [apply, page]);
  const gift = page === 'gift' && state ? describeDailyGift(state) : null;
  const pageNotice = state && (page === 'gift' ? ['gift_claimed','already_claimed']
    : page === 'shop' ? ['purchased','already_owned','not_enough_coins','shop_locked']
    : ['achievement_claimed','already_claimed','achievement_locked']).includes(state.outcome) ? notices[state.outcome] : null;

  const celebrate = !!pageNotice && state?.outcome === celebration;

  const button = (label: string, press: () => void, disabled = busy, key?: string, variant?: 'night' | 'primary', visibleLabel = label, selected = false) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={selected ? { selected: true } : undefined}
      disabled={disabled} onPress={press}
      style={({pressed}) => [styles.button, variant && styles[variant], key && styles.tab, selected && buttonArt.selected,
        disabled && styles.disabled, pressed && buttonArt.pressed]}>
      <Text style={[styles.buttonText, key && styles.tabText, variant === 'night' && styles.onNight, selected && buttonArt.selectedLabel]}>{visibleLabel}</Text></Pressable>
  );

  if (page === 'room') return <XRoomScene state={state} error={error} busy={busy}
    onHome={onHome} onShop={highlightJar => {nextJar.current=highlightJar===true;onPage('shop');}} onChat={onChat}
    onPoke={onPoke} onDismiss={onDismiss} sulkEndsAt={roomSulkEndsAt} onExit={onRoomExit} onQuiet={onRoomQuiet} noteKey={roomNoteKey} noteRecipient={roomNoteRecipient} exitMemory={roomExitMemory} trust={roomTrust} intensity={roomIntensity}
    onRefresh={() => void apply('view')} onEquip={item => void apply('equip',item)} />;

  const catalog=state?.star_jar_available ? (jarFirst ? [paperStarJarItem,...shopItems] : [...shopItems,paperStarJarItem]) : shopItems;
  return <View style={[styles.root, styles.blueRoot]}>
    <BlueHourHeader title={titles[page]} back={{label:'Home',onPress:onHome}} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.topRow}>
          <Text style={styles.eyebrow}>{page === 'gift' ? 'GIFT CALENDAR' : page === 'shop' ? 'ROOM GOODS' : 'MILESTONES'}</Text>
          {state && <Text style={styles.wallet}>{state.coins} Coins · Lv. {state.level}</Text>}
        </View>
        <Text style={styles.onNight}>{page === 'gift' ? 'Miss a day? Pick up where you left off.'
          : page === 'shop' ? 'Little things for X’s room.' : 'Earn milestones from what you do. Taking a day off won’t erase progress.'}</Text>
      </View>
      <View style={styles.tabs}>
        {blueTabs
          .map(key => button(titles[key], () => { if (key !== page) onPage(key); },
            false, key, 'night', titles[key], key === page))}
      </View>
      {!!error && <><Text accessibilityLiveRegion="polite" style={[styles.error, styles.onNight]}>{error}</Text>{button('Try again', () => void apply('view'), busy, undefined, 'night')}</>}
      {!state && busy && <Text style={[styles.body, styles.onNight]}>Loading rewards…</Text>}
      {state && <>
        {pageNotice && !error && (celebrate ? <RewardGlint label={pageNotice}/>
          : <Text accessibilityLiveRegion="polite" style={styles.notice}>{pageNotice}</Text>)}
        {page === 'gift' && <><View style={[styles.card, styles.blueCard]}>
          {gift ? <>
            <Text style={styles.heading}>Gift {gift.step} of 7</Text>
            <Text style={styles.body}>One gift per day.</Text>
            <View style={styles.giftGrid}>{gift.slots.map(slot =>
              <View key={slot.step} accessible
                accessibilityLabel={`Gift ${slot.step}: ${slot.coins} Coins, ${slot.status}`}
                style={[styles.day,slot.status === 'ready' && styles.activeDay]}>
                <Text style={[styles.meta, slot.status === 'ready' && styles.onNight]}>Gift {slot.step}</Text>
                <View style={styles.giftAmount}>
                  <View style={styles.coinMark} />
                  <Text style={[styles.heading, slot.status === 'ready' && styles.onNight]}>{slot.coins}</Text>
                </View>
                <Text style={[styles.meta, slot.status === 'ready' && styles.onNight]}>{slot.status === 'collected' ? 'Collected' : slot.status === 'ready' ? 'Ready' : 'Upcoming'}</Text>
              </View>)}</View>
            {gift.claimed ? <Text accessibilityLiveRegion="polite" style={styles.body}>
              Today’s gift is collected. Next: gift {gift.nextStep}.
            </Text> : button(`Open gift · ${gift.coins} Coins`, () => void apply('gift'), busy, undefined, 'primary')}
          </> : <Text style={styles.error}>Couldn’t check which gift is ready.</Text>}
        </View>
          {!error && button('Check gift status', () => void apply('view'), busy, undefined, 'night')}
        </>}
        {page === 'shop' && <>
          {state.level < 5 && <Text style={styles.notice}>Shop opens at level 5. You can browse now.</Text>}
          {catalog.map(item => {
            const owned = state.owned.includes(item.id);
            const canBuy = !busy && !owned && state.level >= 5 && state.coins >= item.cost;
            const equipped = state.equipped === item.id;
            return <View style={[styles.card, styles.blueCard]} key={item.id}>
              <View style={styles.product}>
                <View style={styles.displayBox} accessible={false}>
                  <View style={styles.shelf}/>
                  <Image source={shopArt[item.id]} style={styles.productImage} resizeMode="contain" accessible={false} />
                </View>
                <View style={styles.productCopy}>
                  <Text style={styles.heading}>{item.name}</Text>
                  <Text style={styles.body}>{item.detail}</Text>
                  <View style={styles.productActions}>
                    {owned ? <Text style={styles.owned}>{equipped ? 'Equipped' : 'Owned'}</Text> : <>
                      <Text style={styles.price}>{item.cost} Coins</Text>
                      {state.level < 5 && <Text style={styles.statusChip}>Level 5</Text>}
                      {state.level >= 5 && state.coins < item.cost && <Text style={styles.statusChip}>Need {item.cost-state.coins} more</Text>}
                      {pending?.id !== item.id && button(`Preview ${item.name}`,
                        () => setPending(item), busy, undefined, 'primary', 'Preview')}
                    </>}
                  </View>
                </View>
              </View>
              {pending?.id === item.id && !owned && <View style={styles.review}>
                <Text accessibilityLiveRegion="polite" style={styles.heading}>Buy {item.name} for {item.cost} Coins?</Text>
                <Text style={styles.body}>{state.level < 5 ? 'Purchases unlock at level 5.'
                  : state.coins < item.cost ? `You need ${item.cost - state.coins} more Coins.`
                  : `You’ll have ${state.coins - item.cost} Coins left. ${item.id===paperStarJarItem.id?'The jar goes on the Keepsake shelf.':'Buying it won’t equip it.'}`}</Text>
                <View style={styles.row}>{button('Confirm purchase', () => void apply('buy', item.id), !canBuy, undefined, 'primary')}
                  {button('Cancel purchase', () => setPending(null), busy)}</View>
              </View>}
            </View>;
          })}
          <Text style={styles.onNight}>Coins buy room items only. XP, level, and trust aren’t for sale.</Text>
        </>}
        {page === 'achievements' && <>

          {achievementDefs.map(item => {
            const progress = Math.min(item.target,state[item.metric]);
            const claimed = state.claimed.includes(item.id);
            return <View key={item.id} style={[styles.card, styles.blueCard]}>
              <Text style={styles.achievementHeading}>{item.name}</Text>
              <Text style={styles.body}>{item.detail} {progress}/{item.target}</Text>
              <View style={styles.track} accessibilityLabel={`${progress} of ${item.target}`}>
                <View style={[styles.bar,{width:`${100*progress/item.target}%`}]}/>
              </View>
              {button(claimed ? 'Claimed' : `Claim ${item.name} · ${item.coins} Coins`,
                () => void apply('claim',item.id), busy || claimed || progress<item.target)}
            </View>;
          })}
        </>}
      </>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  blueRoot:{backgroundColor:blue.night},
  tabs:{flexDirection:'row',flexWrap:'wrap',gap:4},
  tab:{ ...buttonArt.tile, paddingHorizontal:6,minWidth:44 },
  tabText:{ ...buttonArt.label, fontSize:12 },
  topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'},
  wallet:{fontSize:14,fontWeight:'800',color:blue.gold},
  hero:{gap:3,paddingVertical:3},
  eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1.2,color:blue.gold},
  onNight:{color:blue.cream,lineHeight:20},
  night:{ ...buttonArt.tile },
  primary:{ ...buttonArt.primary },
  blueCard:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:13},
  product:{flexDirection:'row',alignItems:'flex-start',gap:11},
  displayBox:{width:87,height:87,borderRadius:4,backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,overflow:'hidden'},
  shelf:{position:'absolute',bottom:10,left:0,right:0,height:9,backgroundColor:'#99683f',borderBottomColor:'#643e2d',borderBottomWidth:4},
  productImage:{position:'absolute',width:70,height:63,left:8,bottom:16},
  productCopy:{flex:1,minWidth:0,gap:4},
  productActions:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8},
  owned:{backgroundColor:'#e4d6b7',color:blue.ink,borderRadius:4,fontWeight:'700',paddingHorizontal:9,paddingVertical:4},
  price:{color:blue.ink,fontWeight:'800'},
  statusChip:{color:blue.secondary,backgroundColor:'#efe0ca',borderRadius:5,fontSize:12,fontWeight:'700',paddingHorizontal:6,paddingVertical:3},
  review:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:9,gap:7},
  root:{flex:1,minHeight:0,backgroundColor:theme.colors.surface},
  heading:{fontSize:17,color:blue.ink,fontWeight:'700'},
  achievementHeading:{fontSize:17,color:theme.colors.textPrimary,fontWeight:'700'},
  meta:{fontSize:13,color:theme.colors.textSecondary,fontWeight:'600'},
  body:{fontSize:15,lineHeight:22,color:theme.colors.textPrimary},
  content:{padding:14,gap:12},
  row:{flexDirection:'row',flexWrap:'wrap',gap:5},
  card:{backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1,borderRadius:14,padding:12,gap:7},
  button:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:9 },
  buttonText:{ ...buttonArt.label },
  disabled:{opacity:0.65},
  notice:{backgroundColor:theme.colors.xpBg,padding:9,borderRadius:8,color:theme.colors.primary,lineHeight:21},
  error:{color:theme.colors.errorText},
  day:{padding:6,minWidth:70,flexBasis:'23%',borderRadius:4,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#e4d6b7',alignItems:'center',gap:3},
  coinMark:{width:11,height:11,borderRadius:3,backgroundColor:blue.gold,borderColor:'#8d653d',borderWidth:2},
  giftAmount:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
  giftGrid:{flexDirection:'row',flexWrap:'wrap',gap:5},
  activeDay:{borderColor:blue.tileBorder,backgroundColor:blue.tile},
  track:{backgroundColor:theme.colors.border,height:7,borderRadius:6,overflow:'hidden'},
  bar:{backgroundColor:theme.colors.primary,height:7},
});
