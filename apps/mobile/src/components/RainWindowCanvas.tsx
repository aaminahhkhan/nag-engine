import {useRoomAndroidBack} from '../lib/useRoomAndroidBack';
import RoomInteractionBackdrop from './RoomInteractionBackdrop';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Image, PanResponder, Platform, Pressable, StyleSheet, Text, View, type ViewProps } from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import {
  addRainStroke, clearRainDrawing, rainDrawingSummary, undoRainStroke,
  type RainDrawing, type RainPoint,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import {atticGlass,guideBeads,tracePoint,visibleRainSegments} from './rainWindowGeometry';

const empty: RainDrawing = { strokes: [], updatedAt: 0 };
const roomArt = require('../../assets/x-room-attic.webp');
type Size = { width: number; height: number };
// Crop the real window including the lintel and sill, then place the touch
// glass back inside that crop at its original coordinates.
const zoomCrop={left:26/405,top:67/540,width:127/405,height:144/540};
const glassInsideZoom={
  left:`${100*(atticGlass.left-zoomCrop.left)/zoomCrop.width}%`,
  top:`${100*(atticGlass.top-zoomCrop.top)/zoomCrop.height}%`,
  width:`${100*atticGlass.width/zoomCrop.width}%`,
  height:`${100*atticGlass.height/zoomCrop.height}%`,
} as const;

function safeDrawing(raw: string | null): RainDrawing | null {
  if (raw === null) return empty;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as RainDrawing;
    if (!Array.isArray(candidate.strokes) || candidate.strokes.length > 100 ||
      typeof candidate.updatedAt !== 'number' || !Number.isFinite(candidate.updatedAt)) return null;
    for (const stroke of candidate.strokes) {
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 2 ||
        stroke.points.length > 500) return null;
      if (stroke.points.some((point:RainPoint) => !point || !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) || point.x < 0 || point.x > 1 ||
        point.y < 0 || point.y > 1)) return null;
    }
    return candidate;
  } catch { return null; }
}

function RainAction({ label, onPress, disabled = false, controlRef }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  controlRef?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const ownRef = useRef<ComponentRef<typeof View>>(null);
  const ref = controlRef ?? ownRef;
  const activate = useEffectEvent(onPress);

  // Web browsers can omit the synthesized click immediately after a glass
  // drag. Accept a completed single-finger tap on the actual control.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || disabled || !(ref.current instanceof HTMLElement)) return;
    const button = ref.current;
    const doc = button.ownerDocument;
    const tapSlop = 10;
    let start: Touch | null = null;
    let moved = false;
    const invalidateMultipleFingers = (event: TouchEvent) => {
      if (event.touches.length > 1) moved = true;
    };
    const begin = (event: TouchEvent) => {
      start = event.touches.length === 1 ? event.changedTouches.item(0) : null;
      moved = false;
    };
    const withinSlop = (touch: Touch, origin: Touch) =>
      touch.identifier === origin.identifier &&
      Math.hypot(touch.clientX - origin.clientX, touch.clientY - origin.clientY) <= tapSlop;
    const move = (event: TouchEvent) => {
      const touch = event.touches.item(0);
      if (start && (!touch || event.touches.length !== 1 || !withinSlop(touch, start))) moved = true;
    };
    const cancel = () => { start = null; };
    const end = (event: TouchEvent) => {
      const origin = start;
      const touch = event.changedTouches.item(0);
      cancel();
      if (!origin || !event.cancelable) return;
      // Cancel the compatibility click before changing controls in the
      // review. It must never activate the next action a second time.
      event.preventDefault();
      if (moved || event.touches.length || !touch || !withinSlop(touch, origin)) return;
      if (button.contains(doc.elementFromPoint(touch.clientX, touch.clientY))) activate();
    };
    doc.addEventListener('touchstart', invalidateMultipleFingers, { capture: true, passive: true });
    button.addEventListener('touchstart', begin, { passive: true });
    button.addEventListener('touchmove', move, { passive: true });
    button.addEventListener('touchcancel', cancel);
    button.addEventListener('touchend', end, { passive: false });
    return () => {
      doc.removeEventListener('touchstart', invalidateMultipleFingers, true);
      button.removeEventListener('touchstart', begin);
      button.removeEventListener('touchmove', move);
      button.removeEventListener('touchcancel', cancel);
      button.removeEventListener('touchend', end);
    };
  }, [disabled, ref]);

  return <Pressable ref={ref} accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}>
    <Text style={styles.buttonLabel}>{label}</Text>
  </Pressable>;
}

export default function RainWindowCanvas(props: {
  ownerKey: string; onClose: () => void;
}) {
  return <OwnerRainWindow key={props.ownerKey} {...props} />;
}

function OwnerRainWindow({ ownerKey, onClose }: {
  ownerKey: string; onClose: () => void;
}) {
  const [saved, setSaved] = useState<{ drawing: RainDrawing; raw: string | null } | null>(null);
  const savedRef = useRef<typeof saved>(null);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mounted = useRef(false);
  const [preview, setPreview] = useState<readonly RainPoint[]>([]);
  const [message, setMessage] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const clearButton = useRef<ComponentRef<typeof View>>(null);
  const keepButton = useRef<ComponentRef<typeof View>>(null);
  const restoreClearFocus = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [keyboardCursor, setKeyboardCursor] = useState(guideBeads[0]);
  const [keyboardPreview, setKeyboardPreview] = useState<readonly RainPoint[]>([]);
  const cursorRef = useRef(guideBeads[0]);
  const keyboardStroke = useRef<readonly RainPoint[]>([]);
  const panel=usePanelKeyboard('rain-window',dismiss,zoomed?'zoomed':'natural');
  useRoomAndroidBack(dismiss);
  const [size, setSize] = useState<Size>({ width: 1, height: 1 });
  const sizeRef = useRef(size);
  const glassRef = useRef<ComponentRef<typeof View>>(null);
  const strokeSize = useRef(size);
  const pointsRef = useRef<RainPoint[]>([]);
  const cancelWebPointer = useRef<((onlyIfGlassMoved?: boolean) => void) | null>(null);
  const startRef = useRef<RainPoint>({x:0,y:0});
  const readyRef = useRef(false);
  const key = '@lifequest/rain-drawing/v1/' + ownerKey;
  const ready = saved !== null;
  const drawing = saved?.drawing ?? empty;
  const summary = rainDrawingSummary(drawing);
  const locked = summary.strokes >= 60;
  const lockedRef = useRef(locked);
  useLayoutEffect(() => {
    lockedRef.current = locked;
    readyRef.current = ready && !saving && !confirmClear;
  }, [locked, ready, saving, confirmClear]);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !restoreClearFocus.current) return;
    const control = confirmClear ? keepButton.current : clearButton.current;
    if (control instanceof HTMLElement) control.focus({ preventScroll: true });
    if (!confirmClear) restoreClearFocus.current = false;
  }, [confirmClear]);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    savedRef.current = null;
    setSaved(null);
    setMessage('');
    pointsRef.current=[];
    setPreview([]);
    keyboardStroke.current=[];
    cursorRef.current=guideBeads[0];
    setKeyboardCursor(guideBeads[0]);
    setKeyboardPreview([]);
    setConfirmClear(false);
    AsyncStorage.getItem(key).then(value => {
      if (!active) return;
      const drawing = safeDrawing(value);
      if (!drawing) {
        setMessage('This saved drawing could not be read. It was left untouched.');
        return;
      }
      const snapshot = { drawing, raw: value };
      savedRef.current = snapshot;
      setSaved(snapshot);
    }).catch(() => {
      if (!active) return;
      setMessage('Local drawing storage is unavailable.');
    });
    return () => { active = false; mounted.current = false; };
  }, [key, reload]);

  async function changeDrawing(change: (previous: RainDrawing) => RainDrawing) {
    const previous = savedRef.current;
    if (!previous || savingRef.current) return;
    savingRef.current = true;
    readyRef.current = false;
    setSaving(true);
    setMessage('');
    try {
      const drawing = change(previous.drawing);
      const raw = JSON.stringify(drawing);
      const commit = () => AsyncStorage.compareAndSetItem(key, previous.raw, raw);
      const stored = Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks
        ? await navigator.locks.request('lifequest:' + key, commit)
        : await commit();
      if (!mounted.current) return;
      const snapshot = stored ? { drawing, raw } : null;
      savedRef.current = snapshot;
      setSaved(snapshot);
      if (!stored) setMessage('The saved drawing changed in another window. Reload it before drawing again.');
    } catch {
      if (mounted.current) setMessage('Could not save the change. Your last saved drawing is still here.');
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function keepStroke(points: readonly RainPoint[]) {
    if (!points.length || !readyRef.current || lockedRef.current) return;
    const stroke = points.length >= 2 ? points : [points[0], points[0]];
    if (!visibleRainSegments(stroke).length) return;
    void changeDrawing(previous => addRainStroke(previous, stroke, Date.now()));
  }

  function cancelKeyboardStroke() {
    keyboardStroke.current=[];
    setKeyboardPreview([]);
  }

  function cancelPointerStroke() {
    if (!pointsRef.current.length) return false;
    if (cancelWebPointer.current) {
      cancelWebPointer.current();
    } else {
      pointsRef.current = [];
      setPreview([]);
    }
    return true;
  }

  function dismiss() {
    if (savingRef.current) return;
    if (!confirmClear && cancelPointerStroke()) return;
    if(confirmClear)setConfirmClear(false);
    else if(keyboardStroke.current.length)cancelKeyboardStroke();
    else if(zoomed)setZoomed(false);
    else onClose();
  }

  type GlassKeyEvent = Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
  const webGlassProps = Platform.OS === 'web' ? {
    tabIndex: 0 as const,
    onFocus: () => setKeyboardFocused(true),
    onBlur: () => { setKeyboardFocused(false); cancelKeyboardStroke(); },
    onKeyDown: (event: GlassKeyEvent) => {
      if (!('key' in event) || typeof event.key !== 'string') return;
      const { key } = event;
      const delta = key === 'ArrowLeft' ? [-1,0] : key === 'ArrowRight' ? [1,0]
        : key === 'ArrowUp' ? [0,-1] : key === 'ArrowDown' ? [0,1] : null;
      if (!delta && key !== 'Enter' && key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      if (!readyRef.current || locked) return;
      if (delta) {
        const next = tracePoint(cursorRef.current, delta[0], delta[1], 20, 20);
        if (next.x === cursorRef.current.x && next.y === cursorRef.current.y) return;
        cursorRef.current = next;
        setKeyboardCursor(next);
        if (keyboardStroke.current.length && keyboardStroke.current.length < 180) {
          keyboardStroke.current = [...keyboardStroke.current, next];
          setKeyboardPreview(keyboardStroke.current);
        }
      } else if (!('repeat' in event && event.repeat === true)) {
        if (keyboardStroke.current.length) {
          keepStroke(keyboardStroke.current);
          cancelKeyboardStroke();
        } else {
          keyboardStroke.current = [cursorRef.current];
          setKeyboardPreview(keyboardStroke.current);
        }
      }
    },
  } : {};

  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => readyRef.current && !lockedRef.current,
    onMoveShouldSetPanResponder: () => readyRef.current && !lockedRef.current,
    onPanResponderGrant: event => {
      const { width, height } = sizeRef.current;
      const { locationX, locationY } = event.nativeEvent;
      strokeSize.current={width,height};
      const point=tracePoint({x:0,y:0},locationX,locationY,width,height);
      startRef.current=point;
      pointsRef.current = [point];
      setPreview([point]);
    },
    onPanResponderMove: (_event,gesture) => {
      if (!pointsRef.current.length || pointsRef.current.length >= 180) return;
      const { width, height } = strokeSize.current;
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
      keepStroke(points);
    },
    onPanResponderTerminate: () => { pointsRef.current = []; setPreview([]); },
  })).current;

  // The browser's mouse/touch pointer stream is not a native RN touch
  // history. Use real DOM pointer capture and coordinates on web so rapid
  // zoom/layout and mouse movement cannot leave a stroke without its release.
  // Installed apps continue using the Android/iOS PanResponder above.
  useLayoutEffect(()=>{
    if(Platform.OS!=='web'||typeof HTMLElement==='undefined'||!(glassRef.current instanceof HTMLElement))return;
    const node=glassRef.current;
    pointsRef.current=[];setPreview([]);
    let pointer:number|null=null;
    let bounds:DOMRect|null=null;
    const point=(event:PointerEvent)=>bounds
      ? tracePoint({x:0,y:0},event.clientX-bounds.left,event.clientY-bounds.top,bounds.width,bounds.height):null;
    const append=(event:PointerEvent)=>{
      if(pointer!==event.pointerId||pointsRef.current.length>=180)return;
      const next=point(event),last=pointsRef.current.at(-1);
      if(next&&last&&Math.hypot(next.x-last.x,next.y-last.y)>=.009){
        pointsRef.current=[...pointsRef.current,next];setPreview(pointsRef.current);
      }
    };
    const down=(event:PointerEvent)=>{
      if(pointer!==null||!readyRef.current||lockedRef.current||(event.pointerType==='mouse'&&event.button!==0))return;
      bounds=node.getBoundingClientRect();
      if(!bounds.width||!bounds.height)return;
      const start=point(event);if(!start)return;
      event.preventDefault();event.stopPropagation();cancelKeyboardStroke();
      pointer=event.pointerId;pointsRef.current=[start];setPreview([start]);
      try{node.setPointerCapture(event.pointerId);}catch{/* window listeners also receive same pointer */}
    };
    const move=(event:PointerEvent)=>{if(pointer===event.pointerId){event.preventDefault();append(event);}};
    const finish=(keep:boolean)=>{
      if(pointer===null)return;
      const id=pointer;
      const stroke=pointsRef.current;pointer=null;bounds=null;pointsRef.current=[];setPreview([]);
      if(node.hasPointerCapture(id))node.releasePointerCapture(id);
      if(keep)keepStroke(stroke);
    };
    function glassMoved() {
      if(!bounds)return false;
      const current=node.getBoundingClientRect();
      return current.x!==bounds.x||current.y!==bounds.y||
        current.width!==bounds.width||current.height!==bounds.height;
    }
    const cancelActive=()=>finish(false);
    const up=(event:PointerEvent)=>{
      if(pointer!==event.pointerId)return;
      if(glassMoved()) {
        cancelActive();
        return;
      }
      append(event);
      finish(true);
    };
    const cancel=(event:PointerEvent)=>{if(pointer===event.pointerId)cancelActive();};
    const win=node.ownerDocument.defaultView;
    cancelWebPointer.current=(onlyIfGlassMoved)=> {
      if(!onlyIfGlassMoved||glassMoved())cancelActive();
    };
    node.addEventListener('pointerdown',down);
    win?.addEventListener('pointermove',move,{passive:false});
    win?.addEventListener('pointerup',up);
    win?.addEventListener('pointercancel',cancel);
    win?.addEventListener('blur',cancelActive);
    node.addEventListener('lostpointercapture',cancel);
    return()=>{
      node.removeEventListener('pointerdown',down);
      win?.removeEventListener('pointermove',move);
      win?.removeEventListener('pointerup',up);
      win?.removeEventListener('pointercancel',cancel);
      win?.removeEventListener('blur',cancelActive);
      node.removeEventListener('lostpointercapture',cancel);
      cancelWebPointer.current=null;
      if(pointer!==null&&node.hasPointerCapture(pointer))node.releasePointerCapture(pointer);
      pointsRef.current=[];
    };
  },[key,zoomed]);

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
  return <View ref={panel} style={styles.root} pointerEvents="box-none" accessibilityLabel="Draw on X's rainy window"
    accessibilityViewIsModal onAccessibilityEscape={dismiss}
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
    tabIndex={Platform.OS==='web'?-1:undefined}>
    <RoomInteractionBackdrop style={zoomed&&styles.scrim}/>
    <View testID={zoomed?"rain-illustrated-frame":undefined} style={[styles.windowFrame,zoomed?styles.windowZoomed:styles.windowNatural]}>
      {zoomed && <Image source={roomArt} resizeMode="stretch" pointerEvents="none"
        accessible={false} style={styles.zoomRoomArt}/>}
      <View ref={glassRef} style={[styles.glass,zoomed&&{position:'absolute',...glassInsideZoom}]} testID="room-rain-window-glass"
        accessible={Platform.OS==='android'?true:undefined}
        accessibilityLabel={Platform.OS==='web'
          ? 'Rain on X’s window. Arrows move. Enter starts or keeps a trace. Escape cancels.'
          : 'Rain on X’s window. Draw with a finger.'} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width <= 0 || height <= 0) return;
        if (width !== sizeRef.current.width || height !== sizeRef.current.height) {
          // Web layout notifications can arrive after a pointer starts on
          // the new pane. Compare the glass with its pointer-down bounds.
          if (Platform.OS === 'web') cancelWebPointer.current?.(true);
          else cancelPointerStroke();
        }
        sizeRef.current = { width, height };
        setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }} {...webGlassProps} {...(Platform.OS==='web'?{}:responder.panHandlers)}>
        <View pointerEvents="none" testID="rain-saved-marks" style={StyleSheet.absoluteFill}>{savedMarks}</View>
        {marks(draft,'draft-')}
        {marks(visibleRainSegments(keyboardPreview),'keys-')}
        {keyboardFocused && <View pointerEvents="none" testID="rain-keyboard-cursor"
          style={[styles.cursor,{left:keyboardCursor.x*size.width-4,top:keyboardCursor.y*size.height-4}]}/>}
        {guideBeads.map((bead,i)=><View key={i} pointerEvents="none" style={[styles.bead,{
          left:bead.x*size.width,top:bead.y*size.height,height:zoomed?8:4,
        }]}/>)}
      </View>
    </View>
    <View style={styles.header}>
      <Text style={styles.heading} accessibilityRole="header">Rain at the window</Text>
      <RainAction label={zoomed ? 'Return to window' : '‹ Back'} onPress={dismiss} disabled={saving} />
    </View>
    <View style={styles.dock}>
      <Text accessibilityLiveRegion="polite" style={styles.intro}>
        {saving ? 'Saving drawing…' : ready ? locked ? 'Window full. Undo or clear to make room.' : summary.empty ? 'Trace the mist on the glass.' : summary.strokes + (summary.strokes===1?' stroke kept':' strokes kept') : message ? 'Drawing unavailable' : 'Opening the window…'}
      </Text>
      {keyboardFocused && <Text style={styles.intro}>Arrows move · Enter starts or keeps · Esc cancels</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{message}</Text>}
      {confirmClear && <View style={styles.clearReview}>
        <Text accessibilityLiveRegion="polite" style={styles.intro}>Erase the saved drawing?</Text>
        <View style={styles.actions}>
          <RainAction label="Keep it" controlRef={keepButton} onPress={() => setConfirmClear(false)} />
          <RainAction label="Confirm clear" disabled={!ready || saving || summary.empty} onPress={() => {
            void changeDrawing(() => clearRainDrawing(Date.now()));
            setConfirmClear(false);
          }} />
        </View>
      </View>}
      <View style={styles.actions}>
        {!ready && !!message && <RainAction label="Reload drawing" onPress={() => setReload(attempt => attempt + 1)} />}
        {!zoomed && <RainAction label="Zoom window" disabled={confirmClear} onPress={() => setZoomed(true)} />}
        <RainAction label="Undo" disabled={!ready || saving || summary.empty || confirmClear} onPress={() => {
          void changeDrawing(previous => undoRainStroke(previous, Date.now()));
        }} />
        <RainAction label="Clear" controlRef={clearButton} disabled={!ready || saving || summary.empty || confirmClear}
          onPress={() => {
            restoreClearFocus.current = true;
            setConfirmClear(true);
          }} />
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
  zoomRoomArt: { position:'absolute',left:`${-100*zoomCrop.left/zoomCrop.width}%`,
    top:`${-100*zoomCrop.top/zoomCrop.height}%`,width:`${100/zoomCrop.width}%`,height:`${100/zoomCrop.height}%` } as const,
  windowNatural: { left:`${atticGlass.left*100}%`,top:`${atticGlass.top*100}%`,
    width:`${atticGlass.width*100}%`,height:`${atticGlass.height*100}%` },
  windowZoomed: { left:'9%',top:'19%',width:'82%',height:'60%',
    borderWidth:2,borderColor:'#846346',backgroundColor:'#201b21',borderRadius:5 },
  glass: { flex:1,position:'relative',overflow:'hidden',
    ...(Platform.OS==='web'?{touchAction:'none'}:{}) },
  cursor: { position:'absolute',width:8,height:8,borderRadius:4,borderWidth:2,borderColor:'#f5dc9b',backgroundColor:'#12212e' },
  bead: { position:'absolute',width:2,borderRadius:2,backgroundColor:'#b9dce890' },
  stroke: { position:'absolute',height:2,borderRadius:2,backgroundColor:'#f3ecce',opacity:.92 },
  clearReview: { borderWidth:1,borderColor:'#aa8b67',borderRadius:8,padding:8,gap:6 },
  actions: { flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6 },
  button: { ...buttonArt.tile, paddingHorizontal:10,paddingVertical:7,
    minHeight:44,
    alignItems:'center',justifyContent:'center'
  },
  buttonLabel: { ...buttonArt.label, fontSize:12 },
  disabled: { opacity:.45 },pressed:{ opacity:.7 },
  feedback: { color:'#f8d6ad',fontSize:12 },
});
