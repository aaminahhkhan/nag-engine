import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { roomPoseLayout } from './roomPoseLayout';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PaperStarOrigin, PaperStarScene, WardrobeItemId } from '@foundation/core';
import OutfittedX from './XOutfitLayer';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import { BackHandler, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

const paperStar = require('../../assets/room-moments/paper-star.png');
const chairSprite = require('../../assets/room-props/x-attic-chair.png');

export default function RoomStarMoment({ mode, origin, onEnd, onShop, onTeaserShown, onKeep, outfit }:{
  mode:PaperStarScene; origin:PaperStarOrigin['kind']; onEnd:()=>void; onShop:()=>void;
  onTeaserShown:()=>void; onKeep:()=>Promise<void>; outfit?:WardrobeItemId|null;
}) {
  // Ownership or teaser persistence may refresh while the scene is on screen.
  const [scene] = useState(mode);
  const callbacks=useRef({onEnd,onTeaserShown});
  useLayoutEffect(() => { callbacks.current = {onEnd, onTeaserShown}; }, [onEnd, onTeaserShown]);
  const saving=useRef(false);
  const [saveState,setSaveState]=useState<'idle'|'saving'|'failed'|'kept'>('idle');
  const [phase, setPhase] = useState<'folding'|'offering'|'holding'>('folding');
  const panelKind = scene === 'skip' || origin === 'natural' ? null
    : origin === 'replay' ? 'room-star-replay' : 'room-star-jar';
  const dismiss = useCallback(() => {
    if (!saving.current) callbacks.current.onEnd();
  }, []);
  const panel = usePanelKeyboard(panelKind, dismiss, phase+':'+saveState);
  useEffect(() => {
    if (Platform.OS !== 'android' || scene === 'skip') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      // Consume Back even while the save is in flight so the receipt stays visible.
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [dismiss, scene]);
  useEffect(()=>{
    if(scene==='skip') callbacks.current.onEnd();
    if(origin==='natural' && scene==='teaser' && phase==='holding') callbacks.current.onTeaserShown();
  },[origin,scene,phase]);
  async function keep(){
    if(saving.current || saveState==='kept') return;
    saving.current=true; setSaveState('saving');
    try {await onKeep();setSaveState('kept');}
    catch {setSaveState('failed');}
    finally {saving.current=false;}
  }
  if(scene==='skip') return null;
  const line = saveState==='kept' ? 'There. It can’t get crushed now.'
    : phase==='holding' && scene==='teaser' ? 'It’ll get crushed in the drawer, though. Think the Shop has a jar?'
    : phase==='holding' && origin==='replay' ? 'That was a replay. To fold one you can keep, open your jar on the shelf.'
    : phase === 'folding' ? 'Wait. One corner keeps sticking out.'
    : phase === 'offering' ? 'Okay. Not perfectly even, but it stands up.'
      : 'Oh. I thought you’d spot the crooked one first.';
  return <View ref={panel} pointerEvents={panelKind?'auto':'box-none'} style={styles.layer} testID="paper-star-moment"
    accessibilityViewIsModal={!!panelKind} onAccessibilityEscape={dismiss}
    role={panelKind && Platform.OS==='web' ? 'dialog' : undefined} aria-modal={panelKind ? true : undefined}
    tabIndex={panelKind && Platform.OS==='web' ? -1 : undefined}
    accessibilityLabel={panelKind ? 'Paper star with X' : undefined}>
    <View style={styles.figure} accessible accessibilityLabel="X is sitting in his chair">
      <OutfittedX source={chairSprite} outfit={outfit} pose="seated" resizeMode="stretch" style={styles.full}/>
    </View>
    {phase === 'folding' ? <Text accessible accessibilityLabel="Folded paper" style={styles.paper}>◇</Text>
      : phase === 'offering' ? <Image source={paperStar} style={styles.offeredStar} accessible
        accessibilityLabel="Folded paper star" resizeMode="contain" />
      : <View style={styles.closeUp}>
        <Image source={paperStar} style={styles.heldStar} resizeMode="contain" accessible accessibilityLabel="Folded paper star in close-up" />
        <Text style={styles.caption}>X’s paper star</Text>
      </View>}
    <Text style={styles.speech} accessibilityLiveRegion="polite">{line}</Text>
    <View style={styles.actions}>
      {phase !== 'holding' && <Pressable accessibilityRole="button" style={styles.button}
        onPress={()=>setPhase(phase === 'folding' ? 'offering' : 'holding')}>
        <Text style={styles.label}>{phase === 'folding' ? 'Watch him finish' : 'Hold the star'}</Text>
      </Pressable>}
      {phase==='holding' && scene==='teaser' && <Pressable accessibilityRole="button" style={styles.button} onPress={onShop}>
        <Text style={styles.label}>See the jar</Text>
      </Pressable>}
      {phase!=='folding' && scene==='fold' && saveState!=='kept' && <>
        {saveState==='failed' && <Text accessibilityLiveRegion="polite" style={styles.saveError}>Couldn’t put it away. Try again.</Text>}
        <Pressable accessibilityRole="button" style={styles.button} disabled={saveState==='saving'} onPress={()=>{setPhase('holding');void keep();}}>
          <Text style={styles.label}>{saveState==='saving'?'Putting it away…':'Keep in the jar'}</Text>
        </Pressable>
      </>}
      <Pressable accessibilityRole="button" style={styles.button} onPress={dismiss} disabled={saveState==='saving'}>
        <Text style={styles.label}>{phase!=='holding' || saveState==='kept' ? 'Back to room'
          : scene==='teaser' ? 'Maybe later' : 'Set it down'}</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  full:{width:'100%',height:'100%'},
  layer:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.chair},
  paper:{position:'absolute',left:'77%',top:'54%',fontSize:26,color:'#f7d69c',textShadowColor:'#3d2a20',textShadowRadius:3},
  offeredStar:{position:'absolute',left:'78%',top:'53.7%',width:'6%',height:'3%'},
  closeUp:{position:'absolute',bottom:'18%',alignSelf:'center',minWidth:144,padding:12,alignItems:'center',
    backgroundColor:'#2f2527',borderColor:'#bc9165',borderWidth:2,borderRadius:8,gap:4},
  heldStar:{width:65,height:65},
  caption:{color:'#f0e0ba',fontSize:13,fontWeight:'700'},
  speech:{position:'absolute',top:'34%',right:'12%',maxWidth:'66%',backgroundColor:'#ecd8b3',color:'#322720',
    padding:8,borderRadius:8,borderColor:'#6c513d',borderWidth:2,fontSize:14},
  actions:{position:'absolute',bottom:'10%',alignSelf:'center',flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8},
  button:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',paddingHorizontal:10,
  },
  saveError:{color:'#f0e0ba',backgroundColor:'#382d28',padding:5},
  label:{ ...buttonArt.label, fontSize:14 },
});

