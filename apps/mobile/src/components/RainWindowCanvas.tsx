import { useEffect, useRef, useState } from 'react';
import { Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addRainStroke, clearRainDrawing, rainDrawingSummary, undoRainStroke,
  type RainDrawing, type RainPoint,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';

const empty: RainDrawing = { strokes: [], updatedAt: 0 };
const roomArt = require('../../assets/x-room-attic.webp');
type Size = { width: number; height: number };

function safeDrawing(raw: string | null): RainDrawing {
  if (!raw) return empty;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    const candidate = parsed as RainDrawing;
    if (!Array.isArray(candidate.strokes) || candidate.strokes.length > 100 ||
      typeof candidate.updatedAt !== 'number' || !Number.isFinite(candidate.updatedAt)) return empty;
    for (const stroke of candidate.strokes) {
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 2 ||
        stroke.points.length > 500) return empty;
      if (stroke.points.some((point:RainPoint) => !point || !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) || point.x < 0 || point.x > 1 ||
        point.y < 0 || point.y > 1)) return empty;
    }
    return candidate;
  } catch { return empty; }
}

export default function RainWindowCanvas({ ownerKey, onClose }: {
  ownerKey: string; onClose: () => void;
}) {
  const [drawing, setDrawing] = useState<RainDrawing>(empty);
  const [preview, setPreview] = useState<readonly RainPoint[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [size, setSize] = useState<Size>({ width: 1, height: 1 });
  const sizeRef = useRef(size);
  const pointsRef = useRef<RainPoint[]>([]);
  const readyRef = useRef(false);
  const key = '@lifequest/rain-drawing/v1/' + ownerKey;
  const summary = rainDrawingSummary(drawing);
  const locked = summary.strokes >= 60;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  readyRef.current = ready;

  useEffect(() => {
    let active = true;
    setReady(false);
    AsyncStorage.getItem(key).then(value => {
      if (!active) return;
      setDrawing(safeDrawing(value));
      setReady(true);
    }).catch(() => {
      if (!active) return;
      setMessage('Local drawing storage is unavailable.');
      setReady(false);
    });
    return () => { active = false; };
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(key, JSON.stringify(drawing))
      .catch(() => setMessage('Could not save this drawing on your device.'));
  }, [ready, drawing, key]);

  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => readyRef.current && !lockedRef.current,
    onMoveShouldSetPanResponder: () => readyRef.current && !lockedRef.current,
    onPanResponderGrant: event => {
      const { width, height } = sizeRef.current;
      const { locationX, locationY } = event.nativeEvent;
      const point: RainPoint = {
        x: Math.max(0, Math.min(1, locationX / Math.max(width, 1))),
        y: Math.max(0, Math.min(1, locationY / Math.max(height, 1))),
      };
      pointsRef.current = [point];
      setPreview([point]);
    },
    onPanResponderMove: event => {
      if (!pointsRef.current.length || pointsRef.current.length >= 180) return;
      const { width, height } = sizeRef.current;
      const { locationX, locationY } = event.nativeEvent;
      const point: RainPoint = {
        x: Math.max(0, Math.min(1, locationX / Math.max(width, 1))),
        y: Math.max(0, Math.min(1, locationY / Math.max(height, 1))),
      };
      const last = pointsRef.current[pointsRef.current.length - 1];
      if (Math.hypot(point.x - last.x, point.y - last.y) < 0.009) return;
      pointsRef.current = [...pointsRef.current, point];
      setPreview(pointsRef.current);
    },
    onPanResponderRelease: () => {
      const points = pointsRef.current;
      pointsRef.current = [];
      setPreview([]);
      if (!points.length) return;
      const stroke = points.length >= 2 ? points : [points[0], points[0]];
      setDrawing(previous => {
        try { return addRainStroke(previous, stroke, Date.now()); }
        catch { return previous; }
      });
      setMessage("X: “Don't draw on the real windows, though.”");
    },
    onPanResponderTerminate: () => { pointsRef.current = []; setPreview([]); },
  })).current;

  function act(label: string, onPress: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>;
  }

  // React Native View line segments: no additional native graphics package required.
  // Cap rendered content to prevent huge accidental UI trees on slower phones.
  const strokes = [...drawing.strokes.slice(-25).map(s => s.points), preview];
  const segments: Array<{ id: string; x: number; y: number; length: number; rotation: number }> = [];
  strokes.forEach((stroke, index) => {
    for (let j = 1; j < stroke.length; j++) {
      const a = stroke[j - 1], b = stroke[j];
      const dx = (b.x - a.x) * size.width;
      const dy = (b.y - a.y) * size.height;
      const length = Math.max(2, Math.hypot(dx, dy));
      segments.push({
        id: index + ':' + j,
        x: (a.x + b.x) * size.width / 2 - length / 2,
        y: (a.y + b.y) * size.height / 2 - 1.5,
        length, rotation: Math.atan2(dy, dx),
      });
    }
  });

  return <View style={styles.root} pointerEvents="box-none" accessibilityLabel="Draw on X's rainy window">
    <View style={[styles.windowFrame,zoomed?styles.windowZoomed:styles.windowNatural]}>
      {zoomed && <Image source={roomArt} resizeMode="stretch" pointerEvents="none"
        accessible={false} style={styles.zoomRoomArt}/>} 
      <View style={styles.glass} testID="room-rain-window-glass"
        accessibilityLabel="Rain on X's window. Draw with a finger." onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width <= 0 || height <= 0) return;
        sizeRef.current = { width, height };
        setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }} {...responder.panHandlers}>
        <View pointerEvents="none" style={styles.glassShade} />
        <View pointerEvents="none" style={styles.raindropOne} />
        <View pointerEvents="none" style={styles.raindropTwo} />
        {segments.map(segment => <View key={segment.id} pointerEvents="none" style={[
          styles.stroke, {
            left: segment.x, top: segment.y, width: segment.length,
            transform: [{ rotate: segment.rotation + 'rad' }],
          },
        ]} />)}
      </View>
    </View>
    <View style={styles.header}>
      <Text style={styles.heading} accessibilityRole="header">Rain at the window</Text>
      {act('‹ Back', onClose)}
    </View>
    <View style={styles.dock}>
      <Text style={styles.intro}>Trace the mist on the glass. X can see it from his chair.</Text>
      <Text accessibilityLiveRegion="polite" style={styles.intro}>
        {ready ? summary.strokes + ' strokes kept · ' + (locked ? 'Window full: undo or clear.' : 'Draw with a finger.') : message ? 'Drawing unavailable until storage works.' : 'Opening the window…'}
      </Text>
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{message}</Text>}
      <View style={styles.actions}>
        {act(zoomed?'Return to window':'Zoom window',()=>setZoomed(v=>!v))}
        {act('Undo', () => {
          setDrawing(previous => undoRainStroke(previous, Date.now()));
          setConfirmClear(false);
        }, !ready || summary.empty)}
        {act(confirmClear ? 'Confirm clear' : 'Clear', () => {
          if (!confirmClear) { setConfirmClear(true); return; }
          setDrawing(clearRainDrawing(Date.now()));
          setConfirmClear(false);
        }, !ready || summary.empty)}
        {confirmClear && act('Keep it', () => setConfirmClear(false))}
      </View>
      <Text style={styles.footer}>Your drawing is saved locally. No coins or tasks required.</Text>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 70 },
  header: { position:'absolute',top:51,left:10,right:10,flexDirection:'row',
    minHeight:48,gap:8,justifyContent:'space-between',alignItems:'center' },
  heading: { fontSize:15,fontWeight:'800',color:worldPalette.cream,
    paddingHorizontal:9,paddingVertical:6,backgroundColor:'#1b2933ea',borderRadius:8 },
  dock: { position:'absolute',bottom:14,left:10,right:10,gap:8,
    padding:12,backgroundColor:'#172834f0',borderRadius:13,borderWidth:1,borderColor:'#aa8b67' },
  intro: { color:'#eddcc9',fontSize:12,lineHeight:17 },
  windowFrame: { position:'absolute',overflow:'hidden',borderRadius:5 },
  zoomRoomArt: { position:'absolute',left:'-62%',top:'-73%',
    width:'450%',height:'450%' },
  // The natural glass sits over the actual window artwork in X's chair room.
  windowNatural: { left:'16%',top:'19%',width:'19%',height:'20%',borderWidth:0 },
  // An enlarged close-up is optional for accessibility and finger accuracy.
  windowZoomed: { left:'11%',top:'16%',width:'78%',height:'43%',
    borderWidth:3,borderColor:'#9a704b' },
  glass: { flex:1,backgroundColor:'#56778b08',position:'relative',overflow:'hidden' },
  glassShade: { position:'absolute',left:'5%',top:0,width:'11%',
    height:'100%',backgroundColor:'#ffffff12' },
  raindropOne: { position:'absolute',left:'17%',top:'15%',width:2,
    height:35,borderRadius:5,backgroundColor:'#b9dce871' },
  raindropTwo: { position:'absolute',left:'81%',top:'37%',width:2,
    height:25,borderRadius:5,backgroundColor:'#b9dce871' },
  stroke: { position:'absolute',height:3,borderRadius:3,
    backgroundColor:'#f3ecce',opacity:.92 },
  actions: { flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6 },
  button: { borderRadius:8,paddingHorizontal:10,paddingVertical:7,
    minHeight:41,backgroundColor:worldPalette.panel,
    borderColor:'#ad8d66',borderWidth:1,alignItems:'center',justifyContent:'center' },
  buttonLabel: { color:worldPalette.cream,fontSize:12,fontWeight:'700' },
  disabled: { opacity:.45 },pressed:{ opacity:.7 },
  feedback: { color:'#f8d6ad',fontSize:12 },
  footer: { color:'#d7bfa7',fontSize:11 },
});
