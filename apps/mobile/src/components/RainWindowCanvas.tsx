import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addRainStroke, clearRainDrawing, rainDrawingSummary, undoRainStroke,
  type RainDrawing, type RainPoint,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';

const empty: RainDrawing = { strokes: [], updatedAt: 0 };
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

  return <View style={styles.root} accessibilityLabel="Draw on X's rainy window">
    <View style={styles.header}>
      <Text style={styles.heading} accessibilityRole="header">Rainy window</Text>
      {act('‹ Back', onClose)}
    </View>
    <Text style={styles.intro}>Trace shapes in the condensation. X watches quietly from the chair.</Text>
    <View style={styles.windowFrame}>
      <View style={styles.glass} onLayout={event => {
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
    <Text accessibilityLiveRegion="polite" style={styles.intro}>
      {ready ? summary.strokes + ' strokes kept · ' + (locked ? 'Window full: undo or clear to keep drawing.' : 'Use your finger to draw.') : message ? 'Drawing unavailable until storage works.' : 'Loading drawing…'}
    </Text>
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{message}</Text>}
    <View style={styles.actions}>
      {act('Undo last stroke', () => {
        setDrawing(previous => undoRainStroke(previous, Date.now()));
        setConfirmClear(false);
      }, !ready || summary.empty)}
      {act(confirmClear ? 'Confirm clear' : 'Clear window', () => {
        if (!confirmClear) { setConfirmClear(true); return; }
        setDrawing(clearRainDrawing(Date.now()));
        setConfirmClear(false);
      }, !ready || summary.empty)}
      {confirmClear && act('Keep drawing', () => setConfirmClear(false))}
    </View>
    <Text style={styles.footer}>Saved locally for this account. No coins or tasks required.</Text>
  </View>;
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    zIndex: 70, backgroundColor: '#19242ded', paddingHorizontal: 12 },
  header: { flexDirection: 'row', minHeight: 55, gap: 8,
    justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 18, fontWeight: '800', color: worldPalette.cream },
  intro: { color: '#eddcc9', fontSize: 13, lineHeight: 20, paddingVertical: 6 },
  windowFrame: { flex: 1, minHeight: 175, maxHeight: 460, borderWidth: 8,
    borderColor: '#725338', borderRadius: 12, overflow: 'hidden' },
  glass: { flex: 1, backgroundColor: '#45687c', position: 'relative', overflow: 'hidden' },
  glassShade: { position: 'absolute', left: '5%', top: 0, width: '11%',
    height: '100%', backgroundColor: '#ffffff12' },
  raindropOne: { position: 'absolute', left: '17%', top: '15%', width: 2,
    height: 35, borderRadius: 5, backgroundColor: '#b9dce871' },
  raindropTwo: { position: 'absolute', left: '81%', top: '37%', width: 2,
    height: 25, borderRadius: 5, backgroundColor: '#b9dce871' },
  stroke: { position: 'absolute', height: 3, borderRadius: 3,
    backgroundColor: '#f3ecce', opacity: 0.92 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  button: { borderRadius: 9, paddingHorizontal: 12, paddingVertical: 7,
    minHeight: 44, backgroundColor: worldPalette.panel,
    borderColor: '#ad8d66', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { color: worldPalette.cream, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.45 }, pressed: { opacity: 0.7 },
  feedback: { color: '#f8d6ad', fontSize: 13, textAlign: 'center' },
  footer: { color: '#d7bfa7', fontSize: 12, textAlign: 'center', paddingVertical: 9 },
});
