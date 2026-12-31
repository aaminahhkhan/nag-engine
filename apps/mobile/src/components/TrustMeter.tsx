import {usePaletteStyles} from '../theme/PlayerPalette';
import {useLayoutEffect,useRef,useState} from 'react';
import {Animated,Easing,StyleSheet,Text,View} from 'react-native';
import {useBlueHourMotion} from './BlueHourMotion';
import { computeTrustCeiling, getTrustTier } from '@foundation/core';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';

type TrustMeterProps = {
  trust: number|null;
  level: number|null;
  history:{current:number|null};
  streakCurrent?: number|null;
  streakBest?: number|null;
};

/** Show authoritative trust changes once, including a change while another
 * screen was open. The shared history lives only in the signed-in shell. */
export default function TrustMeter({trust,level,history,streakCurrent=null,streakBest=null}:TrustMeterProps) {
  const styles=usePaletteStyles(paletteBase_styles);

  const known=typeof trust==='number'&&Number.isFinite(trust)&&typeof level==='number'&&Number.isFinite(level);
  const clamped=known?Math.max(0,Math.min(100,trust)):null;
  const ceiling=known?computeTrustCeiling(level):null;
  const tier=clamped!==null?getTrustTier(clamped):null;
  const allowed=useBlueHourMotion();
  const fill=useRef(new Animated.Value(history.current??clamped??0)).current;
  const [delta,setDelta]=useState<number|null>(null);
  useLayoutEffect(()=>{
    if(clamped===null){setDelta(null);history.current=null;fill.setValue(0);return;}
    const before=history.current;history.current=clamped;
    if(before===null||before===clamped){setDelta(null);fill.setValue(clamped);return;}
    setDelta(clamped-before);
    if(!allowed)fill.setValue(clamped);
    else fill.setValue(before);
    const tween=allowed?Animated.timing(fill,{toValue:clamped,duration:520,easing:Easing.out(Easing.cubic),useNativeDriver:false}):null;
    tween?.start();
    const clear=setTimeout(()=>setDelta(null),1800);
    return()=>{clearTimeout(clear);tween?.stop();};
  },[allowed,clamped,history,fill]);
  return (
    <View
      accessible
      accessibilityLabel={`${streakCurrent===null||streakBest===null?'Streak unavailable.':`Streak ${streakCurrent} days, best ${streakBest}.`} ${clamped===null?'Trust unavailable':`Trust ${clamped} of ${ceiling}, tier ${tier}`}${delta!==null?`, change ${delta>0?'+':''}${delta}`:''}`}
      style={styles.container}
    >
      <View style={styles.topRow}>
        <View style={styles.streakBlock}>
          <Text style={styles.streakLabel}>
            Streak: <Text style={styles.streakValue}>{streakCurrent===null?'—':streakCurrent+'d'}</Text>
          </Text>
          <Text style={styles.bestLabel}>Best {streakBest===null?'—':streakBest+'d'}</Text>
        </View>

        <View style={styles.trustLabelRow}>
          <Text style={styles.trustLabel}>
            Trust <Text style={styles.trustValue}>{clamped??'—'}</Text>{ceiling!==null?'/'+ceiling:''}
          </Text>
          {tier&&<View style={styles.tierBadge}>
            <Text accessibilityLiveRegion="polite" testID={delta!==null?'trust-meter-delta':undefined} style={[styles.tierText,delta!==null&&styles.delta,delta!==null&&delta<0&&styles.lossLabel]}>{delta!==null?(delta>0?'+':'−')+Math.abs(delta):tier}</Text>
          </View>}
        </View>
      </View>

      <View style={styles.barTrack} testID="trust-meter-track">
        {clamped!==null&&<Animated.View testID="trust-meter-fill" style={[styles.barFill,{width:allowed?fill.interpolate({inputRange:[0,100],outputRange:['0%','100%']}):`${clamped}%`},delta!==null&&delta<0&&styles.lossFill]}/>}
        {ceiling!==null&&ceiling<100&&<View accessible={false} testID="trust-meter-cap" style={[styles.cap,{left:`${ceiling}%`}]}/>}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 7,
    backgroundColor: blue.paper,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  streakBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakLabel: {
    fontSize: theme.typography.size.xs,
    color: blue.secondary,
    fontWeight: theme.typography.weight.medium,
  },
  streakValue: {
    color: blue.ink,
    fontWeight: theme.typography.weight.bold,
  },
  bestLabel: {
    fontSize: 10,
    color: blue.secondary,
  },
  trustLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trustLabel: {
    fontSize: theme.typography.size.xs,
    color: blue.secondary,
    fontWeight: theme.typography.weight.medium,
  },
  trustValue: {
    color: blue.ink,
    fontWeight: theme.typography.weight.bold,
  },
  tierBadge: {
    backgroundColor: '#e6d9bc',
    borderRadius: theme.radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tierText: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: blue.violet,
  },
  barTrack: {
    height: 6,
    borderRadius: theme.radii.pill,
    backgroundColor: '#e5e5dc',
    overflow: 'hidden',
  },
  cap:{position:'absolute',top:0,bottom:0,width:2,backgroundColor:'#96859c'},
  delta:{fontWeight:'700',color:'#3d6557'},
  lossLabel:{color:'#8d4860'},lossFill:{backgroundColor:'#956079'},
  barFill: {
    height: '100%',
    borderRadius: theme.radii.pill,
    backgroundColor: blue.violet,
  },
});

const paletteBase_styles=styles;
