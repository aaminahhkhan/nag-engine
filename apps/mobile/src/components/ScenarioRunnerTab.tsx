import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_LIVE_CONFIG,
  formatScenarioResultsMarkdown,
  MANUAL_SCENARIOS,
  type LiveConfigValues,
  type ManualScenarioDefinition,
  type ScenarioResultRecord,
  type ScenarioSetupAction,
} from '@foundation/core';

const STORAGE_KEY = 'lifequest_manual_scenario_results_v1';

type ScenarioRunnerTabProps = {
  liveConfig: LiveConfigValues;
  busy: boolean;
  onRunSetup: (action: ScenarioSetupAction, scenario: ManualScenarioDefinition) => Promise<void>;
  onNotify: (msg: string) => void;
};

export default function ScenarioRunnerTab({
  liveConfig,
  busy,
  onRunSetup,
  onNotify,
}: ScenarioRunnerTabProps) {
  const [results, setResults] = useState<Record<string, ScenarioResultRecord>>({});
  const [filterMilestone, setFilterMilestone] = useState<string>('ALL');
  const [copiedPreview, setCopiedPreview] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          setResults(JSON.parse(raw) as Record<string, ScenarioResultRecord>);
        }
      } catch {
        // ignore storage read error
      }
    })();
  }, []);

  async function persistResults(next: Record<string, ScenarioResultRecord>) {
    setResults(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage write error
    }
  }

  function updateScenario(id: string, patch: Partial<ScenarioResultRecord>) {
    const prev = results[id] ?? { status: 'untested' };
    const next: Record<string, ScenarioResultRecord> = {
      ...results,
      [id]: {
        ...prev,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    };
    void persistResults(next);
  }

  async function handleCopyResults() {
    const md = formatScenarioResultsMarkdown(MANUAL_SCENARIOS, results, liveConfig ?? DEFAULT_LIVE_CONFIG);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        setCopiedPreview(null);
        onNotify('Copied markdown test results to clipboard (failed scenarios listed first).');
        return;
      }
    } catch {
      // fall through to inline copy box
    }
    setCopiedPreview(md);
    onNotify('Clipboard unavailable — markdown report shown below to copy manually.');
  }

  function handleClearResults() {
    void persistResults({});
    setCopiedPreview(null);
    onNotify('Cleared local scenario pass/fail statuses.');
  }

  const milestones = ['ALL', 'M2', 'M3', 'M4-M5', 'M7', 'M8a', 'M8b', 'M9'];
  const visible =
    filterMilestone === 'ALL'
      ? MANUAL_SCENARIOS
      : MANUAL_SCENARIOS.filter((s) => s.milestone === filterMilestone);

  const passCount = MANUAL_SCENARIOS.filter((s) => results[s.id]?.status === 'pass').length;
  const failCount = MANUAL_SCENARIOS.filter((s) => results[s.id]?.status === 'fail').length;
  const untestedCount = MANUAL_SCENARIOS.length - passCount - failCount;

  return (
    <View style={styles.root}>
      <View style={styles.summaryCard}>
        <Text style={styles.title}>Manual Scenario Runner ({MANUAL_SCENARIOS.length} scenarios)</Text>
        <Text style={styles.summaryText}>
          Pass: {passCount} · Fail: {failCount} · Untested: {untestedCount}
        </Text>
        <Text style={styles.meta}>
          Expected values are computed live from public.config (xp_per_effort={liveConfig.xp_per_effort}, prayer_xp={liveConfig.prayer_xp}, trust_daily_gain_cap={liveConfig.trust_daily_gain_cap}, cooldown_1={liveConfig.cooldown_escalation_seconds_1}s).
        </Text>
        <View style={styles.rowWrap}>
          <Pressable accessibilityRole="button" onPress={() => void handleCopyResults()} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Copy Results (Markdown)</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={handleClearResults} style={styles.outlineBtn}>
            <Text style={styles.outlineBtnText}>Clear Local Marks</Text>
          </Pressable>
        </View>
        <View style={styles.rowWrap}>
          {milestones.map((m) => (
            <Pressable
              key={m}
              onPress={() => setFilterMilestone(m)}
              style={[styles.filterPill, filterMilestone === m && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, filterMilestone === m && styles.filterTextActive]}>{m}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {!!copiedPreview && (
        <View style={styles.previewBox}>
          <Text style={styles.previewTitle}>Markdown Report (copy manually):</Text>
          <TextInput multiline editable={false} style={styles.previewInput} value={copiedPreview} />
        </View>
      )}

      {visible.map((scenario) => {
        const rec = results[scenario.id] ?? { status: 'untested' };
        return (
          <View
            key={scenario.id}
            style={[
              styles.card,
              rec.status === 'pass' && styles.cardPass,
              rec.status === 'fail' && styles.cardFail,
            ]}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.scenarioId}>
                {scenario.id} · {scenario.milestone} · ~{scenario.minutes}m
              </Text>
              <Text
                style={[
                  styles.statusBadge,
                  rec.status === 'pass' && styles.badgePass,
                  rec.status === 'fail' && styles.badgeFail,
                ]}
              >
                {rec.status.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.cardTitle}>{scenario.title}</Text>
            <Text style={styles.meta}>Situation: {scenario.situation}</Text>
            <Text style={styles.body}>Do: {scenario.instruction}</Text>
            <Text style={styles.expected}>Expected: {scenario.expected(liveConfig)}</Text>

            <View style={styles.rowWrap}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void onRunSetup(scenario.setupAction, scenario)}
                style={[styles.setupBtn, busy && styles.disabled]}
              >
                <Text style={styles.setupBtnText}>Run Setup</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => updateScenario(scenario.id, { status: 'pass' })}
                style={[styles.passBtn, rec.status === 'pass' && styles.passBtnActive]}
              >
                <Text style={styles.passBtnText}>Pass</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => updateScenario(scenario.id, { status: 'fail' })}
                style={[styles.failBtn, rec.status === 'fail' && styles.failBtnActive]}
              >
                <Text style={styles.failBtnText}>Fail</Text>
              </Pressable>
            </View>

            {rec.status === 'fail' && (
              <View style={styles.failNotes}>
                <TextInput
                  onChangeText={(t) => updateScenario(scenario.id, { whatIDid: t })}
                  placeholder="What I did..."
                  placeholderTextColor="#7a8494"
                  style={styles.noteInput}
                  value={rec.whatIDid ?? ''}
                />
                <TextInput
                  onChangeText={(t) => updateScenario(scenario.id, { whatISaw: t })}
                  placeholder="What I saw..."
                  placeholderTextColor="#7a8494"
                  style={styles.noteInput}
                  value={rec.whatISaw ?? ''}
                />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d4ddd8',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  title: { fontSize: 16, fontWeight: '700', color: '#17231e' },
  summaryText: { fontSize: 13, fontWeight: '700', color: '#215442' },
  meta: { fontSize: 12, color: '#5b6b64' },
  body: { fontSize: 13, color: '#1c2a24' },
  expected: { fontSize: 12, color: '#1b4f3d', backgroundColor: '#eef7f2', padding: 8, borderRadius: 6 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  primaryBtn: { backgroundColor: '#1f5e48', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6 },
  primaryBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  outlineBtn: { borderWidth: 1, borderColor: '#b7c7bf', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 6 },
  outlineBtnText: { color: '#2c3d36', fontSize: 12, fontWeight: '600' },
  filterPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: '#c7d3cd' },
  filterPillActive: { backgroundColor: '#1f5e48', borderColor: '#1f5e48' },
  filterText: { fontSize: 11, fontWeight: '600', color: '#394c44' },
  filterTextActive: { color: '#fff' },
  card: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d4ddd8',
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  cardPass: { borderColor: '#3a8f6a', backgroundColor: '#f6fcf9' },
  cardFail: { borderColor: '#b83c30', backgroundColor: '#fff7f6' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scenarioId: { fontSize: 11, fontWeight: '800', color: '#475951' },
  statusBadge: { fontSize: 10, fontWeight: '800', color: '#5b6b64', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: '#e9efec' },
  badgePass: { backgroundColor: '#d4f2e3', color: '#155c3e' },
  badgeFail: { backgroundColor: '#fadad6', color: '#8f251b' },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#17231e' },
  setupBtn: { backgroundColor: '#254a6e', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 6 },
  setupBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  passBtn: { borderWidth: 1, borderColor: '#3a8f6a', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  passBtnActive: { backgroundColor: '#d4f2e3' },
  passBtnText: { color: '#155c3e', fontSize: 12, fontWeight: '700' },
  failBtn: { borderWidth: 1, borderColor: '#b83c30', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  failBtnActive: { backgroundColor: '#fadad6' },
  failBtnText: { color: '#8f251b', fontSize: 12, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  failNotes: { gap: 6, marginTop: 4 },
  noteInput: {
    borderWidth: 1,
    borderColor: '#d4b2ae',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    backgroundColor: '#fff',
    color: '#17231e',
  },
  previewBox: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#c7d3cd', borderRadius: 8, padding: 10, gap: 6 },
  previewTitle: { fontSize: 12, fontWeight: '700', color: '#17231e' },
  previewInput: { minHeight: 120, fontSize: 11, color: '#17231e', backgroundColor: '#f4f7f5', padding: 8, borderRadius: 6 },
});
