import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { achievementDefs, describeDailyGift, shopItems, type RewardAction, type RoomExitMemory, type RewardsState } from '@foundation/core';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/theme';
import XRoomScene from './XRoomScene';

export type RewardsPage = 'gift' | 'shop' | 'room' | 'achievements';
const titles: Record<RewardsPage, string> = { gift: 'Daily gift', shop: 'Shop', room: 'X’s room', achievements: 'Achievements' };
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

export default function RewardsScreen({ page, onHome, onPage, onChat, onWalletChanged, onPoke, onDismiss, roomSulkEndsAt, onRoomExit, onRoomQuiet, roomNoteKey, roomNoteRecipient, roomExitMemory, roomTrust }: {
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
  roomTrust: number;
}) {
  const [state, setState] = useState<RewardsState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<(typeof shopItems)[number] | null>(null);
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
  useEffect(() => { setPending(null); }, [page]);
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

  const button = (label: string, press: () => void, disabled = busy, key?: string) => (
    <Pressable key={key} accessibilityRole="button" disabled={disabled} onPress={press}
      style={[styles.button,disabled && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></Pressable>
  );

  if (page === 'room') return <XRoomScene state={state} error={error} busy={busy}
    onHome={onHome} onShop={() => onPage('shop')} onChat={onChat}
    onPoke={onPoke} onDismiss={onDismiss} sulkEndsAt={roomSulkEndsAt} onExit={onRoomExit} onQuiet={onRoomQuiet} noteKey={roomNoteKey} noteRecipient={roomNoteRecipient} exitMemory={roomExitMemory} trust={roomTrust}
    onRefresh={() => void apply('view')} onEquip={item => void apply('equip',item)} />;

  return <View style={styles.root}>
    <View style={styles.header}>
      {button('Home', onHome, false)}
      <Text accessibilityRole="header" style={styles.title}>{titles[page]}</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.row}>
        {(Object.keys(titles) as RewardsPage[]).filter(key => key !== page).map(key => button(titles[key], () => onPage(key), false, key))}
      </View>
      {!!error && <><Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>{button('Try again', () => void apply('view'))}</>}
      {!state && busy && <Text style={styles.body}>Loading rewards…</Text>}
      {state && <>
        <Text style={styles.meta}>{state.coins} Coins · Level {state.level}</Text>
        {!!notices[state.outcome] && !error && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notices[state.outcome]}</Text>}
        {page === 'gift' && <View style={styles.card}>
          {gift ? <>
            <Text style={styles.heading}>Gift {gift.step} of 7</Text>
            <Text style={styles.body}>One gift per day. If you miss a day, pick up where you left off.</Text>
            <View style={styles.row}>{gift.slots.map(slot =>
              <View key={slot.step} accessible
                accessibilityLabel={`Gift ${slot.step}: ${slot.coins} Coins, ${slot.status}`}
                style={[styles.day,slot.step===gift.step&&styles.activeDay]}>
                <Text style={styles.meta}>Gift {slot.step}</Text>
                <Text style={styles.heading}>{slot.coins}</Text>
                <Text style={styles.meta}>{slot.status === 'collected' ? 'Collected' : slot.status === 'ready' ? 'Ready' : 'Upcoming'}</Text>
              </View>)}</View>
            {gift.claimed ? <Text accessibilityLiveRegion="polite" style={styles.body}>
              Today’s gift is collected. Next: gift {gift.nextStep}.
            </Text> : button(`Open gift · ${gift.coins} Coins`, () => void apply('gift'))}
          </> : <Text style={styles.error}>Couldn’t check which gift is ready.</Text>}
          {!error && button('Check gift status', () => void apply('view'))}
        </View>}
        {page === 'shop' && <>
          <Text style={styles.body}>Cosmetics use Coins only. XP, level, and trust aren’t for sale.</Text>
          {state.level < 5 && <Text style={styles.notice}>Shop opens at level 5. You can browse now.</Text>}
          {shopItems.map(item => {
            const owned = state.owned.includes(item.id);
            const canBuy = !busy && !owned && state.level >= 5 && state.coins >= item.cost;
            return <View style={styles.card} key={item.id}>
              <Text style={styles.heading}>{item.icon} {item.name}</Text>
              <Text style={styles.body}>{item.detail}</Text>
              {pending?.id === item.id && !owned ? <>
                <Text accessibilityLiveRegion="polite" style={styles.heading}>Buy {item.name} for {item.cost} Coins?</Text>
                <Text style={styles.body}>Only in-app Coins will be spent.</Text>
                {!busy && !canBuy && <Text style={styles.error}>This purchase isn’t available right now.</Text>}
                <View style={styles.row}>{button('Confirm purchase', () => void apply('buy', item.id), !canBuy)}
                  {button('Cancel purchase', () => setPending(null), busy)}</View>
              </> : button(owned ? 'Owned' : `Review ${item.name} · ${item.cost} Coins`,
                () => setPending(item), !canBuy)}
            </View>;
          })}
        </>}
        {page === 'achievements' && <>
          <Text style={styles.body}>Earn milestones from what you actually do. Nothing is lost if you take a day off.</Text>
          {achievementDefs.map(item => {
            const progress = Math.min(item.target,state[item.metric]);
            const claimed = state.claimed.includes(item.id);
            return <View key={item.id} style={styles.card}>
              <Text style={styles.heading}>{item.name}</Text>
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
  root:{flex:1,minHeight:0,backgroundColor:theme.colors.surface},
  header:{flexDirection:'row',alignItems:'center',paddingHorizontal:10,gap:10},
  title:{fontSize:22,color:theme.colors.textPrimary,fontWeight:'700'},
  heading:{fontSize:17,color:theme.colors.textPrimary,fontWeight:'700'},
  meta:{fontSize:13,color:theme.colors.textSecondary,fontWeight:'600'},
  body:{fontSize:15,lineHeight:22,color:theme.colors.textPrimary},
  content:{padding:14,gap:12},
  row:{flexDirection:'row',flexWrap:'wrap',gap:5},
  card:{backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1,borderRadius:14,padding:12,gap:7},
  button:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:9,borderRadius:8,backgroundColor:theme.colors.xpBg},
  buttonText:{color:theme.colors.primary,fontWeight:'700'},
  disabled:{opacity:0.65},
  notice:{backgroundColor:theme.colors.xpBg,padding:9,borderRadius:8,color:theme.colors.primary,lineHeight:21},
  error:{color:theme.colors.errorText},
  day:{padding:6,minWidth:59,borderRadius:8,borderWidth:1,borderColor:theme.colors.border,alignItems:'center'},
  activeDay:{borderColor:theme.colors.primary,backgroundColor:theme.colors.xpBg},
  track:{backgroundColor:theme.colors.border,height:7,borderRadius:6,overflow:'hidden'},
  bar:{backgroundColor:theme.colors.primary,height:7},
});
