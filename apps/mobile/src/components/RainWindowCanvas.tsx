import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addRainStroke, clearRainDrawing, rainDrawingSummary, undoRainStroke,
  type RainDrawing, type RainPoint,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import {atticGlass,guideBeads,tracePoint,visibleRainSegments} from './rainWindowGeometry';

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
  const [readyKey,setReadyKey] = useState<string|null>(null);
  const [message, setMessage] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [size, setSize] = useState<Size>({ width: 1, height: 1 });
  const sizeRef = useRef(size);
  const pointsRef = useRef<RainPoint[]>([]);
  const startRef = useRef<RainPoint>({x:0,y:0});
  const readyRef = useRef(false);
  const key = '@lifequest/rain-drawing/v1/' + ownerKey;
  const ready=readyKey===key;
  const summary = rainDrawingSummary(drawing);
  const locked = summary.strokes >= 60;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  readyRef.current = ready;

  useEffect(() => {
    let active = true;
    setReadyKey(null);
    pointsRef.current=[];
    setPreview([]);
    setConfirmClear(false);
    AsyncStorage.getItem(key).then(value => {
      if (!active) return;
      setDrawing(safeDrawing(value));
      setMessage('');
      setReadyKey(key);
    }).catch(() => {
      if (!active) return;
      setMessage('Local drawing storage is unavailable.');
      setReadyKey(null);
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
      const point=tracePoint({x:0,y:0},locationX,locationY,width,height);
      startRef.current=point;
      pointsRef.current = [point];
      setPreview([point]);
    },
    onPanResponderMove: (_event,gesture) => {
      if (!pointsRef.current.length || pointsRef.current.length >= 180) return;
      const { width, height } = sizeRef.current;
      const point=tracePoint(startRef.current,gesture.dx,gesture.dy,width,height);
      const last = pointsRef.current[pointsRef.current.length - 1];
      if (Math.hypot(point.x - last.x, point.y - last.y) < 0.009) return;
      pointsRef.current = [...pointsRef.current, point];
      setPreview(pointsRef.current);
    },
    onPanResponderRelease: () => {
      const points = pointsRef.current;
      pointsRef.current = [];
      setPreview([]);
      if (!points.length || !readyRef.current) return;
      const stroke = points.length >= 2 ? points : [points[0], points[0]];
      if(!visibleRainSegments(stroke).length) return;
      setDrawing(previous => {
        try { return addRainStroke(previous, stroke, Date.now()); }
        catch { return previous; }
      });
      setMessage('');
    },
    onPanResponderTerminate: () => { pointsRef.current = []; setPreview([]); },
  })).current;

  function act(label: string, onPress: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>;
  }

  // Keep every saved stroke visible. Memoize the pane clipping so drawing
  // a new line does not recompute previously saved lines on each pointer move.
  const kept=useMemo(()=>ready?drawing.strokes.flatMap(stroke=>visibleRainSegments(stroke.points)):[],[drawing,ready]);
  const draft=ready?visibleRainSegments(preview.length===1?[preview[0],preview[0]]:preview):[];
  function marks(segments:ReturnType<typeof visibleRainSegments>,prefix:string){
    return segments.map(({a,b},i)=>{
      const dx=(b.x-a.x)*size.width,dy=(b.y-a.y)*size.height;
      const length=Math.max(1.8,Math.hypot(dx,dy));
      return <View key={prefix+i} pointerEvents="none" style={[styles.stroke,{
        left:(a.x+b.x)*size.width/2-length/2,top:(a.y+b.y)*size.height/2-1,
        width:length,transform:[{rotate:Math.atan2(dy,dx)+'rad'}],
      }]}/>;
    });
  }
  const savedMarks=useMemo(()=>marks(kept,'kept-'),[kept,size]);
  return <View style={styles.root} pointerEvents="box-none" accessibilityLabel="Draw on X's rainy window">
    {zoomed&&<View style={styles.scrim}/>}
    <View style={[styles.windowFrame,zoomed?styles.windowZoomed:styles.windowNatural]}>
      {zoomed && <Image source={roomArt} resizeMode="stretch" pointerEvents="none"
        accessible={false} style={styles.zoomRoomArt}/>}
      <View style={styles.glass} testID="room-rain-window-glass"
        accessibilityLabel="Rain on X’s window. Draw with a finger." onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width <= 0 || height <= 0) return;
        sizeRef.current = { width, height };
        setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }} {...responder.panHandlers}>
        <View pointerEvents="none" testID="rain-saved-marks" style={StyleSheet.absoluteFill}>{savedMarks}</View>
        {marks(draft,'draft-')}
        {guideBeads.map((bead,i)=><View key={i} pointerEvents="none" style={[styles.bead,{
          left:bead.x*size.width,top:bead.y*size.height,height:zoomed?8:4,
        }]}/>)}
      </View>
    </View>
    <View style={styles.header}>
      <Text style={styles.heading} accessibilityRole="header">Rain at the window</Text>
      {act('‹ Back', onClose)}
    </View>
    <View style={styles.dock}>
      <Text accessibilityLiveRegion="polite" style={styles.intro}>
        {ready ? locked ? 'Window full. Undo or clear to make room.' : summary.empty ? 'Trace the mist on the glass.' : summary.strokes + (summary.strokes===1?' stroke kept':' strokes kept') : message ? 'Drawing unavailable until storage works.' : 'Opening the window…'}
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
  scrim:{...StyleSheet.absoluteFill,backgroundColor:'#241a2399'},
  windowFrame: { position:'absolute',overflow:'hidden',borderRadius:3 },
  zoomRoomArt: { position:'absolute',left:`${-100*atticGlass.left/atticGlass.width}%`,
    top:`${-100*atticGlass.top/atticGlass.height}%`,width:`${100/atticGlass.width}%`,height:`${100/atticGlass.height}%` } as const,
  windowNatural: { left:`${atticGlass.left*100}%`,top:`${atticGlass.top*100}%`,
    width:`${atticGlass.width*100}%`,height:`${atticGlass.height*100}%` },
  windowZoomed: { left:'15%',top:'18%',width:'70%',height:'62%',
    borderWidth:4,borderColor:'#5c3924',backgroundColor:'#211821' },
  glass: { flex:1,position:'relative',overflow:'hidden',
    ...(Platform.OS==='web'?{touchAction:'none'}:{}) },
  bead: { position:'absolute',width:2,borderRadius:2,backgroundColor:'#b9dce890' },
  stroke: { position:'absolute',height:2,borderRadius:2,backgroundColor:'#f3ecce',opacity:.92 },
  actions: { flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6 },
  button: { borderRadius:8,paddingHorizontal:10,paddingVertical:7,
    minHeight:41,backgroundColor:worldPalette.panel,
    borderColor:'#ad8d66',borderWidth:1,alignItems:'center',justifyContent:'center' },
  buttonLabel: { color:worldPalette.cream,fontSize:12,fontWeight:'700' },
  disabled: { opacity:.45 },pressed:{ opacity:.7 },
  feedback: { color:'#f8d6ad',fontSize:12 },
});
