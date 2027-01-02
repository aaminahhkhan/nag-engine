import {usePaletteStyles} from '../theme/PlayerPalette';
import AchievementsScreen,{type AchievementEntry,type AchievementLeaveGuard} from './AchievementsScreen';
import DailyGift from './DailyGift';
import PlayerLookShop from './PlayerLookShop';
import PlayerStyleShop from './PlayerStyleShop';
import type {UserStateData} from '../lib/useLifeQuestData';
import { RewardGlint } from './BlueHourMotion';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import { useCallback, useEffect, useRef, useState,type ComponentRef } from 'react';
import { AppState, BackHandler, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { describeDailyGift, describeCardiganProgress, equippedPlayerCompanion, parseOwnedRewards, shopItems, wardrobeItems, paperStarJarItem, type RewardAction, type RoomExitMemory, type RewardsState, type WardrobeItemId } from '@foundation/core';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';
import XRoomScene from './XRoomScene';
import RoomShopPreview,{roomShopDecor} from './RoomShopPreview';
import {pixelRendering} from '../theme/pixelArt';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import WardrobeTryOn from './WardrobeTryOn';
import StreakGracePanel from './StreakGracePanel';
import WalletHistoryPanel from './WalletHistoryPanel';
import WardrobeProgressCard from './WardrobeProgressCard';
import ShopShelfNavigator,{type ShopShelf} from './ShopShelfNavigator';

export type RewardsPage = 'gift' | 'shop' | 'room' | 'achievements';
const blueTabs: RewardsPage[] = ['shop', 'gift', 'room', 'achievements'];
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

export default function RewardsScreen({ playerState, page, onHome, backLabel='Home', profileZone='UTC', profileReady, onOpenProgress,onFocusEarn, onPage, onChat, onWalletChanged, onPoke, onDismiss, roomSulkEndsAt, onRoomExit, onRoomQuiet, roomNoteKey, roomNoteRecipient, roomExitMemory, roomTrust, roomIntensity,achievementEntry,registerAchievementLeave }: {
  page: RewardsPage;
  playerState: UserStateData|null;
  onHome: () => void;
  backLabel?:string;
  profileZone?:string;profileReady:boolean;onOpenProgress?:()=>void;onFocusEarn?:()=>void;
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
  achievementEntry?:AchievementEntry;registerAchievementLeave?:(guard:AchievementLeaveGuard|null)=>void;
}) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const giftScroll=useRef<ComponentRef<typeof ScrollView>>(null),shopScroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const [shelfOffsets,setShelfOffsets]=useState<Partial<Record<ShopShelf,number>>>({});
  const [shelfNotice,setShelfNotice]=useState('');
  const shelfRefs=useRef<Partial<Record<ShopShelf,ComponentRef<typeof View>|null>>>({});
  const [giftFromRoom,setGiftFromRoom]=useState(false);
  const [giftHistory,setGiftHistory]=useState<{owner:string;zone:string}|null>(null);
  const giftHistoryButton=useRef<ComponentRef<typeof Pressable>>(null),returnGiftHistory=useRef(false);
  const [returnEntry,setReturnEntry]=useState<AchievementEntry|undefined>();
  const [state, setState] = useState<RewardsState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<(typeof shopItems)[number] | typeof paperStarJarItem | null>(null);
  const [pendingOutfit,setPendingOutfit]=useState<(typeof wardrobeItems)[number]|null>(null);
  const previewPanel=usePanelKeyboard(pending?'shop-item-preview':null,()=>{if(!busy)setPending(null);});
  const outfitPhase=pendingOutfit&&state?pendingOutfit.id+':'+String(state.outfit_owned?.includes(pendingOutfit.id))+':'+state.equipped_outfit+':'+String(busy):undefined;
  const outfitPanel=usePanelKeyboard(pendingOutfit?'shop-item-preview':null,()=>{if(!busy)setPendingOutfit(null);},outfitPhase);

  const [jarFirst,setJarFirst]=useState(false);
  const [celebration, setCelebration] = useState<RewardsState['outcome'] | null>(null);
  const nextJar=useRef(false);
  const locked = useRef(false);
  const owner=roomNoteKey.split('/')[0];
  const active=useRef(false);
  useEffect(()=>{active.current=true;setGiftHistory(null);returnGiftHistory.current=false;return()=>{active.current=false;};},[owner]);
  const changed = useRef(onWalletChanged);
  changed.current = onWalletChanged;
  const apply = useCallback(async (action: RewardAction, item?: string) => {
    if (locked.current || !supabase || !active.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const before=await supabase.auth.getSession();
      if(!active.current||before.error||before.data.session?.user.id!==owner)throw Error('Account changed');
      const { data, error: rpcError } = await supabase.rpc('x_rewards_action', { p_action: action, p_item: item ?? null, expected_owner:owner });
      const next=parseOwnedRewards(data,owner);
      if (rpcError || !next) throw new Error('Rewards unavailable');
      const after=await supabase.auth.getSession();
      if(!active.current||after.error||after.data.session?.user.id!==owner)throw Error('Account changed');
      setState(next);
      setCelebration((action === 'gift' && next.outcome === 'gift_claimed') ||
        (action === 'claim' && next.outcome === 'achievement_claimed') ||
        (action === 'buy' && next.outcome === 'purchased') ? next.outcome : null);
      if (action === 'buy' && ['purchased', 'already_owned'].includes(next.outcome)) {setPending(null);setPendingOutfit(null);}
      if (['purchased','gift_claimed','achievement_claimed'].includes(next.outcome)) changed.current();
    } catch {
      if(active.current)setError('Rewards couldn’t load or save. No change is shown until it’s confirmed. Try again.');
    } finally {
      locked.current = false;
      if(active.current)setBusy(false);
    }
  }, [owner]);

  useEffect(() => { void apply('view'); }, [apply]);
  useEffect(() => {
    const jar = page==='shop' && nextJar.current;
    nextJar.current=false;
    setJarFirst(jar);
    setPending(null);setPendingOutfit(null);
    if(page!=='achievements')setReturnEntry(undefined);
    if(page!=='gift'){setGiftHistory(null);returnGiftHistory.current=false;}
    if(page!=='shop'){setShelfOffsets(previous=>Object.keys(previous).length?{}:previous);setShelfNotice('');}
  }, [page]);
  useEffect(() => {
    if (page !== 'gift' && page !== 'room') return;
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
  const gift = (page === 'gift' || page === 'room') && state ? describeDailyGift(state) : null;
  const outfitOwned=state?.outfit_owned??['starter_coat'];
  const equippedOutfit=state?.equipped_outfit??'starter_coat';
  const cardiganProgress=state?describeCardiganProgress(state):null;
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

  const wardrobeAction=(label:string,press:()=>void,disabled=false,primary=false,visibleLabel=label)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={press}
      style={({pressed})=>[primary?buttonArt.primary:buttonArt.tile,styles.wardrobeFooterButton,disabled&&styles.disabled,pressed&&buttonArt.pressed]}>
      <Text style={[styles.buttonText,styles.wardrobeFooterLabel]}>{visibleLabel}</Text>
    </Pressable>;
  const locateShelf=(id:ShopShelf,event:LayoutChangeEvent)=>{
    const y=event.nativeEvent.layout.y;
    if(Number.isFinite(y))setShelfOffsets(previous=>previous[id]===y?previous:{...previous,[id]:y});
  };
  const jumpShelf=(id:ShopShelf)=>{
    const scroll=shopScroll.current,anchor=shelfRefs.current[id];
    if(!scroll||!anchor)return;
    setShelfNotice('');
    // Layout callbacks only establish that shelves exist. Their old y can
    // become stale when preceding catalogue sections hydrate or resize.
    const active=()=>shopScroll.current===scroll&&shelfRefs.current[id]===anchor;
    const fail=()=>{if(active())setShelfNotice('Couldn’t jump to that shelf. Scroll to it or try again.');};
    const go=(y:number)=>{if(!active())return;if(!Number.isFinite(y)){fail();return;}scroll.scrollTo({y:Math.max(0,y),animated:false});};
    if(Platform.OS==='web'){
      const target=anchor as unknown as HTMLElement;
      const viewport=(scroll as unknown as {getScrollableNode?:()=>HTMLElement}).getScrollableNode?.()??scroll as unknown as HTMLElement;
      if(!target.getBoundingClientRect||!viewport.getBoundingClientRect||!Number.isFinite(viewport.scrollTop)){fail();return;}
      go(viewport.scrollTop+target.getBoundingClientRect().top-viewport.getBoundingClientRect().top);
      requestAnimationFrame(()=>{if(active())target.focus?.({preventScroll:true});});
    }else{
      const native=scroll as unknown as {getInnerViewRef?:()=>unknown;getInnerViewNode?:()=>unknown};
      const inner=native.getInnerViewRef?.()??native.getInnerViewNode?.();
      const target=anchor as unknown as {measureLayout?:(relative:unknown,success:(x:number,y:number)=>void,onFail:()=>void)=>void};
      if(!inner||!target.measureLayout){fail();return;}
      target.measureLayout(inner,(_x,y)=>go(y),fail);
    }
  };
  const shelfHeader=(id:ShopShelf,title:string)=><View ref={node=>{shelfRefs.current[id]=node;}} testID={'shop-shelf-'+id}
    onLayout={event=>locateShelf(id,event)} accessible accessibilityRole="header" accessibilityLabel={title} tabIndex={Platform.OS==='web'?-1:undefined}>
    <Text style={styles.wardrobeHeading}>{title}</Text>
  </View>;
  const historyOpen=page==='gift'&&giftHistory?.owner===owner;
  const closeGiftHistory=useCallback(()=>{returnGiftHistory.current=true;setGiftHistory(null);},[]);
  useEffect(()=>{
    if(!historyOpen)return;
    const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{closeGiftHistory();return true;});
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();closeGiftHistory();}};
    if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('keydown',escape);
    return()=>{back?.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('keydown',escape);};
  },[historyOpen,closeGiftHistory]);
  useEffect(()=>{
    if(page!=='gift'||giftHistory||!returnGiftHistory.current)return;
    returnGiftHistory.current=false;
    if(Platform.OS==='web')requestAnimationFrame(()=>{
      (giftHistoryButton.current as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.();
    });
  },[page,giftHistory]);
  if(historyOpen)return <View style={[styles.root,styles.blueRoot]} testID="gift-history-screen">
    <BlueHourHeader title="Daily gift" focusBack back={{label:'Today’s post',onPress:closeGiftHistory}}/>
    <View style={styles.historyStage}>
      {profileReady&&giftHistory?.zone===profileZone?<WalletHistoryPanel key={owner+'|gift|'+profileZone} owner={owner} zone={profileZone} giftHistory initialOpen onClose={closeGiftHistory}/>
        :<View style={styles.card}><Text style={styles.body}>Your profile calendar is changing. Return to today’s post and try again.</Text>{button('Close gift history',closeGiftHistory,false)}</View>}
    </View>
  </View>;
  if (page === 'room') return <XRoomScene state={state} error={error} busy={busy}
    companion={playerState?.user_id === owner
      ? equippedPlayerCompanion(playerState.equipped_companion, playerState.title_level_reached) : null}
    onHome={onHome} onShop={highlightJar => {nextJar.current=highlightJar===true;onPage('shop');}} onChat={onChat}
    onDiscoverGift={gift && !gift.claimed && profileReady && !error ? () => {
      setGiftFromRoom(true);
      onPage('gift');
      void apply('view');
    } : undefined}
    onPoke={onPoke} onDismiss={onDismiss} sulkEndsAt={roomSulkEndsAt} onExit={onRoomExit} onQuiet={onRoomQuiet} noteKey={roomNoteKey} noteRecipient={roomNoteRecipient} exitMemory={roomExitMemory} trust={roomTrust} intensity={roomIntensity}
    onRefresh={() => void apply('view')} onEquip={item => void apply('equip',item)} />;

  if(page==='achievements')return <AchievementsScreen key={owner} owner={owner} state={state} playerState={playerState} busy={busy} error={error} notice={pageNotice??null} celebrate={celebrate}
    onRefresh={()=>void apply('view')} onClaim={(action,item)=>void apply(action,item)} onWalletChanged={onWalletChanged}
    onHome={onHome} backLabel={backLabel} onPage={onPage} onFocusEarn={onFocusEarn} entry={achievementEntry??returnEntry} registerLeave={registerAchievementLeave}/>;
  const catalog=state?.star_jar_available ? (jarFirst ? [paperStarJarItem,...shopItems] : [...shopItems,paperStarJarItem]) : shopItems;
  return <View style={[styles.root, styles.blueRoot]} testID="rewards-screen">
    <BlueHourHeader title={titles[page]} back={page==='gift'&&giftFromRoom
      ? {label:'Back to room',onPress:()=>{setGiftFromRoom(false);onPage('room');}}
      : {label:backLabel,onPress:onHome}} />
    {page==='shop'&&<View testID="shop-wallet-strip" style={styles.walletStrip}>
      <Text style={styles.eyebrow}>{error&&state?'LAST CONFIRMED':'YOUR WALLET'}</Text>
      <Text style={styles.wallet}>{state?state.coins+' Coins · Lv. '+state.level:busy?'Checking…':'Wallet unavailable'}</Text>
    </View>}
    <ScrollView ref={page==='gift'?giftScroll:shopScroll} testID={page==='shop'?'shop-content':undefined} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        {page==='gift'?<View style={styles.topRow}>
          <Text style={styles.eyebrow}>FROM X</Text>
          {state&&<Text style={styles.wallet}>{state.coins} Coins · Lv. {state.level}</Text>}
        </View>:<Text style={styles.onNight}>Preview room goods, outfits and your look.</Text>}
      </View>
      {page!=='gift'&&!!onFocusEarn&&button('Focus & earn',onFocusEarn,false,undefined,'night')}
      <View style={styles.tabs}>
        {blueTabs
          .map(key => button(titles[key], () => {
            if (key !== page) {setGiftFromRoom(false);onPage(key);}
          },
            false, key, 'night', titles[key], key === page))}
      </View>
      {!!error && <><Text accessibilityLiveRegion="polite" style={[styles.error, styles.onNight]}>{error}</Text>{button('Try again', () => void apply('view'), busy, undefined, 'night')}</>}
      {!state && busy && page !== 'gift' && <Text style={[styles.body, styles.onNight]}>Loading rewards…</Text>}
      {page === 'gift' && <DailyGift gift={gift} busy={busy} unavailable={!!error}
        notice={error ? null : pageNotice} confirmed={celebrate} recipient={roomNoteRecipient} onOpenGrace={onOpenProgress} onViewChange={()=>giftScroll.current?.scrollTo({y:0,animated:false})} onOpen={() => void apply('gift')} onOpenHistory={()=>{if(profileReady&&!busy){setCelebration(null);setGiftHistory({owner,zone:profileZone});}}} historyReady={profileReady&&!busy} historyButtonRef={giftHistoryButton}/>}
      {page==='gift'&&!!onFocusEarn&&button('Focus & earn',onFocusEarn,false,undefined,'night')}

      {state && <>
        {page !== 'gift' && pageNotice && !error && (celebrate ? <RewardGlint label={pageNotice}/>
          : <Text accessibilityLiveRegion="polite" style={styles.notice}>{pageNotice}</Text>)}
        {page === 'shop' && <>
          <ShopShelfNavigator ready={shelfOffsets} onJump={jumpShelf} notice={shelfNotice}/>
          {state.level < 5 && <Text style={styles.notice}>Purchases open at level 5. You can browse now.</Text>}
          {shelfHeader('room','Room goods')}
          <View style={styles.shopShelf} testID="shop-catalog-grid">
          {catalog.map(item=>{
            const owned=state.owned.includes(item.id),equipped=state.equipped===item.id;
            return <View style={[styles.shopCard,owned&&styles.ownedCard]} key={item.id}>
              <View style={styles.shopDisplay} accessible={false}>
                <View style={styles.displayInset}/><View style={styles.shelf}/>
                <Image source={roomShopDecor[item.id].art} style={[styles.shopImage,pixelRendering]} resizeMode="contain" accessible={false}/>
                {owned&&<Text style={styles.shopBadge}>{equipped?'Equipped':'Owned'}</Text>}
              </View>
              <Text accessibilityRole="header" style={styles.shopName}>{item.name}</Text>
              <Text style={styles.shopLocation}>{roomShopDecor[item.id].location}</Text>
              <View style={styles.shopPriceRow}>
                <Text style={styles.price}>{owned?'In collection':item.cost+' Coins'}</Text>
                {!owned&&state.level<5&&<Text style={styles.statusChip}>Lv. 5</Text>}
              </View>
              {!owned&&state.level>=5&&state.coins<item.cost&&<Text style={styles.statusChip}>Need {item.cost-state.coins} more</Text>}
              <View style={styles.shopAction}><Pressable accessibilityRole="button" accessibilityLabel={'Preview '+item.name} disabled={busy}
                onPress={()=>setPending(item)} style={({pressed})=>[styles.shopPreviewButton,busy&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.buttonText}>Preview</Text></Pressable></View>
            </View>;
          })}
          </View>
          {shelfHeader('wardrobe','X’s wardrobe')}
          <Text style={styles.onNight}>Outfits use their own slot, so changing clothes never removes room furniture.</Text>
          <View style={styles.shopShelf} testID="wardrobe-catalog-grid">
            {wardrobeItems.map(item=>{
              const owned=outfitOwned.includes(item.id),equipped=equippedOutfit===item.id;
              const earned=item.source==='earned'&&!owned;
              return <View style={[styles.shopCard,owned&&styles.ownedCard]} key={item.id} testID={'shop-wardrobe-card-'+item.id}>
                <WardrobeTryOn outfit={item.id}/>
                <Text accessibilityRole="header" style={styles.shopName}>{item.name}</Text>
                <Text style={styles.shopLocation}>{item.id==='blue_hour_cardigan'?'A midnight-blue cardigan with gold stitching.':item.detail}</Text>
                {earned&&cardiganProgress?<WardrobeProgressCard progress={cardiganProgress} compact stale={!!error}/>:<Text style={styles.price}>{owned?(equipped?'Wearing':'Owned'):item.cost+' Coins'}</Text>}
                <View style={styles.shopAction}><Pressable accessibilityRole="button" accessibilityLabel={'Try on '+item.name}
                  onPress={()=>{setError('');setPendingOutfit(item);}} style={styles.shopPreviewButton}><Text style={styles.buttonText}>Try on</Text></Pressable></View>
              </View>;
            })}
          </View>
          <Text style={styles.onNight}>Furniture, XP, level and trust are never replaced or sold when an outfit changes.</Text>
          {shelfHeader('your-look','Your look')}
          <PlayerStyleShop key={owner+'-styles'} owner={owner} state={playerState} coins={state.coins} level={state.level} onWallet={coins=>{setState(current=>current?{...current,coins}:current);onWalletChanged();void apply('view');}} onCollection={item=>{setReturnEntry({section:'styles',style:item==='starlight_icons'?'icons':'themes'});onPage('achievements');}}/>
          <PlayerLookShop key={owner+'-looks'} owner={owner} playerState={playerState} coins={state.coins} level={state.level} onWallet={coins=>{setState(current=>current?{...current,coins}:current);onWalletChanged();void apply('view');}} onCharacters={()=>{setReturnEntry({section:'styles',style:'character'});onPage('achievements');}}/>
        </>}
      </>}
      {page==='shop'&&<>{shelfHeader('grace','Grace passes')}<StreakGracePanel owner={owner} day={roomNoteKey.split('/')[1]} zone={profileZone} mode="shop" ready={profileReady&&!!state} refreshKey={String(state?.coins??'')} onWalletChanged={()=>{void apply('view');onWalletChanged();}}/></>}
    </ScrollView>
    {page==='shop'&&state&&pending&&<Modal visible transparent animationType="fade" onRequestClose={()=>{if(!busy)setPending(null);}}>
      <View style={styles.previewBackdrop}>
        <View ref={previewPanel} style={styles.previewDialog} accessibilityViewIsModal role={Platform.OS==='web'?'dialog':undefined}
          aria-modal={Platform.OS==='web'?true:undefined} accessibilityLabel={pending.name+' preview'}>
          <ScrollView contentContainerStyle={styles.previewContent} keyboardShouldPersistTaps="handled">
            <View style={styles.topRow}><Text style={styles.heading}>{pending.name}</Text>
              <Text style={styles.price}>{state.coins} Coins</Text></View>
            <RoomShopPreview id={pending.id}/>
            <Text style={styles.shopLocation}>Placement in X’s room · {roomShopDecor[pending.id].location}</Text>
            <Text style={styles.body}>{pending.detail}</Text>
            {state.owned.includes(pending.id)?<>
              <Text style={styles.notice}>{state.equipped===pending.id?'Currently equipped.':'Already in your collection.'}</Text>
              {button('Close preview',()=>setPending(null),busy)}
            </>:<>
              <Text accessibilityRole="header" style={styles.heading}>Buy {pending.name} for {pending.cost} Coins?</Text>
              <Text style={styles.body}>{state.level<5?'Purchases unlock at level 5.':state.coins<pending.cost?
                `You need ${pending.cost-state.coins} more Coins.`:
                `You’ll have ${state.coins-pending.cost} Coins left. ${pending.id===paperStarJarItem.id?'The jar goes on the Keepsake shelf.':'Buying it won’t equip it.'}`}</Text>
              {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
              {!!pageNotice&&!error&&<Text accessibilityLiveRegion="polite" style={styles.body}>{pageNotice}</Text>}
              <View style={styles.row}>{button('Confirm purchase',()=>void apply('buy',pending.id),busy||state.level<5||state.coins<pending.cost,undefined,'primary')}
                {button('Cancel purchase',()=>setPending(null),busy)}</View>
            </>}
          </ScrollView>
        </View>
      </View>
    </Modal>}
    {page==='shop'&&state&&pendingOutfit&&<Modal visible transparent animationType="fade" onRequestClose={()=>{if(!busy)setPendingOutfit(null);}}>
      <View style={styles.previewBackdrop}><View ref={outfitPanel} style={[styles.previewDialog,styles.wardrobeDialog]} accessibilityViewIsModal
         role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined} accessibilityLabel={pendingOutfit.name+' try-on'}>
        <ScrollView style={styles.wardrobeBody} contentContainerStyle={styles.previewContent} keyboardShouldPersistTaps="handled" testID="wardrobe-preview-body">
          <Text accessibilityRole="header" style={styles.heading}>{pendingOutfit.name}</Text>
          <WardrobeTryOn outfit={pendingOutfit.id}/>
          <Text style={styles.body}>{pendingOutfit.id==='blue_hour_cardigan'?'A midnight-blue cardigan with gold stitching.':pendingOutfit.detail}</Text>
          {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {outfitOwned.includes(pendingOutfit.id)?
            <Text style={styles.notice}>{equippedOutfit===pendingOutfit.id?'X is wearing this now.':'Owned forever on this account.'}</Text>
            :pendingOutfit.source==='earned'?
              cardiganProgress&&<WardrobeProgressCard progress={cardiganProgress} stale={!!error}/>
              :<Text style={styles.body}>{state.level<5?'Purchases unlock at level 5.':state.coins<pendingOutfit.cost?
                `You need ${pendingOutfit.cost-state.coins} more Coins.`:`Buy for ${pendingOutfit.cost} Coins? Your equipped furniture stays in place.`}</Text>}
        </ScrollView>
        <View style={styles.wardrobeFooter} testID="wardrobe-preview-actions">
          {outfitOwned.includes(pendingOutfit.id)?<View style={styles.wardrobeFooterRow}>
            {equippedOutfit!==pendingOutfit.id&&<View style={styles.wardrobeFooterCell}>{wardrobeAction('Equip '+pendingOutfit.name,()=>void apply('equip',pendingOutfit.id),busy,true)}</View>}
            <View style={styles.wardrobeFooterCell}>{wardrobeAction('Close try-on',()=>setPendingOutfit(null),busy)}</View>
          </View>:pendingOutfit.source==='earned'?<>
            {cardiganProgress?.kind==='progress'&&cardiganProgress.mode==='focus'&&onFocusEarn&&wardrobeAction('Open Focus & earn',()=>{if(profileReady&&!busy&&!error){setPendingOutfit(null);onFocusEarn();}},busy||!!error||!profileReady,true)}
            <View style={styles.wardrobeFooterRow}>
              <View style={styles.wardrobeFooterCell}>{wardrobeAction('Refresh wardrobe progress',()=>void apply('view'),busy,false,'Refresh progress')}</View>
              <View style={styles.wardrobeFooterCell}>{wardrobeAction('Close try-on',()=>setPendingOutfit(null),busy)}</View>
            </View>
          </>:<View style={styles.wardrobeFooterRow}>
            <View style={styles.wardrobeFooterCell}>{wardrobeAction('Confirm outfit purchase',()=>void apply('buy',pendingOutfit.id),busy||state.level<5||state.coins<pendingOutfit.cost,true)}</View>
            <View style={styles.wardrobeFooterCell}>{wardrobeAction('Cancel outfit purchase',()=>setPendingOutfit(null),busy)}</View>
          </View>}
        </View>
      </View></View>
    </Modal>}
  </View>;
}

const styles = StyleSheet.create({
  blueRoot:{backgroundColor:blue.night},
  historyStage:{flex:1,minHeight:0,padding:10},
  tabs:{flexDirection:'row',flexWrap:'wrap',gap:4},
  tab:{ ...buttonArt.tile, paddingHorizontal:6,minWidth:44 },
  tabText:{ ...buttonArt.label, fontSize:12 },
  topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'},
  wallet:{fontSize:14,fontWeight:'800',color:blue.gold},
  walletStrip:{backgroundColor:blue.night,paddingHorizontal:14,paddingVertical:6,borderBottomWidth:1,borderBottomColor:blue.tileBorder,flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
  hero:{gap:3,paddingVertical:3},
  eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1.2,color:blue.gold},
  onNight:{color:blue.cream,lineHeight:20},
  night:{ ...buttonArt.tile },
  primary:{ ...buttonArt.primary },
  blueCard:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:13},
  shopShelf:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:10},
  wardrobeHeading:{fontSize:19,fontWeight:'800',color:blue.gold,marginTop:8},
  shopCard:{width:'48%',minWidth:0,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,
    borderRadius:12,padding:9,gap:5,borderBottomWidth:4},
  ownedCard:{borderColor:'#c6a66d',borderBottomColor:'#9c804d'},
  shopDisplay:{height:106,position:'relative',overflow:'hidden',backgroundColor:blue.tile,borderRadius:7,borderWidth:1,borderColor:blue.tileBorder},
  displayInset:{position:'absolute',left:6,right:6,top:6,bottom:8,borderWidth:1,borderColor:'#7a6783',borderRadius:6},
  shopImage:{position:'absolute',width:'82%',height:'80%',left:'9%',bottom:10},
  shopBadge:{position:'absolute',left:4,top:4,backgroundColor:blue.gold,color:blue.ink,fontSize:10,fontWeight:'800',paddingHorizontal:5,paddingVertical:3,borderRadius:4},
  shopName:{fontWeight:'800',fontSize:15,lineHeight:19,color:blue.ink},
  shopLocation:{fontSize:12,lineHeight:17,color:blue.secondary},
  shopPriceRow:{flexDirection:'row',gap:4,alignItems:'center',flexWrap:'wrap'},
  shopAction:{marginTop:'auto',paddingTop:4},
  shopPreviewButton:{...buttonArt.primary,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},
  previewBackdrop:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#19182bd9',padding:14},
  previewDialog:{width:'100%',maxWidth:390,maxHeight:'94%',backgroundColor:blue.paper,borderRadius:14,borderWidth:1,borderColor:blue.paperBorder},
  previewContent:{padding:14,gap:9},
  wardrobeDialog:{overflow:'hidden'},wardrobeBody:{flexShrink:1,minHeight:0},
  wardrobeFooter:{flexShrink:0,borderTopWidth:1,borderTopColor:blue.paperBorder,padding:10,gap:6},wardrobeFooterRow:{flexDirection:'row',gap:6},wardrobeFooterCell:{flex:1,minWidth:0},
  wardrobeFooterButton:{minHeight:44,alignSelf:'stretch',justifyContent:'center',alignItems:'center',padding:6},wardrobeFooterLabel:{textAlign:'center',fontSize:13},
  shelf:{position:'absolute',bottom:3,left:0,right:0,height:9,backgroundColor:'#99683f',borderBottomColor:'#643e2d',borderBottomWidth:4},
  price:{color:blue.ink,fontWeight:'800'},
  statusChip:{color:blue.secondary,backgroundColor:'#efe0ca',borderRadius:5,fontSize:12,fontWeight:'700',paddingHorizontal:6,paddingVertical:3},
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
  track:{backgroundColor:theme.colors.border,height:7,borderRadius:6,overflow:'hidden'},
  bar:{backgroundColor:theme.colors.primary,height:7},
});


const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
